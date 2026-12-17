import { authProvider } from '../providers/auth';
import { apiClient } from '../core/config/apiClient';
import { isAuthRejectedError, isNetworkFailureError } from '../core/utils/sessionUtils';

export type LoginResult = {
  user: any;
  tenant_id: string | null;
  role: any;
  is_superadmin: boolean;
};

export type SessionResult = LoginResult | null;

type ResolvedProfile = {
  tenant_id: string | null;
  role: any;
  is_superadmin?: boolean | null;
};

const friendlyError = (msg: string): string => {
  if (!msg) return 'An unexpected error occurred.';
  const m = msg.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid credentials') || m.includes('invalid username')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (m.includes('email not confirmed')) return 'Your email is not verified. Please check your inbox.';
  if (m.includes('too many requests')) {
    return 'Too many failed attempts. Please wait a moment before trying again.';
  }
  if (m.includes('profile not found')) {
    return 'Account setup incomplete. Please contact your administrator.';
  }
  return msg;
};

const lookupProfileOnce = async (
  userId: string,
  preferRpc = false,
): Promise<{
  profile: ResolvedProfile | null;
  authRejected: boolean;
  networkError: boolean;
}> => {
  if (preferRpc) {
    const { data: rpcRows, error: rpcError } = await apiClient.rpc('get_my_login_profile');
    const rpcProfile = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
    if (!rpcError && rpcProfile) {
      return { profile: rpcProfile, authRejected: false, networkError: false };
    }

    // Team Leader RLS intentionally blocks direct profile reads in current deployments.
    // Keep the direct read only as a compatibility fallback for older deployments.
    const directProfile = await authProvider.getProfile(userId);
    if (!directProfile.error && directProfile.data) {
      return { profile: directProfile.data, authRejected: false, networkError: false };
    }
    return {
      profile: null,
      authRejected: isAuthRejectedError(rpcError) || isAuthRejectedError(directProfile.error),
      networkError: isNetworkFailureError(rpcError) || isNetworkFailureError(directProfile.error),
    };
  }

  const directProfile = await authProvider.getProfile(userId);
  if (!directProfile.error && directProfile.data) {
    return { profile: directProfile.data, authRejected: false, networkError: false };
  }

  const { data: rpcRows, error: rpcError } = await apiClient.rpc('get_my_login_profile');
  const rpcProfile = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows;
  if (!rpcError && rpcProfile) {
    return { profile: rpcProfile, authRejected: false, networkError: false };
  }

  return {
    profile: null,
    authRejected: isAuthRejectedError(directProfile.error) || isAuthRejectedError(rpcError),
    networkError: isNetworkFailureError(directProfile.error) || isNetworkFailureError(rpcError),
  };
};

const getRequiredProfile = async (userId: string, preferRpc = false): Promise<ResolvedProfile> => {
  const first = await lookupProfileOnce(userId, preferRpc);
  if (first.profile) return first.profile;

  // Fallback to server-verified /api/auth/session profile (handles valid users whose profiles row is absent).
  const validated = await apiClient.auth.validateSession();
  if (validated.profile) {
    return validated.profile;
  }

  if (preferRpc) {
    throw new Error('Your session is saved, but account access could not be verified. Try again when online.');
  }
  throw new Error('Profile not found. Please contact an administrator.');
};

const resolveUserLogin = async (identifier: string, password: string, loginType?: 'team_leader') => {
  const submittedIdentifier = identifier.trim();

  // Email login: resolve directly against Festevent Auth.
  if (!loginType && submittedIdentifier.includes('@')) {
    const { data, error } = await authProvider.signInWithPassword(submittedIdentifier.toLowerCase(), password);
    if (error) throw new Error(error.message);
    if (!data?.user) throw new Error('Login failed. Please try again.');
    return data;
  }

  // Username login: the Edge Function resolves the internal Auth email,
  // verifies the password, and returns session tokens without exposing email.
  const normalizedIdentifier = loginType === 'team_leader'
    ? submittedIdentifier
    : submittedIdentifier.toLowerCase();
  const { data, error } = await authProvider.resolveUsernameLogin(normalizedIdentifier, password, loginType);
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Login failed. Please try again.');

  const { data: installedSession, error: sessionError } = await apiClient.auth.setSession(data.session);
  if (sessionError || !installedSession.user) {
    throw new Error('Login failed. Please try again.');
  }
  return { ...data, user: installedSession.user };
};

