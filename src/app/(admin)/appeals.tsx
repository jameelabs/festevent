import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  BadgePlus,
  CheckCircle2,
  Clock,
  Gavel,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfCard } from '@/components/ui/SsfCard';
import { SsfButton } from '@/components/ui/SsfButton';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { appealsService, type AppealStatus, type FestivalAppeal } from '@/services/appealsService';

const STATUS_META: Record<AppealStatus, { label: string; bg: string; fg: string }> = {
  pending: { label: 'Pending', bg: '#FEF3C7', fg: '#92400E' },
  under_review: { label: 'Under Review', bg: '#E0F2FE', fg: '#075985' },
  approved: { label: 'Approved', bg: '#DCFCE7', fg: '#166534' },
  rejected: { label: 'Rejected', bg: '#FEE2E2', fg: '#991B1B' },
};

export default function AdminAppealsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 960;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading: festLoading } = useActiveFestival();

  const [statusFilter, setStatusFilter] = useState<'all' | AppealStatus>('all');
  const [search, setSearch] = useState('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [newItemName, setNewItemName] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [newParticipant, setNewParticipant] = useState('');
  const [newChest, setNewChest] = useState('');
  const [newReceipt, setNewReceipt] = useState('');
  const [newReason, setNewReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FestivalAppeal | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const appealsQuery = useQuery({
    queryKey: ['admin-appeals', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: () => appealsService.list({ tenantId, festivalId: festival!.id }),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-appeals', tenantId, festival?.id] });

  const createMutation = useMutation({
    mutationFn: () =>
      appealsService.submit({
        tenantId,
        festivalId: festival!.id,
        organisationName: newOrgName.trim() || undefined,
        itemName: newItemName.trim(),
        participantName: newParticipant.trim() || undefined,
        chestNumber: newChest.trim() || undefined,
        feeReceiptRef: newReceipt.trim() || undefined,
        reason: newReason.trim(),
      }),
    onSuccess: (created) => {
      setFeedback({ tone: 'ok', text: `Appeal ${created.appeal_code} logged successfully.` });
      setNewItemName('');
      setNewOrgName('');
      setNewParticipant('');
      setNewChest('');
      setNewReceipt('');
      setNewReason('');
      setShowCreate(false);
      void invalidate();
    },
    onError: (err) => {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to log appeal.' });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({ appeal, status }: { appeal: FestivalAppeal; status: AppealStatus }) =>
      appealsService.resolve({
        appealId: appeal.id,
        status,
        resolutionNote:
          (notesById[appeal.id] ?? appeal.resolution_note ?? '').trim() ||
          (status === 'under_review' ? 'Under jury committee review.' : ''),
      }),
    onSuccess: (updated) => {
      setFeedback({
        tone: 'ok',
        text: `Appeal ${updated.appeal_code} updated to ${STATUS_META[updated.status].label}.`,
      });
      void invalidate();
    },
    onError: (err) => {
      setFeedback({ tone: 'err', text: err instanceof Error ? err.message : 'Unable to update appeal.' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (appealId: string) => appealsService.delete(appealId),
    onSuccess: () => {
      const code = pendingDelete?.appeal_code || 'Appeal';
      setPendingDelete(null);
      setDeleteError(null);
      setFeedback({ tone: 'ok', text: `${code} deleted permanently.` });
      void invalidate();
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete appeal.');
    },
  });

  const appeals = useMemo(() => appealsQuery.data ?? [], [appealsQuery.data]);
  const counts = useMemo(
    () => ({
      pending: appeals.filter((a) => a.status === 'pending').length,
      under_review: appeals.filter((a) => a.status === 'under_review').length,
      approved: appeals.filter((a) => a.status === 'approved').length,
      rejected: appeals.filter((a) => a.status === 'rejected').length,
    }),
    [appeals],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appeals.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return [a.appeal_code, a.item_name, a.organisation_name, a.participant_name, a.chest_number, a.reason]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [appeals, statusFilter, search]);

  if (festLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : 16,
        paddingBottom: 96,
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <View style={{ flex: 1, minWidth: 240 }}>
          <View className="flex-row items-center gap-2">
            <Gavel size={22} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-2xl text-ssf-text">Appeals Management</Text>
          </View>
          <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
            Review formal appeals submitted by Team Leaders, record jury committee decisions, and link approved appeals to Grace Marks.
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <TouchableOpacity
            onPress={() => router.push('/(admin)/grace-marks' as any)}
            className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2.5"
          >
            <BadgePlus size={15} color={ui.colors.primary} />
            <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">Grace Marks</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setShowCreate((v) => !v)}
            className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
          >
            <Plus size={15} color="#FFFFFF" />
            <Text className="ml-1.5 font-poppins-bold text-xs text-white">Log Appeal</Text>
          </TouchableOpacity>
        </View>
      </View>

      {feedback && (
        <View
          className={`mb-4 flex-row items-center gap-2 rounded-xl border p-3.5 ${
            feedback.tone === 'ok'
              ? 'border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50'
              : 'border-core-danger-red-200 bg-core-danger-red-50'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 size={16} color="#047857" />
          ) : (
            <AlertCircle size={16} color={ui.colors.destructive} />
          )}
          <Text className="flex-1 font-poppins text-xs text-ssf-text">{feedback.text}</Text>
        </View>
      )}

      {/* KPI Strip */}
      <View className={`mb-5 ${isWide ? 'flex-row gap-3' : 'flex-row flex-wrap gap-2.5'}`}>
        {(
          [
            { key: 'pending', label: 'Pending', count: counts.pending, color: '#D97706' },
            { key: 'under_review', label: 'Under Review', count: counts.under_review, color: '#0B70B8' },
            { key: 'approved', label: 'Approved', count: counts.approved, color: '#047857' },
            { key: 'rejected', label: 'Rejected', count: counts.rejected, color: '#DC2626' },
          ] as const
        ).map((stat) => (
          <SsfCard key={stat.key} className="min-w-[140px] flex-1 p-4">
            <Text className="font-poppins text-xs text-ssf-text-muted">{stat.label}</Text>
            <Text style={{ color: stat.color }} className="mt-1 font-poppins-bold text-2xl">
              {stat.count}
            </Text>
          </SsfCard>
        ))}
      </View>

      {/* Admin Log Appeal Form */}
      {showCreate && (
        <SsfCard className="mb-5 p-5">
          <Text className="mb-3 font-poppins-bold text-base text-ssf-text">Log Walk-in / Desk Appeal</Text>
          <View className={isWide ? 'flex-row gap-3' : 'gap-2.5'}>
            <View className="flex-1">
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Programme / Item *</Text>
              <TextInput
                value={newItemName}
                onChangeText={setNewItemName}
                placeholder="e.g. Mappilappattu (HS)"
                placeholderTextColor={ui.colors.textMuted}
                className="mb-2 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />
            </View>
            <View className="flex-1">
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Team / Unit</Text>
              <TextInput
                value={newOrgName}
                onChangeText={setNewOrgName}
                placeholder="e.g. North Zone Unit"
                placeholderTextColor={ui.colors.textMuted}
                className="mb-2 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />
            </View>
          </View>
          <View className={isWide ? 'flex-row gap-3' : 'gap-2.5'}>
            <View className="flex-1">
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Participant Name</Text>
              <TextInput
                value={newParticipant}
                onChangeText={setNewParticipant}
                placeholder="Optional"
                placeholderTextColor={ui.colors.textMuted}
                className="mb-2 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />
            </View>
            <View className={isWide ? 'w-36' : 'w-full'}>
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Chest No.</Text>
              <TextInput
                value={newChest}
                onChangeText={setNewChest}
                placeholder="e.g. 204"
                placeholderTextColor={ui.colors.textMuted}
                className="mb-2 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />
            </View>
            <View className="flex-1">
              <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Appeal Fee Receipt Ref</Text>
              <TextInput
                value={newReceipt}
                onChangeText={setNewReceipt}
                placeholder="e.g. RCPT-108"
                placeholderTextColor={ui.colors.textMuted}
                className="mb-2 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
              />
            </View>
          </View>
          <Text className="mb-1 font-poppins-bold text-xs text-ssf-text">Appeal Reason / Details *</Text>
          <TextInput
            value={newReason}
            onChangeText={setNewReason}
            multiline
            numberOfLines={3}
            placeholder="Describe the grievance or scoring review request…"
            placeholderTextColor={ui.colors.textMuted}
            className="mb-3 rounded-xl border border-ssf-border bg-ssf-bg p-3 font-poppins text-xs text-ssf-text"
          />
          <View className="flex-row gap-2">
            <SsfButton
              label={createMutation.isPending ? 'Saving…' : 'Submit Appeal'}
              onPress={() => createMutation.mutate()}
              disabled={createMutation.isPending || !newItemName.trim() || newReason.trim().length < 6}
            />
            <SsfButton label="Cancel" variant="outline" onPress={() => setShowCreate(false)} />
          </View>
        </SsfCard>
      )}

      {/* Filters */}
      <View className="mb-4 flex-row flex-wrap items-center justify-between gap-3">
        <View className="flex-row flex-wrap gap-1.5">
          {(['all', 'pending', 'under_review', 'approved', 'rejected'] as const).map((tab) => (
            <Pressable
              key={tab}
              onPress={() => setStatusFilter(tab)}
              className={`rounded-xl border px-3 py-1.5 ${
                statusFilter === tab
                  ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                  : 'border-ssf-border bg-core-surface-white'
              }`}
            >
              <Text className="font-poppins-bold text-xs capitalize text-ssf-text">
                {tab === 'all' ? `All (${appeals.length})` : STATUS_META[tab].label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View className="min-w-[200px] flex-1 max-w-[360px] flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2">
          <Search size={14} color={ui.colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search code, team, item…"
            placeholderTextColor={ui.colors.textMuted}
            className="ml-2 flex-1 font-poppins text-xs text-ssf-text"
          />
        </View>
      </View>

      {/* Appeals List */}
      {appealsQuery.isLoading ? (
        <ActivityIndicator />
      ) : filtered.length === 0 ? (
        <SsfCard className="items-center p-10">
          <Gavel size={28} color={ui.colors.textMuted} />
          <Text className="mt-2 font-poppins-bold text-sm text-ssf-text">No appeals found</Text>
          <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
            Team Leaders can file formal appeals from the Team Portal, or you can log a walk-in appeal above.
          </Text>
        </SsfCard>
      ) : (
        <View className="gap-3.5">
          {filtered.map((appeal) => {
            const meta = STATUS_META[appeal.status] || STATUS_META.pending;
            const noteValue = notesById[appeal.id] ?? appeal.resolution_note ?? '';
            return (
              <SsfCard key={appeal.id} className="p-5">
                <View className="flex-row flex-wrap items-start justify-between gap-2">
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-2">
                      <Text className="font-poppins-bold text-xs text-ssf-text-muted">{appeal.appeal_code}</Text>
                      <View style={{ backgroundColor: meta.bg }} className="rounded-md px-2.5 py-0.5">
                        <Text style={{ color: meta.fg }} className="font-poppins-bold text-[10px]">
                          {meta.label}
                        </Text>
                      </View>
                      {appeal.fee_receipt_ref ? (
                        <Text className="font-poppins text-[11px] text-ssf-text-muted">
                          Receipt: {appeal.fee_receipt_ref}
                        </Text>
                      ) : null}
                    </View>
                    <Text className="mt-1 font-poppins-bold text-base text-ssf-text">{appeal.item_name}</Text>
                    <Text className="font-poppins text-xs text-ssf-text-muted">
                      Team: {appeal.organisation_name || 'Not specified'}
                      {appeal.participant_name ? ` · ${appeal.participant_name}` : ''}
                      {appeal.chest_number ? ` (Chest #${appeal.chest_number})` : ''}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <Clock size={12} color={ui.colors.textMuted} />
                    <Text className="font-poppins text-[11px] text-ssf-text-muted">
                      {new Date(appeal.created_at).toLocaleString()}
                    </Text>
                  </View>
                </View>

                <View className="mt-3 rounded-xl border border-ssf-border bg-ssf-bg p-3">
                  <Text className="font-poppins text-xs leading-5 text-ssf-text">{appeal.reason}</Text>
                </View>

                <View className="mt-3">
                  <Text className="mb-1 font-poppins-bold text-[11px] text-ssf-text-muted">
                    Committee Resolution Note (required for Approve / Reject)
                  </Text>
                  <TextInput
                    value={noteValue}
                    onChangeText={(value) => setNotesById((prev) => ({ ...prev, [appeal.id]: value }))}
                    placeholder="Record jury decision or explanation…"
                    placeholderTextColor={ui.colors.textMuted}
                    className="rounded-xl border border-ssf-border bg-core-surface-white p-2.5 font-poppins text-xs text-ssf-text"
                  />
                </View>

                <View className="mt-3 flex-row flex-wrap items-center gap-2">
                  <TouchableOpacity
                    disabled={resolveMutation.isPending}
                    onPress={() => resolveMutation.mutate({ appeal, status: 'under_review' })}
                    className="rounded-xl border border-ssf-border bg-core-surface-white px-3 py-2"
                  >
                    <Text className="font-poppins-bold text-xs text-ssf-text">Mark Under Review</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={resolveMutation.isPending}
                    onPress={() => resolveMutation.mutate({ appeal, status: 'approved' })}
                    className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2"
                  >
                    <CheckCircle2 size={14} color="#FFFFFF" />
                    <Text className="ml-1.5 font-poppins-bold text-xs text-white">Approve Appeal</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={resolveMutation.isPending}
                    onPress={() => resolveMutation.mutate({ appeal, status: 'rejected' })}
                    className="flex-row items-center rounded-xl border border-core-danger-red-200 bg-core-danger-red-50 px-3.5 py-2"
                  >
                    <XCircle size={14} color={ui.colors.destructive} />
                    <Text className="ml-1.5 font-poppins-bold text-xs text-core-danger-red-700">Reject</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={deleteMutation.isPending}
                    onPress={() => {
                      setDeleteError(null);
                      setPendingDelete(appeal);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete appeal ${appeal.appeal_code}`}
                    className="flex-row items-center rounded-xl border border-core-danger-red-200 bg-core-surface-white px-3 py-2"
                  >
                    <Trash2 size={14} color={ui.colors.destructive} />
                    <Text className="ml-1.5 font-poppins-bold text-xs text-core-danger-red-700">Delete</Text>
                  </TouchableOpacity>
                </View>
              </SsfCard>
            );
          })}
        </View>
      )}

      <ConfirmActionModal
        visible={!!pendingDelete}
        title="Delete Appeal"
        message={
          pendingDelete
            ? `Permanently delete appeal ${pendingDelete.appeal_code} for "${pendingDelete.item_name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Appeal"
        tone="danger"
        loading={deleteMutation.isPending}
        errorMessage={deleteError}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
      />
    </ScrollView>
  );
}
