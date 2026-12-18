import { coreColor, coreAlpha } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Platform, Clipboard, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { SsfButton } from '../../../components/ui/SsfButton';
import { SsfCard } from '../../../components/ui/SsfCard';
import { getPortalCardAccent, getPortalCardColumns, getPortalCardWidth, PORTAL_CARD_GAP } from '../../../components/admin/portalCardLayout';
import { SsfInput } from '../../../components/ui/SsfInput';
import { useOrganisations } from '../../../core/hooks/useOrganisations';
import { useFestival } from '../../../core/hooks/useFestival';
import { apiClient } from '../../../core/config/apiClient';
import { buildTeamStatsByOrganisation } from '../../../core/utils/dataVisibility';
import { ArrowLeft, Plus, Building2, User, Archive, ExternalLink, RefreshCw, RotateCcw, Trash2, Users, Layers } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SsfTableSkeleton } from '../../../components/ui/SsfSkeleton';
import { useOnboardingEnabled } from '../../../core/hooks/useOnboardingEnabled';
import { WorkOsBoardHeader, WorkOsGroup, WorkOsStatusCell } from '@/components/ui/WorkOsBoard';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { getResponsiveModalLayout } from '@/core/utils/responsiveWidget';

export default function SubOrganisationsManager() {
  const router = useRouter();
  const onboarding = useOnboardingEnabled();
  const { width, height } = useWindowDimensions();
  const isPhone = width < 640;
  const createTeamLayout = getResponsiveModalLayout(width, height, 'formMedium', { allowBottomSheetOnPhone: true });
  const [cardsWidth, setCardsWidth] = useState(0);
  const cardsAvailableWidth = cardsWidth || width - 32;
  const cardColumns = getPortalCardColumns(cardsAvailableWidth);
  const cardWidth = getPortalCardWidth(cardsAvailableWidth, cardColumns, Platform.OS === 'web');
  
  const { 
    childOrganisations: orgs, 
    archivedChildOrganisations: archivedOrgs,
    archivedChildOrganisationsError,
    refetchArchivedChildOrganisations,
    childOrganisationsError,
    refetchChildOrganisations,
    isLoadingChildren: loading, 
    createOrganisation, 
    isCreating, 
    archiveOrganisation,
    isArchiving,
    restoreOrganisation,
    isRestoring,
    deleteArchivedOrganisation,
    isDeletingArchived,
    isLoadingArchivedChildren,
    resetCredential,
    isResettingCredential
  } = useOrganisations();
  const { useActiveFestival } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [orgViewMode, setOrgViewMode] = useState<'table' | 'cards'>('table');
  const listedOrgs = (showArchived ? archivedOrgs : orgs).filter((org: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (org.name || '').toLowerCase().includes(q) || (org.admin_email || '').toLowerCase().includes(q);
  });

  const { data: teamActivityRaw } = useQuery({
    queryKey: ['team_activity_summary', activeFestival?.id ?? 'all', orgs.length],
    enabled: orgs.length > 0 || archivedOrgs.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      let partQuery = apiClient
        .from('participants')
        .select('id, organisation_id, org_name, name, chest_number, category_code, status, is_terminated')
        .eq('is_terminated', false)
        .limit(5000);
      let regQuery = apiClient
        .from('registrations')
        .select('id, item_id, participant_id, group_leader_participant_id, organisation_id, status, is_group_registration, entry_kind')
        .limit(10000);
      if (activeFestival?.id) {
        partQuery = partQuery.eq('festival_id', activeFestival.id);
        regQuery = regQuery.eq('festival_id', activeFestival.id);
      }
      const [partsRes, regsRes, gmRes] = await Promise.all([
        partQuery,
        regQuery,
        apiClient.from('group_members').select('registration_id, participant_id').limit(10000),
      ]);
      return {
        participants: Array.isArray(partsRes.data) ? (partsRes.data as Record<string, unknown>[]) : [],
        registrations: Array.isArray(regsRes.data) ? (regsRes.data as Record<string, unknown>[]) : [],
        groupMembers: Array.isArray(gmRes.data) ? (gmRes.data as Record<string, unknown>[]) : [],
      };
    },
  });

  const teamStatsByOrg = useMemo(() => {
    const allOrgs = [...orgs, ...archivedOrgs];
    if (!teamActivityRaw || allOrgs.length === 0) return {};
    return buildTeamStatsByOrganisation({
      organisations: allOrgs.map((o: any) => ({ id: String(o.id), name: o.name ?? null })),
      participants: teamActivityRaw.participants,
      registrations: teamActivityRaw.registrations,
      groupMembers: teamActivityRaw.groupMembers,
    });
  }, [orgs, archivedOrgs, teamActivityRaw]);

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attemptKey, setAttemptKey] = useState('');
  const [bannerFeedback, setBannerFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    busy?: boolean;
    error?: string | null;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Auto-suggest logic
  useEffect(() => {
    if (!usernameEdited) {
      const suggested = newOrgName
        .trim()
        .toLowerCase()
        .replace(/[\s\-]+/g, '_')
        .replace(/[^a-z0-9_]/g, '')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40);
      setNewUsername(suggested);
    }
  }, [newOrgName, usernameEdited]);

  const openCreateModal = () => {
    setNewOrgName('');
    setNewUsername('');
    setUsernameEdited(false);
    setErrorMsg('');
    setAttemptKey(`child-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setModalVisible(true);
  };

  const handleArchiveOrg = (org: any) => {
    setConfirmDialog({
      title: 'Archive Team',
      message: `Archive "${org.name}"? This archives the organisation and preserves participant, registration, result and festival history.`,
      confirmLabel: 'Archive Team',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
          await archiveOrganisation(org.id);
          setConfirmDialog(null);
          setBannerFeedback({ tone: 'ok', text: `"${org.name}" archived. Festival history preserved.` });
        } catch (err: any) {
          setConfirmDialog((prev) => (prev ? { ...prev, busy: false, error: err?.message || 'Archive failed.' } : prev));
        }
      },
    });
  };

  const handleRestoreOrg = (org: any) => {
    setConfirmDialog({
      title: 'Restore Team',
      message: `Reactivate “${org.name}”? It will be visible in the active organisation list again.`,
      confirmLabel: 'Restore Team',
      tone: 'primary',
      onConfirm: async () => {
        setConfirmDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
          await restoreOrganisation(org.id);
          setConfirmDialog(null);
          setBannerFeedback({ tone: 'ok', text: `"${org.name}" restored to active teams.` });
        } catch (err: any) {
          setConfirmDialog((prev) => (prev ? { ...prev, busy: false, error: err?.message || 'Restore failed.' } : prev));
        }
      },
    });
  };

  const handleDeleteArchivedOrg = (org: any) => {
    setConfirmDialog({
      title: 'Delete Team Permanently',
      message: `Permanently delete “${org.name}”? This cannot be undone. The operation will be blocked if the organisation has child organisations or linked records.`,
      confirmLabel: 'Delete Permanently',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
          await deleteArchivedOrganisation(org.id);
          setConfirmDialog(null);
          setBannerFeedback({ tone: 'ok', text: `"${org.name}" deleted permanently.` });
        } catch (err: any) {
          setConfirmDialog((prev) => (prev ? { ...prev, busy: false, error: err?.message || 'Delete failed.' } : prev));
        }
      },
    });
  };

  const handleResetPassword = (org: any) => {
    setConfirmDialog({
      title: 'Reset Admin Password',
      message: `Reset password for "${org.name}"? A new temporary password will be generated and copied to your clipboard.`,
      confirmLabel: 'Reset Password',
      tone: 'danger',
      onConfirm: async () => {
        setConfirmDialog((prev) => (prev ? { ...prev, busy: true, error: null } : prev));
        try {
          const res = await resetCredential(org.id);
          const tempPass = res?.temporary_password;
          const loginId = res?.login_identifier || org.admin_email || '—';
          const copyText = `Login Identifier: ${loginId}\nTemporary password: ${tempPass}`;
          if (Platform.OS === 'web' && navigator.clipboard?.writeText) {
            try {
              await navigator.clipboard.writeText(copyText);
            } catch {
              // ignore clipboard errors in sandboxed iframes
            }
          } else if (Platform.OS !== 'web') {
            Clipboard.setString(copyText);
          }
          setConfirmDialog(null);
          setBannerFeedback({
            tone: 'ok',
            text: `Password reset for "${org.name}" · Login: ${loginId} · Temp password: ${tempPass}`,
          });
        } catch (err: any) {
          setConfirmDialog((prev) => (prev ? { ...prev, busy: false, error: err?.message || 'Reset failed.' } : prev));
        }
      },
    });
  };

  const handleCreate = async () => {
    if (!newOrgName.trim()) {
      setErrorMsg('Please enter the team name.');
      return;
    }
    
    const normalizedUsername = newUsername.trim().toLowerCase();
    
    if (!normalizedUsername) {
      setErrorMsg('Username must contain 3–40 lowercase letters, numbers or underscores.');
      return;
    }
    if (!/^[a-z0-9_]{3,40}$/.test(normalizedUsername)) {
      setErrorMsg('Username must contain 3–40 lowercase letters, numbers or underscores.');
      return;
    }
    
    setErrorMsg('');

    try {
      const result = await createOrganisation({
        orgName: newOrgName,
        orgType: 'unit',
        username: normalizedUsername,
        idempotencyKey: attemptKey
      });
      setModalVisible(false);
      setNewOrgName('');
      setNewUsername('');
      setUsernameEdited(false);

      const tempPass = result?.temporary_password;
      const loginId = result?.login_identifier || result?.admin_email;
      setBannerFeedback({
        tone: 'ok',
        text: `Team created · Login: ${loginId} · Username: ${result?.username || normalizedUsername} · Temp password: ${tempPass}`,
      });
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: coreColor('#F5F5F7', 'background') }}>
      <Animated.View entering={FadeInDown.duration(350)} style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
          <WorkOsBoardHeader
            boardId="teams-organisations-board"
            title="Teams & Organisations"
            description={`${listedOrgs.length} ${showArchived ? 'archived' : 'active'} units · Hierarchy & team portal access`}
            views={[
              { id: 'table', label: 'Table', icon: 'table' },
              { id: 'cards', label: 'Cards', icon: 'cards' },
            ]}
            activeView={orgViewMode}
            onViewChange={(v) => setOrgViewMode(v as any)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search teams or admin accounts..."
            searchInputId="teams-search-input"
            primaryActionLabel={onboarding.enabled ? 'Add Team' : undefined}
            primaryActionId="teams-add-btn"
            onPrimaryAction={onboarding.enabled ? openCreateModal : undefined}
            secondaryActions={
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: 'rgba(118, 118, 128, 0.12)',
                  borderRadius: 11,
                  padding: 3,
                  gap: 2,
                }}
              >
                <TouchableOpacity
                  testID="teams-filter-active"
                  onPress={() => setShowArchived(false)}
                  style={{
                    height: 30,
                    paddingHorizontal: 13,
                    borderRadius: 8.5,
                    backgroundColor: !showArchived ? '#FFFFFF' : 'transparent',
                    justifyContent: 'center',
                    ...(!showArchived && Platform.OS === 'web' ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any) : {}),
                  }}
                >
                  <Text style={{ fontFamily: !showArchived ? 'Outfit_600SemiBold' : 'Outfit_500Medium', fontSize: 12, color: !showArchived ? '#1D1D1F' : '#6E6E73' }}>
                    Active ({orgs.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="teams-filter-archived"
                  onPress={() => setShowArchived(true)}
                  style={{
                    height: 30,
                    paddingHorizontal: 13,
                    borderRadius: 8.5,
                    backgroundColor: showArchived ? '#FFFFFF' : 'transparent',
                    justifyContent: 'center',
                    ...(showArchived && Platform.OS === 'web' ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any) : {}),
                  }}
                >
                  <Text style={{ fontFamily: showArchived ? 'Outfit_600SemiBold' : 'Outfit_500Medium', fontSize: 12, color: showArchived ? '#1D1D1F' : '#6E6E73' }}>
                    Archived ({archivedOrgs.length})
                  </Text>
                </TouchableOpacity>
              </View>
            }
          />

          <View style={{ paddingHorizontal: width < 640 ? 12 : 24, paddingTop: 20, maxWidth: 1580, width: '100%', alignSelf: 'center' }}>
            {bannerFeedback && (
              <View
                style={{
                  marginBottom: 16,
                  padding: 13,
                  borderRadius: 12,
                  backgroundColor: bannerFeedback.tone === 'ok' ? '#ECFDF5' : '#FEF2F2',
                  borderWidth: 1,
                  borderColor: bannerFeedback.tone === 'ok' ? '#A7F3D0' : '#FECACA',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <Text style={{ flex: 1, fontFamily: 'Outfit_500Medium', fontSize: 12.5, color: bannerFeedback.tone === 'ok' ? '#065F46' : '#991B1B' }}>
                  {bannerFeedback.text}
                </Text>
                <TouchableOpacity onPress={() => setBannerFeedback(null)} style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#6E6E73' }}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            )}
            {!onboarding.enabled && (
              <View
                style={{
                  marginBottom: 16,
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: '#FEF4DF',
                  borderWidth: 1,
                  borderColor: 'rgba(148, 91, 0, 0.22)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 13, color: '#945B00' }}>
                    Team onboarding unavailable
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#6E6E73', marginTop: 2 }}>
                    Activate onboarding on the frontend to enable Add Team and password reset actions.
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={onboarding.activate}
                  accessibilityRole="button"
                  accessibilityLabel="Activate onboarding"
                  style={{
                    height: 36,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: '#945B00',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                    Activate Onboarding
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            {(showArchived ? isLoadingArchivedChildren : loading) ? (
              <SsfTableSkeleton rows={6} columns={3} compact />
            ) : (showArchived ? archivedChildOrganisationsError : childOrganisationsError) ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 60, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }}>
                <Building2 size={44} color="#E85A28" />
                <Text style={{ fontFamily: "Outfit_400Regular", color: '#C83E14', marginTop: 14, textAlign: 'center' }}>
                  Unable to load teams. Check your connection and try again.
                </Text>
                <TouchableOpacity
                  onPress={() => showArchived ? refetchArchivedChildOrganisations() : refetchChildOrganisations()}
                  style={{ marginTop: 14, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: '#007AFF' }}
                >
                  <Text style={{ fontFamily: "Outfit_600SemiBold", color: '#FFFFFF' }}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : listedOrgs.length === 0 ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 60, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }}>
                <Building2 size={44} color="#86868B" />
                <Text style={{ fontFamily: "Outfit_500Medium", color: '#6E6E73', marginTop: 14 }}>{showArchived ? 'No archived teams.' : 'No teams found.'}</Text>
              </View>
            ) : orgViewMode === 'table' ? (
              <WorkOsGroup
                groupId={showArchived ? 'group-teams-archived' : 'group-teams-active'}
                title={showArchived ? 'Archived Teams' : 'Active Festival Teams'}
                accentColor={showArchived ? '#F2A723' : '#007AFF'}
                count={listedOrgs.length}
                columns={width >= 768 ? [
                  { label: 'Team / Organisation', flex: 2 },
                  { label: 'Participants', width: 108, align: 'center' },
                  { label: 'Programs', width: 96, align: 'center' },
                  { label: 'Admin Account', flex: 1.4 },
                  { label: 'Status', width: 108, align: 'center' },
                  { label: 'Actions', width: 226, align: 'right' },
                ] : undefined}
                summarySegments={[
                  { label: showArchived ? 'Archived' : 'Active', count: listedOrgs.length, color: showArchived ? '#F2A723' : '#0C8B69' },
                ]}
              >
                {listedOrgs.map((org: any, idx: number) => {
                  const orgStats = teamStatsByOrg[org.id] || { participantCount: 0, programCount: 0, registrationCount: 0 };
                  return (
                  <View
                    key={org.id}
                    {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
                    style={{
                      flexDirection: width >= 768 ? 'row' : 'column',
                      alignItems: width >= 768 ? 'center' : 'flex-start',
                      paddingHorizontal: 16,
                      paddingVertical: 13,
                      minHeight: 56,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: 'rgba(0, 0, 0, 0.06)',
                      backgroundColor: '#FFFFFF',
                      gap: width >= 768 ? 0 : 8,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => !showArchived && router.push(`/unit-profile/${org.id}`)}
                      activeOpacity={showArchived ? 1 : 0.7}
                      style={{ flex: 2, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}
                    >
                      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#E8F2FF', alignItems: 'center', justifyContent: 'center' }}>
                        <Building2 size={16} color="#007AFF" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14, color: '#1D1D1F' }}>{org.name}</Text>
                        <Text numberOfLines={1} style={{ fontFamily: 'Outfit_500Medium', fontSize: 10.5, color: '#86868B', textTransform: 'uppercase' }}>{org.org_type || 'UNIT'}</Text>
                      </View>
                    </TouchableOpacity>
                    <View style={{ width: width >= 768 ? 108 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, alignItems: width >= 768 ? 'center' : 'flex-start' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#EBF4FF' }}>
                        <Users size={12} color="#007AFF" />
                        <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: '#007AFF' }}>{orgStats.participantCount}</Text>
                      </View>
                    </View>
                    <View style={{ width: width >= 768 ? 96 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, alignItems: width >= 768 ? 'center' : 'flex-start' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#E6F7F1' }}>
                        <Layers size={12} color="#0C8B69" />
                        <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: '#0C8B69' }}>{orgStats.programCount}</Text>
                      </View>
                    </View>
                    <View style={{ flex: 1.4, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: '#6E6E73' }}>{org.admin_email || '—'}</Text>
                    </View>
                    <View style={{ width: width >= 768 ? 108 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, alignItems: width >= 768 ? 'center' : 'flex-start' }}>
                      <WorkOsStatusCell label={showArchived ? 'Archived' : 'Active'} color={showArchived ? 'amber' : 'green'} minWidth={90} style={{ height: 28 }} />
                    </View>
                    <View style={{ width: width >= 768 ? 226 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                      {!showArchived && (
                        <TouchableOpacity
                          onPress={() => router.push(`/unit-profile/${org.id}`)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${org.name}`}
                          style={{ height: 30, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#007AFF', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <ExternalLink size={12} color="#FFFFFF" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#FFFFFF' }}>Open</Text>
                        </TouchableOpacity>
                      )}
                      {!showArchived && onboarding.enabled && (
                        <TouchableOpacity
                          onPress={() => handleResetPassword(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Reset Password for ${org.name}`}
                          disabled={isResettingCredential}
                          style={{ height: 30, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#FDECE6', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <RefreshCw size={12} color="#C83E14" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#C83E14' }}>Reset</Text>
                        </TouchableOpacity>
                      )}
                      {!showArchived && (
                        <TouchableOpacity
                          onPress={() => handleArchiveOrg(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Archive ${org.name}`}
                          disabled={isArchiving}
                          style={{ height: 30, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#FEF4DF', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Archive size={12} color="#945B00" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#945B00' }}>Archive</Text>
                        </TouchableOpacity>
                      )}
                      {showArchived && (
                        <TouchableOpacity onPress={() => handleRestoreOrg(org)} accessibilityRole="button" accessibilityLabel={`Reactivate ${org.name}`} disabled={isRestoring || isDeletingArchived} style={{ height: 30, paddingHorizontal: 11, borderRadius: 999, backgroundColor: '#E4F6F0', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <RotateCcw size={12} color="#086B50" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#086B50' }}>Restore</Text>
                        </TouchableOpacity>
                      )}
                      {showArchived && (
                        <TouchableOpacity onPress={() => handleDeleteArchivedOrg(org)} accessibilityRole="button" accessibilityLabel={`Permanently delete ${org.name}`} disabled={isRestoring || isDeletingArchived} style={{ height: 30, paddingHorizontal: 11, borderRadius: 999, backgroundColor: '#FDECE6', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Trash2 size={12} color="#C83E14" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#C83E14' }}>Delete</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                  );
                })}
              </WorkOsGroup>
            ) : (
              <View onLayout={event => setCardsWidth(event.nativeEvent.layout.width)} style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: PORTAL_CARD_GAP, paddingBottom: 8 }}>
                {listedOrgs.map((org: any, index: number) => {
                  const accent = getPortalCardAccent(index);
                  const orgStats = teamStatsByOrg[org.id] || { participantCount: 0, programCount: 0, registrationCount: 0 };
                  const actionStyle = (backgroundColor: string, borderColor: string) => ({
                    flex: 1,
                    minWidth: 70,
                    height: 36,
                    paddingHorizontal: 8,
                    backgroundColor,
                    alignItems: 'center' as const,
                    justifyContent: 'center' as const,
                    flexDirection: 'row' as const,
                    gap: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor,
                  });

                  return (
                    <SsfCard key={org.id} style={{
                      width: cardWidth,
                      padding: 16,
                      backgroundColor: '#FFFFFF',
                      borderColor: 'rgba(0, 0, 0, 0.06)',
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}>
                        <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: '#E8F2FF', alignItems: 'center', justifyContent: 'center' }}>
                          <Building2 size={18} color="#007AFF" />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: accent.icon }} />
                            <Text numberOfLines={2} style={{ flex: 1, fontFamily: 'Outfit_600SemiBold', fontSize: 14.5, lineHeight: 19, color: '#1D1D1F' }}>{org.name}</Text>
                          </View>
                          <View style={{ alignSelf: 'flex-start', backgroundColor: '#EFEFF4', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 }}>
                            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, color: '#6E6E73', textTransform: 'uppercase' }}>{org.org_type || 'UNIT'}</Text>
                          </View>
                        </View>
                      </View>

                      <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#EBF4FF' }}>
                          <Users size={13} color="#007AFF" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: '#007AFF' }}>{orgStats.participantCount}</Text>
                          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#4B5563' }}>Participants</Text>
                        </View>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#E6F7F1' }}>
                          <Layers size={13} color="#0C8B69" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: '#0C8B69' }}>{orgStats.programCount}</Text>
                          <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#4B5563' }}>Programs</Text>
                        </View>
                      </View>

                      <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(0, 0, 0, 0.06)', flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
                        <User size={14} color="#007AFF" />
                        <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, marginLeft: 7, fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#6E6E73' }}>{org.admin_email || '—'}</Text>
                      </View>

                      <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                        {!showArchived && onboarding.enabled && (
                          <TouchableOpacity
                            onPress={() => handleResetPassword(org)}
                            accessibilityRole="button"
                            accessibilityLabel={`Reset Password for ${org.name}`}
                            disabled={isResettingCredential}
                            style={actionStyle('#FDECE6', 'rgba(200, 62, 20, 0.15)')}
                          >
                            <RefreshCw size={13} color="#C83E14" />
                            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#C83E14' }}>Reset</Text>
                          </TouchableOpacity>
                        )}
                        {!showArchived && <TouchableOpacity
                          onPress={() => router.push(`/unit-profile/${org.id}`)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${org.name}`}
                          style={actionStyle('#007AFF', '#007AFF')}
                        >
                          <ExternalLink size={13} color="#FFFFFF" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#FFFFFF' }}>Open</Text>
                        </TouchableOpacity>}
                        {!showArchived && <TouchableOpacity
                          onPress={() => handleArchiveOrg(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Archive ${org.name}`}
                          disabled={isArchiving}
                          style={actionStyle('#FEF4DF', 'rgba(148, 91, 0, 0.15)')}
                        >
                          <Archive size={13} color="#945B00" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#945B00' }}>Archive</Text>
                        </TouchableOpacity>}
                        {showArchived && <TouchableOpacity onPress={() => handleRestoreOrg(org)} accessibilityRole="button" accessibilityLabel={`Reactivate ${org.name}`} disabled={isRestoring || isDeletingArchived} style={actionStyle('#E4F6F0', 'rgba(8, 107, 80, 0.15)')}>
                          <RotateCcw size={13} color="#086B50" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#086B50' }}>Restore</Text>
                        </TouchableOpacity>}
                        {showArchived && <TouchableOpacity onPress={() => handleDeleteArchivedOrg(org)} accessibilityRole="button" accessibilityLabel={`Permanently delete ${org.name}`} disabled={isRestoring || isDeletingArchived} style={actionStyle('#FDECE6', 'rgba(200, 62, 20, 0.15)')}>
                          <Trash2 size={13} color="#C83E14" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11.5, color: '#C83E14' }}>Delete</Text>
                        </TouchableOpacity>}
                      </View>
                    </SsfCard>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </Animated.View>

      <Modal visible={modalVisible} transparent animationType={createTeamLayout.useBottomSheet ? 'slide' : 'fade'} onRequestClose={() => !isCreating && setModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: coreAlpha(coreColor('#000000', 'overlay'), 0.6), justifyContent: createTeamLayout.useBottomSheet ? 'flex-end' : 'center', alignItems: 'center', padding: createTeamLayout.outerPadding }}>
          <View style={{ width: createTeamLayout.width, maxHeight: createTeamLayout.maxHeight, backgroundColor: ui.colors.surface, borderTopLeftRadius: createTeamLayout.borderRadius, borderTopRightRadius: createTeamLayout.borderRadius, borderBottomLeftRadius: createTeamLayout.useBottomSheet ? 0 : createTeamLayout.borderRadius, borderBottomRightRadius: createTeamLayout.useBottomSheet ? 0 : createTeamLayout.borderRadius, borderWidth: 1, borderColor: ui.colors.border, overflow: 'hidden' }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: createTeamLayout.bodyPaddingX, paddingVertical: createTeamLayout.bodyPaddingY, paddingBottom: createTeamLayout.useBottomSheet && Platform.OS === 'ios' ? 40 : createTeamLayout.bodyPaddingY }}>
              <Text style={{ fontFamily: "Outfit_700Bold", fontSize: 20, color: ui.colors.text, marginBottom: 14 }}>Create Team</Text>
              
              <Text style={{ color: ui.colors.textMuted, fontFamily: "Outfit_400Regular", fontSize: 13, marginBottom: 16 }}>
                Enter the team name and an admin username. A secure admin account and credentials are generated by the server and shown once after linking completes.
              </Text>

              <SsfInput 
                label="Team Name (e.g. Makkaraparamba)"
                value={newOrgName} 
                onChangeText={setNewOrgName} 
                style={{ marginBottom: 16 }}
              />

              <SsfInput
                label="Admin Username (e.g. makkaraparamba_admin)"
                value={newUsername}
                onChangeText={(text) => {
                  setNewUsername(text);
                  setUsernameEdited(true);
                }}
                autoCapitalize="none"
                style={{ marginBottom: 4 }}
              />
              <Text style={{ color: ui.colors.textMuted, fontFamily: "Outfit_400Regular", fontSize: 11, marginBottom: 16 }}>Use 3–40 lowercase letters, numbers or underscores.</Text>

              {errorMsg ? (
                <Text style={{ color: coreColor('#DC2626', 'danger'), fontFamily: "Outfit_400Regular", marginBottom: 16, fontSize: 13 }}>⚠️ {errorMsg}</Text>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <SsfButton 
                  label="Cancel" 
                  variant="outline" 
                  style={{ flex: 1 }} 
                  onPress={() => { setModalVisible(false); setErrorMsg(''); setNewOrgName(''); setNewUsername(''); setUsernameEdited(false); }}
                  disabled={isCreating}
                />
                <SsfButton 
                  label={isCreating ? "Creating account..." : "Create Account"}
                  variant="primary" 
                  style={{ flex: 1 }} 
                  onPress={handleCreate} 
                  disabled={isCreating || !newOrgName.trim() || !newUsername.trim()}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ConfirmActionModal
        visible={!!confirmDialog}
        title={confirmDialog?.title || ''}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        tone={confirmDialog?.tone || 'danger'}
        loading={!!confirmDialog?.busy}
        errorMessage={confirmDialog?.error ?? null}
        onCancel={() => {
          if (!confirmDialog?.busy) setConfirmDialog(null);
        }}
        onConfirm={() => {
          if (confirmDialog) void confirmDialog.onConfirm();
        }}
      />
    </View>
  );
}
