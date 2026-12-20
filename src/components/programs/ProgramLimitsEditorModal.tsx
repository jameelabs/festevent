import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { AlertTriangle, SlidersHorizontal, X } from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { SsfButton } from '@/components/ui/SsfButton';
import { useFestival } from '@/core/hooks/useFestival';
import { hasZeroTeamLimit, validateItemLimitsInput } from '@/core/utils/itemLimitUtils';
import { coreColor } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';

interface ProgramLimitsEditorModalProps {
  visible: boolean;
  festivalId: string;
  item: {
    id: string;
    item_code?: string;
    item_name_en?: string;
    item_name_ml?: string;
    category_codes?: string[] | string | null;
    participation_type?: string | null;
    item_type?: string | null;
    max_participants_per_team?: number | null;
    group_min_members?: number | null;
    group_max_members?: number | null;
    updated_at?: string | null;
  } | null;
  onClose: () => void;
  onSaved: (updated: {
    itemId: string;
    maxParticipantsPerTeam: number | null;
    groupMinMembers: number | null;
    groupMaxMembers: number | null;
  }) => void;
}

export function ProgramLimitsEditorModal({
  visible,
  festivalId,
  item,
  onClose,
  onSaved,
}: ProgramLimitsEditorModalProps) {
  const { width } = useWindowDimensions();
  const { useUpdateCompetitionItem } = useFestival();
  const updateCompetitionItem = useUpdateCompetitionItem(festivalId);

  const [limitMode, setLimitMode] = useState<'limited' | 'unlimited'>('limited');
  const [maxPerTeam, setMaxPerTeam] = useState('2');
  const [groupMin, setGroupMin] = useState('1');
  const [groupMax, setGroupMax] = useState('1');
  const [error, setError] = useState('');

  const participationType: 'individual' | 'group' =
    String(item?.participation_type ?? '').toLowerCase() === 'group' ? 'group' : 'individual';
  const isBlockedZero = hasZeroTeamLimit(item);

  useEffect(() => {
    if (!visible || !item) return;
    setError('');
    const currentMax = item.max_participants_per_team;
    if (currentMax === null || currentMax === undefined) {
      setLimitMode('unlimited');
      setMaxPerTeam('');
    } else if (Number(currentMax) <= 0) {
      // Suggest 2 immediately when fixing a blocked 0-limit program
      setLimitMode('limited');
      setMaxPerTeam('2');
    } else {
      setLimitMode('limited');
      setMaxPerTeam(String(currentMax));
    }
    const minVal = Number(item.group_min_members ?? 1);
    const maxVal = Number(item.group_max_members ?? Math.max(1, minVal));
    setGroupMin(String(minVal > 0 ? minVal : 1));
    setGroupMax(String(maxVal >= minVal && maxVal > 0 ? maxVal : Math.max(1, minVal)));
  }, [visible, item]);

  const handleSave = async () => {
    if (!item) return;
    setError('');

    const validated = validateItemLimitsInput({
      participationType,
      participantLimitMode: limitMode,
      maxParticipantsPerTeamRaw: maxPerTeam,
      groupMinRaw: groupMin,
      groupMaxRaw: groupMax,
    });
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    const categories = Array.isArray(item.category_codes)
      ? item.category_codes
      : typeof item.category_codes === 'string' && item.category_codes.trim()
        ? item.category_codes.split(',').map((s) => s.trim()).filter(Boolean)
        : ['GEN'];

    const normalizedItemType =
      item.item_type === 'stage' || item.item_type === 'offstage' ? item.item_type : null;

    try {
      await updateCompetitionItem.mutateAsync({
        itemId: item.id,
        itemNameMl: String(item.item_name_ml || item.item_name_en || item.item_code || 'Program'),
        itemNameEn: String(item.item_name_en || item.item_name_ml || item.item_code || 'Program'),
        categoryCodes: categories,
        itemType: normalizedItemType,
        maxParticipantsPerTeam: validated.value.maxParticipantsPerTeam,
        groupMemberCount: validated.value.groupMaxMembers,
        groupMinMembers: validated.value.groupMinMembers,
        groupMaxMembers: validated.value.groupMaxMembers,
        expectedUpdatedAt: item.updated_at ?? null,
      });
      onSaved({
        itemId: item.id,
        maxParticipantsPerTeam: validated.value.maxParticipantsPerTeam,
        groupMinMembers: validated.value.groupMinMembers,
        groupMaxMembers: validated.value.groupMaxMembers,
      });
    } catch (err: any) {
      setError(err?.message || 'Could not save program limits.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => !updateCompetitionItem.isPending && onClose()}>
      <View className="flex-1 items-center justify-center bg-core-surface-strong-black/45 p-4">
        <View
          testID="program-limits-editor-modal"
          style={{ width: Math.min(width - 28, 480), backgroundColor: ui.colors.surface }}
          className="rounded-2xl border border-ui-border p-5 shadow-xl"
        >
          <View className="mb-3 flex-row items-start justify-between gap-2">
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <SlidersHorizontal size={17} color={coreColor('#0F766E', 'primaryText')} />
                <Text className="font-poppins-black text-base text-ui-text">Edit Program Limits</Text>
              </View>
              <Text className="mt-0.5 font-poppins text-xs text-ui-text-muted">
                {item?.item_name_en || item?.item_name_ml || item?.item_code}
                {item?.item_code ? ` (${item.item_code})` : ''}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => !updateCompetitionItem.isPending && onClose()}
              accessibilityRole="button"
              accessibilityLabel="Close program limits editor"
              className="h-8 w-8 items-center justify-center rounded-lg border border-ui-border bg-core-surface-white"
            >
              <X size={16} color={ui.colors.textMuted} />
            </TouchableOpacity>
          </View>

          {isBlockedZero && (
            <View className="mb-3 flex-row items-start gap-2 rounded-xl border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 p-3">
              <AlertTriangle size={15} color={coreColor('#C83E14', 'danger')} />
              <Text className="flex-1 font-poppins text-xs text-core-danger-red-700">
                Current Max per team is 0, which blocks adding any participant. Set a positive limit or choose No Limit to unblock.
              </Text>
            </View>
          )}

          {/* Max Participants per Team */}
          <View className="mb-4">
            <Text className="mb-1.5 font-poppins-bold text-xs text-ui-text">
              Max Participants per Team
            </Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={() => setLimitMode('limited')}
                className={`flex-1 items-center rounded-lg border py-2 ${
                  limitMode === 'limited'
                    ? 'border-button-border bg-button-primary'
                    : 'border-ui-border bg-core-surface-white'
                }`}
              >
                <Text className={`font-poppins-bold text-xs ${limitMode === 'limited' ? 'text-button-foreground' : 'text-ui-text'}`}>
                  Set Limit
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setLimitMode('unlimited')}
                className={`flex-1 items-center rounded-lg border py-2 ${
                  limitMode === 'unlimited'
                    ? 'border-button-border bg-button-primary'
                    : 'border-ui-border bg-core-surface-white'
                }`}
              >
                <Text className={`font-poppins-bold text-xs ${limitMode === 'unlimited' ? 'text-button-foreground' : 'text-ui-text'}`}>
                  No Limit (Unlimited)
                </Text>
              </TouchableOpacity>
            </View>
            {limitMode === 'limited' && (
              <TextInput
                value={maxPerTeam}
                onChangeText={setMaxPerTeam}
                keyboardType="numeric"
                placeholder="e.g. 2"
                accessibilityLabel="Max participants per team"
                className="mt-2 h-10 rounded-lg border border-ui-border bg-core-surface-white px-3 font-poppins-bold text-sm text-ui-text outline-none"
              />
            )}
          </View>

          {/* Group Min / Max Members */}
          {participationType === 'group' && (
            <View className="mb-4">
              <Text className="mb-1.5 font-poppins-bold text-xs text-ui-text">
                Group Members per Entry (Min &amp; Max)
              </Text>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <Text className="mb-1 font-poppins text-[11px] text-ui-text-muted">Min Members</Text>
                  <TextInput
                    value={groupMin}
                    onChangeText={setGroupMin}
                    keyboardType="numeric"
                    placeholder="e.g. 2"
                    accessibilityLabel="Minimum group members"
                    className="h-10 rounded-lg border border-ui-border bg-core-surface-white px-3 font-poppins-bold text-sm text-ui-text outline-none"
                  />
                </View>
                <View className="flex-1">
                  <Text className="mb-1 font-poppins text-[11px] text-ui-text-muted">Max Members</Text>
                  <TextInput
                    value={groupMax}
                    onChangeText={setGroupMax}
                    keyboardType="numeric"
                    placeholder="e.g. 6"
                    accessibilityLabel="Maximum group members"
                    className="h-10 rounded-lg border border-ui-border bg-core-surface-white px-3 font-poppins-bold text-sm text-ui-text outline-none"
                  />
                </View>
              </View>
            </View>
          )}

          {!!error && (
            <View className="mb-3 rounded-lg border border-core-danger-soft-red-200 bg-core-danger-soft-red-50 p-2.5">
              <Text className="font-poppins-bold text-xs text-core-danger-red-700">{error}</Text>
            </View>
          )}

          <View className="flex-row justify-end gap-2">
            <SsfButton label="Cancel" variant="outline" size="sm" onPress={onClose} disabled={updateCompetitionItem.isPending} />
            <SsfButton
              label={updateCompetitionItem.isPending ? 'Saving…' : 'Save Limits to D1'}
              size="sm"
              onPress={() => void handleSave()}
              disabled={updateCompetitionItem.isPending}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}
