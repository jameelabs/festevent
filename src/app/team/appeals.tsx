import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, Gavel, Send } from 'lucide-react-native';
import { TeamLeaderAppShell } from '@/components/layout/TeamLeaderAppShell';
import { TeamText as Text } from '@/components/team/TeamText';
import { useTeamUi } from '@/core/contexts/TeamLeaderThemeContext';
import { useTeamLeaderContext } from '@/core/contexts/TeamLeaderContext';
import { appealsService, type AppealStatus } from '@/services/appealsService';

const STATUS_STYLE: Record<AppealStatus, { label: string; bg: string; fg: string }> = {
  pending: { label: 'Pending Review', bg: '#FEF3C7', fg: '#92400E' },
  under_review: { label: 'Under Review', bg: '#E0F2FE', fg: '#075985' },
  approved: { label: 'Approved', bg: '#DCFCE7', fg: '#166534' },
  rejected: { label: 'Rejected', bg: '#FEE2E2', fg: '#991B1B' },
};

export default function TeamAppealsScreen() {
  const ui = useTeamUi();
  const queryClient = useQueryClient();
  const { context } = useTeamLeaderContext();

  const [itemName, setItemName] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [chestNumber, setChestNumber] = useState('');
  const [feeReceiptRef, setFeeReceiptRef] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const appealsQuery = useQuery({
    queryKey: ['team-appeals', context?.parent_tenant_id, context?.festival_id, context?.organisation_id],
    enabled: !!context?.festival_id,
    queryFn: () =>
      appealsService.list({
        tenantId: context?.parent_tenant_id,
        festivalId: context?.festival_id,
        organisationId: context?.organisation_id,
      }),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      appealsService.submit({
        tenantId: context?.parent_tenant_id,
        festivalId: context!.festival_id!,
        organisationId: context?.organisation_id,
        organisationName: context?.team_name,
        itemName: itemName.trim(),
        participantName: participantName.trim() || undefined,
        chestNumber: chestNumber.trim() || undefined,
        feeReceiptRef: feeReceiptRef.trim() || undefined,
        reason: reason.trim(),
      }),
    onSuccess: (created) => {
      setFeedback({
        tone: 'ok',
        text: `Appeal ${created.appeal_code} submitted to the Festival Jury Committee.`,
      });
      setItemName('');
      setParticipantName('');
      setChestNumber('');
      setFeeReceiptRef('');
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['team-appeals'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit appeal.',
      });
    },
  });

  const appeals = appealsQuery.data ?? [];

  return (
    <TeamLeaderAppShell>
      <ScrollView contentContainerStyle={{ gap: 18, paddingBottom: 48 }}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Gavel size={20} color={ui.colors.primary} />
            <Text style={{ fontSize: 20, fontWeight: '700', color: ui.colors.text }}>
              Appeals &amp; Result Review
            </Text>
          </View>
          <Text style={{ fontSize: 13, color: ui.colors.textMuted, marginTop: 4 }}>
            Submit formal appeals for {context?.team_name || 'your team'} and track live jury committee decisions.
          </Text>
        </View>

        {feedback && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              padding: 12,
              borderRadius: 12,
              backgroundColor: feedback.tone === 'ok' ? '#ECFDF5' : '#FEF2F2',
              borderWidth: 1,
              borderColor: feedback.tone === 'ok' ? '#A7F3D0' : '#FECACA',
            }}
          >
            {feedback.tone === 'ok' ? (
              <CheckCircle2 size={16} color="#047857" />
            ) : (
              <AlertCircle size={16} color="#DC2626" />
            )}
            <Text style={{ flex: 1, fontSize: 12.5, color: ui.colors.text }}>{feedback.text}</Text>
          </View>
        )}

        {/* Submit Appeal Card */}
        <View
          style={{
            backgroundColor: ui.colors.surface,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: ui.colors.border,
            padding: 18,
            gap: 10,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: '700', color: ui.colors.text }}>File a New Appeal</Text>

          <View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.textMuted, marginBottom: 4 }}>
              Programme / Item Name *
            </Text>
            <TextInput
              value={itemName}
              onChangeText={setItemName}
              placeholder="e.g. Arabic Recitation (HS)"
              placeholderTextColor={ui.colors.textMuted}
              style={{
                borderWidth: 1,
                borderColor: ui.colors.border,
                borderRadius: 12,
                padding: 11,
                color: ui.colors.text,
                backgroundColor: ui.colors.background,
              }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.textMuted, marginBottom: 4 }}>
                Participant Name
              </Text>
              <TextInput
                value={participantName}
                onChangeText={setParticipantName}
                placeholder="Optional"
                placeholderTextColor={ui.colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  borderRadius: 12,
                  padding: 11,
                  color: ui.colors.text,
                  backgroundColor: ui.colors.background,
                }}
              />
            </View>
            <View style={{ width: 130 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.textMuted, marginBottom: 4 }}>
                Chest Number
              </Text>
              <TextInput
                value={chestNumber}
                onChangeText={setChestNumber}
                placeholder="e.g. 112"
                placeholderTextColor={ui.colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  borderRadius: 12,
                  padding: 11,
                  color: ui.colors.text,
                  backgroundColor: ui.colors.background,
                }}
              />
            </View>
            <View style={{ flex: 1, minWidth: 150 }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.textMuted, marginBottom: 4 }}>
                Appeal Fee Receipt (Optional)
              </Text>
              <TextInput
                value={feeReceiptRef}
                onChangeText={setFeeReceiptRef}
                placeholder="Receipt / UPI Ref"
                placeholderTextColor={ui.colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  borderRadius: 12,
                  padding: 11,
                  color: ui.colors.text,
                  backgroundColor: ui.colors.background,
                }}
              />
            </View>
          </View>

          <View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: ui.colors.textMuted, marginBottom: 4 }}>
              Reason for Appeal *
            </Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              multiline
              numberOfLines={3}
              placeholder="Explain clearly why a review is requested…"
              placeholderTextColor={ui.colors.textMuted}
              style={{
                borderWidth: 1,
                borderColor: ui.colors.border,
                borderRadius: 12,
                padding: 11,
                minHeight: 80,
                color: ui.colors.text,
                backgroundColor: ui.colors.background,
                textAlignVertical: 'top',
              }}
            />
          </View>

          <TouchableOpacity
            disabled={submitMutation.isPending || !itemName.trim() || reason.trim().length < 6 || !context?.festival_id}
            onPress={() => submitMutation.mutate()}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: ui.colors.primary,
              borderRadius: 12,
              paddingVertical: 12,
              opacity: submitMutation.isPending || !itemName.trim() || reason.trim().length < 6 ? 0.55 : 1,
            }}
          >
            <Send size={15} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
              {submitMutation.isPending ? 'Submitting…' : 'Submit Formal Appeal'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Team's Submitted Appeals History */}
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: ui.colors.text }}>
            Your Team&apos;s Appeals ({appeals.length})
          </Text>
          {appealsQuery.isLoading ? (
            <ActivityIndicator />
          ) : appeals.length === 0 ? (
            <View
              style={{
                backgroundColor: ui.colors.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: ui.colors.border,
                padding: 24,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 13, color: ui.colors.textMuted }}>
                No appeals have been submitted by your team yet.
              </Text>
            </View>
          ) : (
            appeals.map((appeal) => {
              const badge = STATUS_STYLE[appeal.status] || STATUS_STYLE.pending;
              return (
                <View
                  key={appeal.id}
                  style={{
                    backgroundColor: ui.colors.surface,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: ui.colors.border,
                    padding: 15,
                    gap: 6,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: ui.colors.textMuted }}>
                      {appeal.appeal_code}
                    </Text>
                    <View style={{ backgroundColor: badge.bg, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: badge.fg }}>{badge.label}</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: ui.colors.text }}>{appeal.item_name}</Text>
                  <Text style={{ fontSize: 12.5, color: ui.colors.textMuted }}>{appeal.reason}</Text>
                  {appeal.resolution_note ? (
                    <View
                      style={{
                        marginTop: 4,
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: ui.colors.background,
                        borderWidth: 1,
                        borderColor: ui.colors.border,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: ui.colors.text }}>
                        Committee Decision:
                      </Text>
                      <Text style={{ fontSize: 12, color: ui.colors.textMuted, marginTop: 2 }}>
                        {appeal.resolution_note}
                      </Text>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
                    <Clock size={12} color={ui.colors.textMuted} />
                    <Text style={{ fontSize: 11, color: ui.colors.textMuted }}>
                      Filed {new Date(appeal.created_at).toLocaleString()}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </TeamLeaderAppShell>
  );
}