const buildLoginResult = async (resolved: { user?: any }, teamLeaderRoute = false): Promise<LoginResult> => {
  const userId = resolved.user?.id;
  if (!userId) throw new Error('Login failed. Please try again.');

  const profile = await getRequiredProfile(userId, teamLeaderRoute);
  await assertTenantEnabled(profile.tenant_id, profile.is_superadmin || false, {
    preserveTeamLeaderSession: teamLeaderRoute,
  });
  return {
    user: resolved.user,
    tenant_id: profile.tenant_id,
    role: profile.role,
    is_superadmin: profile.is_superadmin || false,
  };
};

const assertTenantEnabled = async (
  tenantId: string | null | undefined,
  isSuperadmin?: boolean,
  options: { preserveTeamLeaderSession?: boolean } = {},
) => {
  if (!tenantId) return;
  if (isSuperadmin) return;
  const { data, error } = await apiClient.rpc('get_my_access_status');
  if (error && options.preserveTeamLeaderSession) {
    throw new Error('Your session is saved, but account access could not be verified. Try again when online.');
  }
  const status = data ?? {};
  if (status.access_disabled) {
    if (!options.preserveTeamLeaderSession) {
      try {
        await authProvider.signOut();
      } catch {
        // best-effort cleanup; the blocked-access error below is authoritative
      }
    }
    const error = new Error('Tenant access has been disabled. Please contact the festival administrator.') as Error & { code?: string };
    error.code = 'TENANT_ACCESS_DISABLED';
    throw error;
  }
};

export const authService = {
  friendlyError,

  async login(identifier: string, password: string): Promise<LoginResult> {
    const resolved = await resolveUserLogin(identifier, password);
    return buildLoginResult(resolved);
  },

  async loginTeamLeader(username: string, password: string): Promise<LoginResult> {
    const resolved = await resolveUserLogin(username, password, 'team_leader');
    return buildLoginResult(resolved, true);
  },

  async logout(): Promise<void> {
    const { error } = await authProvider.signOut();
    if (error) throw new Error(error.message);
  },

  async logoutTeamLeader(): Promise<void> {
    const { error } = await authProvider.signOut('local');
    if (error) throw new Error(error.message);
  },

  async getCurrentSession(options: { teamLeaderRoute?: boolean } = {}): Promise<SessionResult> {
    const { data, error } = await authProvider.getSession();
    if (error) throw new Error(error.message);
    if (!data?.user) return null;

    let activeUser = data.user;
    let profile: ResolvedProfile | null = null;

    const initial = await lookupProfileOnce(activeUser.id, options.teamLeaderRoute);
    profile = initial.profile;

    if (!profile) {
      // Verify whether the stored access token is actually valid on the server,
      // or expired/revoked/stale.
      const validated = await apiClient.auth.validateSession();
      if (validated.networkError) {
        if (options.teamLeaderRoute) {
          throw new Error('Your session is saved, but account access could not be verified. Try again when online.');
        }
        return null;
      }

      if (validated.user && validated.profile) {
        activeUser = validated.user;
        profile = validated.profile;
      } else if (!validated.user) {
        // Server rejected the cached access token — try refreshing once before signing out cleanly.
        const refreshed = await apiClient.auth.refreshSession();
        if (refreshed.data?.user) {
          activeUser = refreshed.data.user;
          profile = refreshed.data.profile ?? (await lookupProfileOnce(activeUser.id, options.teamLeaderRoute)).profile;
          if (!profile) {
            const revalidated = await apiClient.auth.validateSession();
            if (revalidated.user && revalidated.profile) {
              activeUser = revalidated.user;
              profile = revalidated.profile;
            }
          }
        } else if (isNetworkFailureError(refreshed.error)) {
          if (options.teamLeaderRoute) {
            throw new Error('Your session is saved, but account access could not be verified. Try again when online.');
          }
          return null;
        }
      }
    }

    if (!profile) {
      // Stale, revoked, or orphaned session — clear local cache and treat cleanly as signed out
      // instead of crashing startup with "Profile not found".
      if (!options.teamLeaderRoute) {
        await apiClient.auth.clearLocalSession();
        return null;
      }
      throw new Error('Your session is saved, but account access could not be verified. Try again when online.');
    }

    await assertTenantEnabled(profile.tenant_id, profile.is_superadmin || false, {
      preserveTeamLeaderSession: options.teamLeaderRoute,
    });
    return {
      user: activeUser,
      tenant_id: profile.tenant_id,
      role: profile.role,
      is_superadmin: profile.is_superadmin || false,
    };
  },
};
