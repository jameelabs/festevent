import { TeamPortalIdentity } from '@/components/team/TeamPortalIdentity';
import React, { useState } from 'react';
import { TeamText as Text } from '@/components/team/TeamText';
import { Platform, ScrollView, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Eye, EyeOff, LockKeyhole, Moon, Sun, UserRound } from 'lucide-react-native';
import { useAuthStore } from '@/core/store/authStore';
import { authService } from '@/services/authService';
import { Button } from '@/components/team/TeamButton';
import { Label } from '@/components/team/TeamLabel';
import { Card } from '@/components/team/TeamCard';
import { useTeamTheme, useTeamUi } from '@/core/contexts/TeamLeaderThemeContext';
import { FesteventLogo } from '@/components/ui/FesteventLogo';
import { applyPortalPwaMetadata } from '@/core/utils/portalPwaMetadata';
import { isSixDigitPassword, readNumericPasswordInput } from '@/core/utils/teamLeaderCredentials';

export default function TeamLeaderLogin() {
  React.useEffect(() => applyPortalPwaMetadata('team'), []);
  const ui = useTeamUi();
  const { mode, toggleMode } = useTeamTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [useLegacyPassword, setUseLegacyPassword] = useState(true);
  const [invalidPasswordInput, setInvalidPasswordInput] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const setUser = useAuthStore((state) => state.setUser);
  const logoutTeamLeader = useAuthStore((state) => state.logoutTeamLeader);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const ThemeIcon = mode === 'dark' ? Sun : Moon;

  const handleLogin = async () => {
    if (invalidPasswordInput) return;
    setErrorMsg('');
    if (!username.trim() || !password) {
      setErrorMsg('Please enter both username and password.');
      return;
    }
    if (!useLegacyPassword && !isSixDigitPassword(password)) {
      setErrorMsg('Enter your six-digit PIN password.');
      return;
    }
    setLoading(true);
    try {
      const result = await authService.loginTeamLeader(username.trim(), password);
      if (result.role !== 'team_leader') {
        await logoutTeamLeader().catch(() => undefined);
        setErrorMsg('This account does not have Team Leader access.');
        return;
      }
      setUser(result.user, result.tenant_id, result.role, result.is_superadmin);
      if (
        result.user?.app_metadata?.must_change_credentials
        || result.user?.app_metadata?.must_change_password
        || result.user?.user_metadata?.must_change_credentials
        || result.user?.user_metadata?.must_change_password
      ) {
        router.replace('/team/first-login');
      } else {
        router.replace('/team/dashboard');
      }
    } catch (error: any) {
      const message = error?.message || 'Could not sign in. Please try again.';
      setErrorMsg(/invalid (username|login credentials|credentials)/i.test(message)
        ? 'Incorrect username or password. Please check and try again.'
        : authService.friendlyError(message));
      if (/session is saved/i.test(message)) {
        void useAuthStore.getState().checkSession({ teamLeaderRoute: true });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View
      nativeID="team-leader-portal"
      style={[
        { flex: 1, backgroundColor: ui.colors.background },
        Platform.OS === 'web'
          ? ({
              backgroundImage: mode === 'dark'
                ? 'radial-gradient(circle at 20% 15%, rgba(232, 90, 40, 0.14), transparent 45%), radial-gradient(circle at 80% 85%, rgba(10, 132, 255, 0.10), transparent 45%)'
                : 'radial-gradient(circle at 18% 12%, rgba(243, 181, 194, 0.26), transparent 42%), radial-gradient(circle at 85% 82%, rgba(242, 167, 35, 0.12), transparent 46%)',
            } as any)
          : undefined,
      ]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
        }}
      >
        <View style={{ width: '100%', maxWidth: 420, alignItems: 'flex-end', marginBottom: 10 }}>
          <TouchableOpacity onPress={toggleMode} accessibilityRole="button" accessibilityLabel={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            style={{
              minWidth: 40, minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: ui.colors.border,
              backgroundColor: ui.colors.surfaceGlass, alignItems: 'center', justifyContent: 'center',
              ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } as any) : {}),
            }}>
            <ThemeIcon size={17} color={ui.colors.textMuted} />
          </TouchableOpacity>
        </View>
        <Card
          style={{
            width: '100%',
            maxWidth: 420,
            borderRadius: 24,
            padding: isDesktop ? 30 : 24,
            backgroundColor: mode === 'dark' ? 'rgba(28, 28, 30, 0.86)' : 'rgba(255, 255, 255, 0.88)',
            borderColor: ui.colors.border,
            ...(Platform.OS === 'web'
              ? ({
                  backdropFilter: 'blur(24px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                  boxShadow: mode === 'dark' ? '0 24px 60px rgba(0,0,0,0.45)' : '0 20px 50px rgba(0,0,0,0.06)',
                } as any)
              : {}),
          }}
        >
          <View style={{ flexDirection: 'row', height: 3, borderRadius: 999, overflow: 'hidden', marginBottom: 20 }}>
            {['#0B70B8', '#0C8B69', '#F2A723', '#E85A28', '#F3B5C2'].map((hex) => (
              <View key={hex} style={{ flex: 1, backgroundColor: hex }} />
            ))}
          </View>
          <TeamPortalIdentity />
          {/* Header */}
          <View style={{ alignItems: 'center', marginBottom: 24 }}>
            <View style={{
              width: 60,
              height: 60,
              borderRadius: 18,
              backgroundColor: ui.colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}>
              <FesteventLogo size={54} borderRadius={15} />
            </View>
            <Text style={{
              fontSize: 22,
              fontWeight: '700',
              letterSpacing: -0.5,
              color: ui.colors.text,
            }}>
              Festevent Team Portal
            </Text>
            <Text style={{ fontSize: 13.5, color: ui.colors.textMuted, marginTop: 4 }}>
              A JAMEE Labs Service · Sign in to your team workspace
            </Text>
          </View>

          {/* Form */}
          <View style={{ gap: 16 }}>
            <View style={{ gap: 6 }}>
              <Label>Username</Label>
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: ui.colors.borderStrong,
                borderRadius: 12,
                paddingHorizontal: 13,
                height: 46,
                backgroundColor: ui.colors.surfaceMuted,
              }}>
                <UserRound size={16} color={ui.colors.textMuted} style={{ marginRight: 9 }} />
                <TextInput
                  accessibilityLabel="Username"
                  style={{ flex: 1, fontFamily: ui.fontFamily, fontSize: 14.5, color: ui.colors.text, padding: 0, backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, ...({ outlineStyle: 'none', boxShadow: 'none' } as any) }}
                  placeholder="Enter your username"
                  placeholderTextColor={ui.colors.textSubtle}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!loading}
                />
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Label>Password</Label>
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderWidth: 1,
                borderColor: ui.colors.borderStrong,
                borderRadius: 12,
                paddingHorizontal: 13,
                height: 46,
                backgroundColor: ui.colors.surfaceMuted,
              }}>
                <LockKeyhole size={16} color={ui.colors.textMuted} style={{ marginRight: 9 }} />
                <TextInput accessibilityLabel="Password"
                  style={{ flex: 1, fontFamily: ui.fontFamily, fontSize: 14.5, color: ui.colors.text, padding: 0, backgroundColor: 'transparent', borderWidth: 0, borderRadius: 0, ...({ outlineStyle: 'none', boxShadow: 'none' } as any) }}
                  placeholder="Enter your password"
                  placeholderTextColor={ui.colors.textSubtle}
                  value={password}
                  onChangeText={(value) => {
                    const next = useLegacyPassword ? value : readNumericPasswordInput(value);
                    if (next === null) {
                      setInvalidPasswordInput(true);
                      setErrorMsg('Enter only six digits (0–9); copy the password separately from the username.');
                      return;
                    }
                    setInvalidPasswordInput(false);
                    setErrorMsg('');
                    setPassword(next);
                  }}
                  keyboardType={useLegacyPassword ? 'default' : 'number-pad'}
                  autoCorrect={false}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  secureTextEntry={!showPassword}
                  editable={!loading}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? (
                    <EyeOff size={16} color={ui.colors.textMuted} />
                  ) : (
                    <Eye size={16} color={ui.colors.textMuted} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              disabled={loading}
              onPress={() => { setUseLegacyPassword((value) => !value); setPassword(''); setErrorMsg(''); setInvalidPasswordInput(false); }}
              accessibilityRole="button"
            >
              <Text style={{ fontSize: 12.5, color: ui.colors.primary, fontWeight: '500' }}>
                {useLegacyPassword ? 'Switch to 6-digit PIN keypad' : 'Use standard password with letters'}
              </Text>
            </TouchableOpacity>

            {errorMsg ? (
              <View style={{
                backgroundColor: ui.colors.dangerSoft,
                borderRadius: 12,
                padding: 12,
              }}>
                <Text style={{ color: ui.colors.danger, fontSize: 13 }}>
                  {errorMsg}
                </Text>
              </View>
            ) : null}

            <View style={{ backgroundColor: '#F5F5F7', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)', gap: 6 }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: '#6E6E73', letterSpacing: 0.3, textTransform: 'uppercase' }}>
                Live Demo Access
              </Text>
              <TouchableOpacity
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Fill demo team leader credentials"
                onPress={() => {
                  setUseLegacyPassword(true);
                  setUsername('tl_demo');
                  setPassword('team123');
                  setErrorMsg('');
                  setInvalidPasswordInput(false);
                }}
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: 'rgba(0, 122, 255, 0.25)',
                  borderRadius: 999,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Demo Team Leader Quick-Fill',
                        tourDesc: 'Loads the Emerald House demo account (tl_demo / team123) into the team portal login form.',
                        tourCategory: 'Demo',
                      },
                    } as any)
                  : {})}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#007AFF' }}>
                  Fill Demo Team · Emerald House (tl_demo)
                </Text>
              </TouchableOpacity>
            </View>

            <Button
              onPress={handleLogin}
              disabled={loading || invalidPasswordInput}
              loading={loading}
              className="mt-1 rounded-full"
            >
              Sign In
            </Button>
          </View>

          {/* Footer */}
          <View style={{ marginTop: 22, paddingTop: 16, borderTopWidth: 1, borderTopColor: ui.colors.border, alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 12, color: ui.colors.textMuted, textAlign: 'center' }}>
              Contact your Festival Administrator if you need access.
            </Text>
            <TouchableOpacity onPress={() => router.replace('/(auth)/login' as any)} accessibilityRole="button">
              <Text style={{ fontSize: 12.5, color: ui.colors.primary, fontWeight: '600' }}>
                Admin Workspace Sign In
              </Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 11, color: ui.colors.textSubtle, marginTop: 4 }}>
              Festevent · A JAMEE Labs Service
            </Text>
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}
