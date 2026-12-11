import { coreColor, coreAlpha } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, Platform, Clipboard, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { SsfButton } from '../../../components/ui/SsfButton';
import { SsfCard } from '../../../components/ui/SsfCard';
import { getPortalCardAccent, getPortalCardColumns, getPortalCardWidth, PORTAL_CARD_GAP } from '../../../components/admin/portalCardLayout';
import { SsfInput } from '../../../components/ui/SsfInput';
import { useOrganisations } from '../../../core/hooks/useOrganisations';
import { ArrowLeft, Plus, Building2, User, Archive, ExternalLink, RefreshCw, RotateCcw, Trash2 } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SsfTableSkeleton } from '../../../components/ui/SsfSkeleton';
import { FEATURE_FLAGS } from '../../../core/config/features';
import { WorkOsBoardHeader, WorkOsGroup, WorkOsStatusCell } from '@/components/ui/WorkOsBoard';

export default function SubOrganisationsManager() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isPhone = width < 640;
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
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [orgViewMode, setOrgViewMode] = useState<'table' | 'cards'>('table');
  const listedOrgs = (showArchived ? archivedOrgs : orgs).filter((org: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (org.name || '').toLowerCase().includes(q) || (org.admin_email || '').toLowerCase().includes(q);
  });

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attemptKey, setAttemptKey] = useState('');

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
    const msg = `Archive "${org.name}"? This archives the organisation and preserves participant, registration, result and festival history.`;
    const doArchive = async () => {
      try {
        await archiveOrganisation(org.id);
        if (Platform.OS === 'web') window.alert('Organisation archived. History preserved.');
        else Alert.alert('Success', 'Organisation archived. History preserved.');
      } catch (err: any) {
        if (Platform.OS === 'web') window.alert('Archive failed: ' + err.message);
        else Alert.alert('Error', err.message);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(msg)) doArchive();
    } else {
      Alert.alert('Archive Team', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Archive', style: 'destructive', onPress: doArchive },
      ]);
    }
  };

  const handleRestoreOrg = async (org: any) => {
    const message = `Reactivate “${org.name}”? It will be visible in the active organisation list again.`;
    const proceed = Platform.OS === 'web'
      ? window.confirm(message)
      : await new Promise<boolean>((resolve) => Alert.alert('Reactivate team', message, [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Reactivate', onPress: () => resolve(true) },
        ]));
    if (!proceed) return;
    try {
      await restoreOrganisation(org.id);
    } catch (err: any) {
      if (Platform.OS === 'web') window.alert(`Reactivation failed: ${err.message}`);
      else Alert.alert('Error', err.message);
    }
  };

  const handleDeleteArchivedOrg = async (org: any) => {
    const message = `Permanently delete “${org.name}”? This cannot be undone. The operation will be blocked if the organisation has child organisations or linked records.`;
    const proceed = Platform.OS === 'web'
      ? window.confirm(message)
      : await new Promise<boolean>((resolve) => Alert.alert('Permanently delete', message, [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Delete permanently', style: 'destructive', onPress: () => resolve(true) },
        ]));
    if (!proceed) return;
    try {
      await deleteArchivedOrganisation(org.id);
    } catch (err: any) {
      if (Platform.OS === 'web') window.alert(`Delete failed: ${err.message}`);
      else Alert.alert('Delete failed', err.message);
    }
  };

  const handleResetPassword = (org: any) => {
    const msg = `Reset password for "${org.name}"? A new temporary password will be shown once.`;
    const doReset = async () => {
      try {
        const res = await resetCredential(org.id);
        const tempPass = res?.temporary_password;
        const loginId = res?.login_identifier || org.admin_email || '—';
        const auditNote = res?.audit_recorded === false ? '\n\nWARNING: the password was reset but the audit record could not be written.' : '';
        const displayMsg = `Password reset successful!\n\nLogin Identifier: ${loginId}\nTemporary password: ${tempPass}${auditNote}\n\nThis password is shown once and is not stored. Deliver it securely to the admin and ask them to change it.`;
        if (Platform.OS === 'web') {
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(`Login Identifier: ${loginId}\nTemporary password: ${tempPass}`);
          }
          window.alert(displayMsg);
        } else {
          Alert.alert('Credential reset complete', displayMsg, [
            { text: 'Copy credentials', onPress: () => Clipboard.setString(`Login Identifier: ${loginId}\nTemporary password: ${tempPass}`) },
            { text: 'Done' },
          ]);
        }
      } catch (err: any) {
        if (Platform.OS === 'web') window.alert('Reset failed: ' + err.message);
        else Alert.alert('Error', err.message);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(msg)) doReset();
    } else {
      Alert.alert('Reset Password', msg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: doReset },
      ]);
    }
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
      const displayMsg = `Team created and linked!\n\nLogin Identifier: ${loginId}\nUsername: ${result?.username || normalizedUsername}\nTemporary password: ${tempPass}`;

      if (Platform.OS === 'web') {
        window.alert(displayMsg);
      } else {
        Alert.alert('Team created', `${displayMsg}\n\nThis password is shown once and is not stored.`, [
          { text: 'Copy credentials', onPress: () => Clipboard.setString(`Login Identifier: ${loginId}\nTemporary password: ${tempPass}`) },
          { text: 'Done' },
        ]);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: coreColor('#F6F7FB', 'background') }}>
      <Animated.View entering={FadeInDown.duration(350)} style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }}>
          <WorkOsBoardHeader
            boardId="teams-organisations-board"
            title="Teams & Organisations Board"
            description={`${listedOrgs.length} ${showArchived ? 'archived' : 'active'} units · Hierarchy & team portal access`}
            views={[
              { id: 'table', label: 'Main Table', icon: 'table' },
              { id: 'cards', label: 'Cards', icon: 'cards' },
            ]}
            activeView={orgViewMode}
            onViewChange={(v) => setOrgViewMode(v as any)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search teams or admin accounts..."
            searchInputId="teams-search-input"
            primaryActionLabel={FEATURE_FLAGS.ENABLE_ONBOARDING ? 'Add Team' : undefined}
            primaryActionId="teams-add-btn"
            onPrimaryAction={FEATURE_FLAGS.ENABLE_ONBOARDING ? openCreateModal : undefined}
            secondaryActions={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  testID="teams-filter-active"
                  onPress={() => setShowArchived(false)}
                  style={{
                    height: 36,
                    paddingHorizontal: 12,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: !showArchived ? '#0073EA' : '#D0D4E4',
                    backgroundColor: !showArchived ? '#E5F1FD' : '#FFFFFF',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: !showArchived ? '#0073EA' : '#676879' }}>
                    Active ({orgs.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  testID="teams-filter-archived"
                  onPress={() => setShowArchived(true)}
                  style={{
                    height: 36,
                    paddingHorizontal: 12,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: showArchived ? '#FDAB3D' : '#D0D4E4',
                    backgroundColor: showArchived ? '#FFF4E5' : '#FFFFFF',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: showArchived ? '#E8951F' : '#676879' }}>
                    Archived ({archivedOrgs.length})
                  </Text>
                </TouchableOpacity>
              </View>
            }
          />

          <View style={{ paddingHorizontal: width < 640 ? 12 : 24, paddingTop: 18, maxWidth: 1620, width: '100%', alignSelf: 'center' }}>
            {(showArchived ? isLoadingArchivedChildren : loading) ? (
              <SsfTableSkeleton rows={6} columns={3} compact />
            ) : (showArchived ? archivedChildOrganisationsError : childOrganisationsError) ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 60, backgroundColor: '#FFFFFF', borderRadius: 8, borderWidth: 1, borderColor: '#E6E9EF' }}>
                <Building2 size={44} color="#E2445C" />
                <Text style={{ fontFamily: "Outfit_400Regular", color: '#C9324A', marginTop: 14, textAlign: 'center' }}>
                  Unable to load teams. Check your connection and try again.
                </Text>
                <TouchableOpacity
                  onPress={() => showArchived ? refetchArchivedChildOrganisations() : refetchChildOrganisations()}
                  style={{ marginTop: 14, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 6, backgroundColor: '#0073EA' }}
                >
                  <Text style={{ fontFamily: "Outfit_700Bold", color: '#FFFFFF' }}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : listedOrgs.length === 0 ? (
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 60, backgroundColor: '#FFFFFF', borderRadius: 8, borderWidth: 1, borderColor: '#E6E9EF' }}>
                <Building2 size={44} color="#9699A6" />
                <Text style={{ fontFamily: "Outfit_500Medium", color: '#676879', marginTop: 14 }}>{showArchived ? 'No archived teams.' : 'No teams found.'}</Text>
              </View>
            ) : orgViewMode === 'table' ? (
              <WorkOsGroup
                groupId={showArchived ? 'group-teams-archived' : 'group-teams-active'}
                title={showArchived ? 'Archived Teams' : 'Active Festival Teams'}
                accentColor={showArchived ? '#FDAB3D' : '#0073EA'}
                count={listedOrgs.length}
                columns={width >= 768 ? [
                  { label: 'Team / Organisation', flex: 2 },
                  { label: 'Type', width: 100 },
                  { label: 'Admin Account', flex: 1.5 },
                  { label: 'Status', width: 118, align: 'center' },
                  { label: 'Actions', width: 220, align: 'right' },
                ] : undefined}
                summarySegments={[
                  { label: showArchived ? 'Archived' : 'Active', count: listedOrgs.length, color: showArchived ? '#FDAB3D' : '#00C875' },
                ]}
              >
                {listedOrgs.map((org: any, idx: number) => (
                  <View
                    key={org.id}
                    {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
                    style={{
                      flexDirection: width >= 768 ? 'row' : 'column',
                      alignItems: width >= 768 ? 'center' : 'flex-start',
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: '#E6E9EF',
                      backgroundColor: '#FFFFFF',
                      gap: width >= 768 ? 0 : 8,
                    }}
                  >
                    <View style={{ flex: 2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}>
                      <View style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: '#E5F1FD', alignItems: 'center', justifyContent: 'center' }}>
                        <Building2 size={16} color="#0073EA" />
                      </View>
                      <Text numberOfLines={1} style={{ flex: 1, fontFamily: 'Outfit_700Bold', fontSize: 13.5, color: '#181B34' }}>{org.name}</Text>
                    </View>
                    <View style={{ width: width >= 768 ? 100 : undefined, paddingHorizontal: width >= 768 ? 6 : 0 }}>
                      <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, backgroundColor: '#ECEDF5' }}>
                        <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 10.5, color: '#323338', textTransform: 'uppercase' }}>{org.org_type || 'UNIT'}</Text>
                      </View>
                    </View>
                    <View style={{ flex: 1.5, paddingHorizontal: width >= 768 ? 6 : 0, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, color: '#676879' }}>{org.admin_email || '—'}</Text>
                    </View>
                    <View style={{ width: width >= 768 ? 118 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, alignItems: width >= 768 ? 'center' : 'flex-start' }}>
                      <WorkOsStatusCell label={showArchived ? 'Archived' : 'Active'} color={showArchived ? 'amber' : 'green'} minWidth={96} style={{ height: 30 }} />
                    </View>
                    <View style={{ width: width >= 768 ? 220 : undefined, paddingHorizontal: width >= 768 ? 6 : 0, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 }}>
                      {!showArchived && (
                        <TouchableOpacity
                          onPress={() => router.push(`/unit-profile/${org.id}`)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${org.name}`}
                          style={{ height: 30, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#0073EA', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <ExternalLink size={12} color="#FFFFFF" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#FFFFFF' }}>Open</Text>
                        </TouchableOpacity>
                      )}
                      {!showArchived && FEATURE_FLAGS.ENABLE_ONBOARDING && (
                        <TouchableOpacity
                          onPress={() => handleResetPassword(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Reset Password for ${org.name}`}
                          disabled={isResettingCredential}
                          style={{ height: 30, paddingHorizontal: 9, borderRadius: 6, backgroundColor: '#FCE8EB', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <RefreshCw size={12} color="#E2445C" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#C9324A' }}>Reset</Text>
                        </TouchableOpacity>
                      )}
                      {!showArchived && (
                        <TouchableOpacity
                          onPress={() => handleArchiveOrg(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Archive ${org.name}`}
                          disabled={isArchiving}
                          style={{ height: 30, paddingHorizontal: 9, borderRadius: 6, backgroundColor: '#FFF4E5', flexDirection: 'row', alignItems: 'center', gap: 4 }}
                        >
                          <Archive size={12} color="#E8951F" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#B45309' }}>Archive</Text>
                        </TouchableOpacity>
                      )}
                      {showArchived && (
                        <TouchableOpacity onPress={() => handleRestoreOrg(org)} accessibilityRole="button" accessibilityLabel={`Reactivate ${org.name}`} disabled={isRestoring || isDeletingArchived} style={{ height: 30, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#E3F9EE', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <RotateCcw size={12} color="#00A862" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#00A862' }}>Restore</Text>
                        </TouchableOpacity>
                      )}
                      {showArchived && (
                        <TouchableOpacity onPress={() => handleDeleteArchivedOrg(org)} accessibilityRole="button" accessibilityLabel={`Permanently delete ${org.name}`} disabled={isRestoring || isDeletingArchived} style={{ height: 30, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#FCE8EB', flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Trash2 size={12} color="#E2445C" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#C9324A' }}>Delete</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
              </WorkOsGroup>
            ) : (
              <View onLayout={event => setCardsWidth(event.nativeEvent.layout.width)} style={{ width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: PORTAL_CARD_GAP, paddingBottom: 8 }}>
                {listedOrgs.map((org: any, index: number) => {
                  const accent = getPortalCardAccent(index);
                  const actionStyle = (backgroundColor: string, borderColor: string) => ({
                    flex: 1,
                    minWidth: 70,
                    height: 38,
                    paddingHorizontal: 7,
                    backgroundColor,
                    alignItems: 'center' as const,
                    justifyContent: 'center' as const,
                    flexDirection: 'row' as const,
                    gap: 5,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor,
                  });

                  return (
                    <SsfCard key={org.id} style={{
                      width: cardWidth,
                      padding: 14,
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E6E9EF',
                      borderLeftWidth: 4,
                      borderLeftColor: accent.icon,
                    }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                        <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: '#E5F1FD', alignItems: 'center', justifyContent: 'center' }}>
                          <Building2 size={17} color="#0073EA" />
                        </View>
                        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                          <Text numberOfLines={2} style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, lineHeight: 19, color: '#181B34' }}>{org.name}</Text>
                          <View style={{ alignSelf: 'flex-start', backgroundColor: '#ECEDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 }}>
                            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 9.5, color: '#323338', textTransform: 'uppercase' }}>{org.org_type || 'UNIT'}</Text>
                          </View>
                        </View>
                      </View>

                      <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E6E9EF', flexDirection: 'row', alignItems: 'center', minWidth: 0 }}>
                        <User size={14} color="#0073EA" />
                        <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, marginLeft: 7, fontFamily: 'Outfit_400Regular', fontSize: 11.5, color: '#676879' }}>{org.admin_email || '—'}</Text>
                      </View>

                      <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                        {!showArchived && FEATURE_FLAGS.ENABLE_ONBOARDING && (
                          <TouchableOpacity
                            onPress={() => handleResetPassword(org)}
                            accessibilityRole="button"
                            accessibilityLabel={`Reset Password for ${org.name}`}
                            disabled={isResettingCredential}
                            style={actionStyle('#FCE8EB', '#F7C2CA')}
                          >
                            <RefreshCw size={14} color="#E2445C" />
                            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#C9324A' }}>Reset</Text>
                          </TouchableOpacity>
                        )}
                        {!showArchived && <TouchableOpacity
                          onPress={() => router.push(`/unit-profile/${org.id}`)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${org.name}`}
                          style={actionStyle('#0073EA', '#0073EA')}
                        >
                          <ExternalLink size={14} color="#FFFFFF" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#FFFFFF' }}>Open</Text>
                        </TouchableOpacity>}
                        {!showArchived && <TouchableOpacity
                          onPress={() => handleArchiveOrg(org)}
                          accessibilityRole="button"
                          accessibilityLabel={`Archive ${org.name}`}
                          disabled={isArchiving}
                          style={actionStyle('#FFF4E5', '#FCD9A4')}
                        >
                          <Archive size={14} color="#E8951F" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#B45309' }}>Archive</Text>
                        </TouchableOpacity>}
                        {showArchived && <TouchableOpacity onPress={() => handleRestoreOrg(org)} accessibilityRole="button" accessibilityLabel={`Reactivate ${org.name}`} disabled={isRestoring || isDeletingArchived} style={actionStyle('#E3F9EE', '#A3EAC4')}>
                          <RotateCcw size={14} color="#00A862" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#00A862' }}>Restore</Text>
                        </TouchableOpacity>}
                        {showArchived && <TouchableOpacity onPress={() => handleDeleteArchivedOrg(org)} accessibilityRole="button" accessibilityLabel={`Permanently delete ${org.name}`} disabled={isRestoring || isDeletingArchived} style={actionStyle('#FCE8EB', '#F7C2CA')}>
                          <Trash2 size={14} color="#E2445C" />
                          <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#C9324A' }}>Delete</Text>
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

      <Modal visible={modalVisible} transparent animationType={isPhone ? 'slide' : 'fade'} onRequestClose={() => !isCreating && setModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: coreAlpha(coreColor('#000000', 'overlay'), 0.6), justifyContent: isPhone ? 'flex-end' : 'center', alignItems: 'center', padding: isPhone ? 0 : 24 }}>
          <View style={{ width: isPhone ? width : Math.min(width - 48, 640), maxHeight: height - (isPhone ? 24 : 48), backgroundColor: ui.colors.surface, borderTopLeftRadius: isPhone ? 24 : 16, borderTopRightRadius: isPhone ? 24 : 16, borderBottomLeftRadius: isPhone ? 0 : 16, borderBottomRightRadius: isPhone ? 0 : 16, padding: isPhone ? 20 : 24, paddingBottom: isPhone && Platform.OS === 'ios' ? 40 : isPhone ? 24 : 24 }}>
            <Text style={{ fontFamily: "Outfit_700Bold", fontSize: 20, color: ui.colors.text, marginBottom: 20 }}>Create Team</Text>
            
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
          </View>
        </View>
      </Modal>
    </View>
  );
}
