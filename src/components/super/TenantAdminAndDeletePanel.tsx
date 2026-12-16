import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Clipboard,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Power,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import { apiClient } from '@/core/config/apiClient';

export interface TenantAdminRecord {
  id: string;
  email: string | null;
  username: string | null;
  full_name: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  organisation_id: string | null;
  created_at: string;
}

interface Palette {
  bg: string;
  surface: string;
  border: string;
  accent: string;
  accentBg: string;
  text: string;
  muted: string;
  danger: string;
  dangerBg: string;
  green: string;
  greenBg: string;
  purple: string;
  purpleBg: string;
}

interface TenantAdminAndDeletePanelProps {
  tenantId: string | null;
  organisationId: string;
  tenantName: string;
  colors: Palette;
  onTenantDeleted: () => void;
  onAdminsChanged?: () => void;
}

export function TenantAdminAndDeletePanel({
  tenantId,
  organisationId,
  tenantName,
  colors: C,
  onTenantDeleted,
  onAdminsChanged,
}: TenantAdminAndDeletePanelProps) {
  const [admins, setAdmins] = useState<TenantAdminRecord[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Add Admin form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);

  // One-time revealed credential banner
  const [issuedCred, setIssuedCred] = useState<{ identifier: string; password: string; label: string } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  // Inline remove admin confirmation
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Permanent tenant deletion state
  const [showDeleteGate, setShowDeleteGate] = useState(false);
  const [typedDeleteName, setTypedDeleteName] = useState('');
  const [deletingTenant, setDeletingTenant] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadAdmins = useCallback(async () => {
    if (!tenantId) {
      setAdmins([]);
      return;
    }
    setLoadingAdmins(true);
    setAdminError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('manage-tenant-admins', {
        body: { operation: 'list', tenant_id: tenantId, organisation_id: organisationId },
      });
      if (error || !data?.success) {
        setAdminError(error?.message || data?.message || 'Could not load tenant admins.');
        return;
      }
      setAdmins(Array.isArray(data.admins) ? data.admins : []);
    } catch (err: any) {
      setAdminError(err?.message || 'Could not load tenant admins.');
    } finally {
      setLoadingAdmins(false);
    }
  }, [tenantId, organisationId]);

  useEffect(() => {
    setIssuedCred(null);
    setShowAddForm(false);
    setNewFullName('');
    setNewEmail('');
    setConfirmRemoveId(null);
    setShowDeleteGate(false);
    setTypedDeleteName('');
    setDeleteError(null);
    void loadAdmins();
  }, [tenantId, organisationId, loadAdmins]);

  const handleCopyIssued = () => {
    if (!issuedCred) return;
    const text = `Tenant: ${tenantName}\nAdmin Login: ${issuedCred.identifier}\nTemporary Password: ${issuedCred.password}`;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    } else {
      Clipboard.setString(text);
    }
    setCopiedCred(true);
    setTimeout(() => setCopiedCred(false), 2000);
  };

  const handleAddAdmin = async () => {
    if (!tenantId) return;
    const email = newEmail.trim().toLowerCase();
    const fullName = newFullName.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAdminError('Please enter a valid admin email address.');
      return;
    }

    setAddingAdmin(true);
    setAdminError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('manage-tenant-admins', {
        body: {
          operation: 'add',
          tenant_id: tenantId,
          organisation_id: organisationId,
          email,
          full_name: fullName || `${tenantName} Admin`,
        },
      });
      if (error || !data?.success) {
        setAdminError(error?.message || data?.message || 'Failed to add admin.');
        return;
      }

      setIssuedCred({
        identifier: data.login_identifier || email,
        password: data.temporary_password || '',
        label: 'New admin created — copy temporary password now (shown once)',
      });
      setNewFullName('');
      setNewEmail('');
      setShowAddForm(false);
      await loadAdmins();
      onAdminsChanged?.();
    } catch (err: any) {
      setAdminError(err?.message || 'Failed to add admin.');
    } finally {
      setAddingAdmin(false);
    }
  };

  const handleResetAdminPassword = async (admin: TenantAdminRecord) => {
    if (!tenantId) return;
    setActionBusyId(admin.id);
    setAdminError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('manage-tenant-admins', {
        body: {
          operation: 'reset_password',
          tenant_id: tenantId,
          user_id: admin.id,
        },
      });
      if (error || !data?.success) {
        setAdminError(error?.message || data?.message || 'Failed to reset password.');
        return;
      }
      setIssuedCred({
        identifier: data.login_identifier || admin.email || admin.username || '',
        password: data.temporary_password || '',
        label: `Password reset for ${admin.full_name} — copy now (shown once)`,
      });
    } catch (err: any) {
      setAdminError(err?.message || 'Failed to reset password.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleToggleActive = async (admin: TenantAdminRecord) => {
    if (!tenantId) return;
    setActionBusyId(admin.id);
    setAdminError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('manage-tenant-admins', {
        body: {
          operation: 'set_active',
          tenant_id: tenantId,
          user_id: admin.id,
          is_active: !admin.is_active,
        },
      });
      if (error || !data?.success) {
        setAdminError(error?.message || data?.message || 'Failed to update admin status.');
        return;
      }
      await loadAdmins();
      onAdminsChanged?.();
    } catch (err: any) {
      setAdminError(err?.message || 'Failed to update admin status.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRemoveAdmin = async (admin: TenantAdminRecord) => {
    if (!tenantId) return;
    setActionBusyId(admin.id);
    setAdminError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('manage-tenant-admins', {
        body: {
          operation: 'remove',
          tenant_id: tenantId,
          user_id: admin.id,
        },
      });
      if (error || !data?.success) {
        setAdminError(error?.message || data?.message || 'Failed to remove admin.');
        return;
      }
      setConfirmRemoveId(null);
      await loadAdmins();
      onAdminsChanged?.();
    } catch (err: any) {
      setAdminError(err?.message || 'Failed to remove admin.');
    } finally {
      setActionBusyId(null);
    }
  };

  const confirmMatches =
    tenantName.trim().length > 0 &&
    typedDeleteName.trim().toLowerCase() === tenantName.trim().toLowerCase();

  const handleDeleteTenantPermanently = async () => {
    if (!confirmMatches || deletingTenant) return;
    setDeletingTenant(true);
    setDeleteError(null);
    try {
      const { data, error } = await apiClient.functions.invoke('delete-tenant', {
        body: {
          tenant_id: tenantId,
          organisation_id: organisationId,
          confirm_name: typedDeleteName.trim(),
        },
      });
      if (error || !data?.success) {
        setDeleteError(error?.message || data?.message || 'Could not permanently delete tenant.');
        return;
      }
      onTenantDeleted();
    } catch (err: any) {
      setDeleteError(err?.message || 'Could not permanently delete tenant.');
    } finally {
      setDeletingTenant(false);
    }
  };

  return (
    <View style={{ gap: 16, marginBottom: 18 }}>
      {/* Multiple Admins Management */}
      {tenantId ? (
        <View
          style={{
            backgroundColor: C.bg,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: C.border,
            padding: 14,
            gap: 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Users size={16} color={C.accent} />
              <View>
                <Text style={{ color: C.text, fontFamily: 'Outfit_700Bold', fontSize: 13.5 }}>
                  Tenant Admins ({admins.length})
                </Text>
                <Text style={{ color: C.muted, fontSize: 11 }}>
                  Add multiple co-admins, reset passwords, or revoke individual access
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => {
                setShowAddForm((v) => !v);
                setAdminError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Add tenant admin"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 9,
                backgroundColor: showAddForm ? C.surface : C.accentBg,
                borderWidth: 1,
                borderColor: showAddForm ? C.border : C.accent + '60',
              }}
            >
              {showAddForm ? <X size={13} color={C.muted} /> : <UserPlus size={13} color={C.accent} />}
              <Text style={{ color: showAddForm ? C.muted : C.accent, fontFamily: 'Outfit_700Bold', fontSize: 11.5 }}>
                {showAddForm ? 'Cancel' : 'Add Admin'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* One-time credential banner */}
          {issuedCred ? (
            <View
              style={{
                backgroundColor: C.greenBg,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: C.green + '60',
                padding: 11,
                gap: 6,
              }}
            >
              <Text style={{ color: C.green, fontFamily: 'Outfit_700Bold', fontSize: 11.5 }}>
                {issuedCred.label}
              </Text>
              <Text selectable style={{ color: C.text, fontSize: 12 }}>
                Login: {issuedCred.identifier}
              </Text>
              <Text selectable style={{ color: C.text, fontFamily: 'Outfit_700Bold', fontSize: 13 }}>
                Password: {issuedCred.password}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                <TouchableOpacity
                  onPress={handleCopyIssued}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: C.surface,
                    borderWidth: 1,
                    borderColor: C.green + '60',
                  }}
                >
                  {copiedCred ? <Check size={13} color={C.green} /> : <Copy size={13} color={C.green} />}
                  <Text style={{ color: C.green, fontFamily: 'Outfit_700Bold', fontSize: 11.5 }}>
                    {copiedCred ? 'Copied!' : 'Copy Credentials'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setIssuedCred(null)}
                  style={{ paddingHorizontal: 8, paddingVertical: 6 }}
                >
                  <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '600' }}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {/* Add Admin Form */}
          {showAddForm ? (
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: C.border,
                padding: 12,
                gap: 8,
              }}
            >
              <TextInput
                value={newFullName}
                onChangeText={setNewFullName}
                placeholder="Admin full name (e.g. Coordinator Priya)"
                placeholderTextColor={C.muted}
                style={{
                  backgroundColor: C.bg,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: C.border,
                  paddingHorizontal: 11,
                  paddingVertical: 9,
                  color: C.text,
                  fontSize: 13,
                }}
              />
              <TextInput
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder="Admin email (e.g. coordinator@campus.edu)"
                placeholderTextColor={C.muted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={{
                  backgroundColor: C.bg,
                  borderRadius: 9,
                  borderWidth: 1,
                  borderColor: C.border,
                  paddingHorizontal: 11,
                  paddingVertical: 9,
                  color: C.text,
                  fontSize: 13,
                }}
              />
              <TouchableOpacity
                onPress={() => void handleAddAdmin()}
                disabled={addingAdmin}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingVertical: 10,
                  borderRadius: 9,
                  backgroundColor: C.green,
                  opacity: addingAdmin ? 0.65 : 1,
                }}
              >
                {addingAdmin ? (
                  <ActivityIndicator size="small" color={C.bg} />
                ) : (
                  <>
                    <UserPlus size={14} color={C.bg} />
                    <Text style={{ color: C.bg, fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                      Create Admin &amp; Generate Password
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {adminError ? (
            <Text style={{ color: C.danger, fontSize: 12, fontWeight: '600' }}>{adminError}</Text>
          ) : null}

          {/* Admin List */}
          {loadingAdmins ? (
            <ActivityIndicator color={C.accent} size="small" style={{ alignSelf: 'flex-start' }} />
          ) : admins.length === 0 ? (
            <Text style={{ color: C.muted, fontSize: 12 }}>
              No tenant admin accounts found yet. Click Add Admin above to create one.
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              {admins.map((admin) => {
                const isBusy = actionBusyId === admin.id;
                const confirmingRemove = confirmRemoveId === admin.id;
                return (
                  <View
                    key={admin.id}
                    style={{
                      backgroundColor: C.surface,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: C.border,
                      padding: 10,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontFamily: 'Outfit_700Bold', fontSize: 13 }}>
                          {admin.full_name}
                        </Text>
                        <Text style={{ color: C.muted, fontSize: 11.5 }}>
                          {admin.email || admin.username || '—'}
                        </Text>
                      </View>
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'Outfit_700Bold',
                          color: admin.is_active ? C.green : C.danger,
                        }}
                      >
                        {admin.is_active ? 'Active' : 'Paused'}
                      </Text>
                    </View>

                    {confirmingRemove ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: C.danger, fontSize: 11.5, flex: 1 }}>
                          Remove this admin permanently?
                        </Text>
                        <TouchableOpacity
                          onPress={() => setConfirmRemoveId(null)}
                          style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, borderWidth: 1, borderColor: C.border }}
                        >
                          <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleRemoveAdmin(admin)}
                          disabled={isBusy}
                          style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7, backgroundColor: C.danger }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>Confirm Remove</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => void handleResetAdminPassword(admin)}
                          disabled={isBusy}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: 7,
                            backgroundColor: C.bg,
                            borderWidth: 1,
                            borderColor: C.border,
                          }}
                        >
                          <KeyRound size={12} color={C.accent} />
                          <Text style={{ color: C.text, fontSize: 11, fontWeight: '600' }}>Reset Password</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => void handleToggleActive(admin)}
                          disabled={isBusy}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: 7,
                            backgroundColor: C.bg,
                            borderWidth: 1,
                            borderColor: C.border,
                          }}
                        >
                          <Power size={12} color={admin.is_active ? C.muted : C.green} />
                          <Text style={{ color: C.text, fontSize: 11, fontWeight: '600' }}>
                            {admin.is_active ? 'Pause' : 'Activate'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setConfirmRemoveId(admin.id)}
                          disabled={isBusy}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: 7,
                            backgroundColor: C.dangerBg,
                            borderWidth: 1,
                            borderColor: C.danger + '40',
                          }}
                        >
                          <Trash2 size={12} color={C.danger} />
                          <Text style={{ color: C.danger, fontSize: 11, fontWeight: '600' }}>Remove</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* Danger Zone: Permanent Tenant Deletion */}
      <View
        style={{
          backgroundColor: C.dangerBg,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: C.danger + '55',
          padding: 14,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <AlertTriangle size={16} color={C.danger} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.danger, fontFamily: 'Outfit_700Bold', fontSize: 13 }}>
                Danger Zone · Delete Tenant
              </Text>
              <Text style={{ color: C.muted, fontSize: 11 }}>
                Permanently erase this tenant, its festivals, rosters, results, and tenant-only admin accounts.
              </Text>
            </View>
          </View>
          {!showDeleteGate ? (
            <TouchableOpacity
              onPress={() => {
                setShowDeleteGate(true);
                setTypedDeleteName('');
                setDeleteError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete tenant permanently"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 9,
                backgroundColor: C.surface,
                borderWidth: 1,
                borderColor: C.danger + '70',
              }}
            >
              <Trash2 size={13} color={C.danger} />
              <Text style={{ color: C.danger, fontFamily: 'Outfit_700Bold', fontSize: 11.5 }}>
                Delete Tenant
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {showDeleteGate ? (
          <View
            style={{
              backgroundColor: C.surface,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: C.danger + '55',
              padding: 12,
              gap: 9,
            }}
          >
            <Text style={{ color: C.text, fontSize: 12, lineHeight: 17 }}>
              This action cannot be undone. Type{' '}
              <Text style={{ fontFamily: 'Outfit_700Bold', color: C.danger }}>{tenantName}</Text> to confirm permanent deletion:
            </Text>
            <TextInput
              value={typedDeleteName}
              onChangeText={setTypedDeleteName}
              placeholder={`Type "${tenantName}"`}
              placeholderTextColor={C.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                backgroundColor: C.bg,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: confirmMatches ? C.danger : C.border,
                paddingHorizontal: 11,
                paddingVertical: 9,
                color: C.text,
                fontSize: 13,
              }}
            />
            {deleteError ? (
              <Text style={{ color: C.danger, fontSize: 11.5, fontWeight: '600' }}>{deleteError}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  setShowDeleteGate(false);
                  setTypedDeleteName('');
                  setDeleteError(null);
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: C.border,
                  backgroundColor: C.bg,
                }}
              >
                <Text style={{ color: C.muted, fontFamily: 'Outfit_700Bold', fontSize: 12 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void handleDeleteTenantPermanently()}
                disabled={!confirmMatches || deletingTenant}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 13,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: C.danger,
                  opacity: !confirmMatches || deletingTenant ? 0.45 : 1,
                }}
              >
                {deletingTenant ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Trash2 size={13} color="#FFFFFF" />
                )}
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 12 }}>
                  Permanently Delete Tenant
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}
