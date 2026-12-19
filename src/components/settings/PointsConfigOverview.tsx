import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Check, Pencil, Sparkles, Trash2 } from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfButton } from '../ui/SsfButton';
import { SsfCard } from '../ui/SsfCard';
import { FlexiblePointsConfig } from '../../core/utils/flexiblePointsEngine';
import {
  COMMON_POINTS_TEMPLATES,
  formatSavedPointsSummary,
  PointsConfigTemplate,
} from '../../core/utils/pointsConfigTemplates';

interface SavedPointsShowcaseCardProps {
  savedConfig: FlexiblePointsConfig;
  lastUpdatedAt?: string | null;
  lastChangeReason?: string | null;
  isEditing: boolean;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void> | void;
}

export function SavedPointsShowcaseCard({
  savedConfig,
  lastUpdatedAt,
  lastChangeReason,
  isEditing,
  isDeleting,
  onEdit,
  onDelete,
}: SavedPointsShowcaseCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const summary = formatSavedPointsSummary(savedConfig);

  const handleConfirmDelete = async () => {
    await onDelete();
    setConfirmingDelete(false);
  };

  return (
    <SsfCard className="mb-4 border border-core-primary-blue-200 bg-ui-surface">
      <View className="flex-row flex-wrap items-start justify-between gap-3 mb-4">
        <View className="flex-1 min-w-[200px]">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="font-poppins-bold text-lg text-ui-text">
              Saved Points Configuration
            </Text>
            <View className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5">
              <Text className="font-poppins-bold text-[11px] text-emerald-800">
                Active · Version {savedConfig.version}
              </Text>
            </View>
          </View>
          <Text className="font-poppins text-xs text-ui-text-muted mt-1">
            {lastChangeReason
              ? lastChangeReason
              : lastUpdatedAt
                ? `Last saved ${new Date(lastUpdatedAt).toLocaleString()}`
                : 'Currently applied to festival scoring and leaderboards.'}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-2">
          <SsfButton
            size="sm"
            variant={isEditing ? 'outline' : 'primary'}
            label={isEditing ? 'Hide Editor' : 'Edit'}
            icon={<Pencil size={14} color={isEditing ? ui.colors.primaryText : '#FFFFFF'} />}
            onPress={onEdit}
          />
          <SsfButton
            size="sm"
            variant="outline"
            label="Delete"
            icon={<Trash2 size={14} color="#C83E14" />}
            disabled={isDeleting}
            onPress={() => setConfirmingDelete(true)}
          />
        </View>
      </View>

      {confirmingDelete && (
        <View className="mb-4 rounded-xl border border-red-200 bg-error-container p-3.5">
          <Text className="font-poppins-bold text-xs text-on-error-container">
            Delete saved points configuration?
          </Text>
          <Text className="font-poppins text-xs text-ui-text mt-1 mb-3">
            This removes the saved scoring configuration for this festival. You can add a new one or apply a template anytime.
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <SsfButton
              size="sm"
              variant="primary"
              tone="danger"
              className="bg-destructive"
              label="Confirm Delete"
              isLoading={isDeleting}
              onPress={handleConfirmDelete}
            />
            <SsfButton
              size="sm"
              variant="outline"
              label="Cancel"
              disabled={isDeleting}
              onPress={() => setConfirmingDelete(false)}
            />
          </View>
        </View>
      )}

      <View className="flex-row flex-wrap gap-3">
        <View className="flex-1 min-w-[240px] rounded-xl border border-ui-border bg-ssf-bg p-3">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="font-poppins-bold text-xs text-ui-text">
              മാർക്ക് · Rank Marks
            </Text>
            <Text className="font-poppins text-[11px] text-ui-text-muted">
              {summary.rankCompactLine}
            </Text>
          </View>
          <View className="flex-row gap-2">
            {summary.rankEntries.map(entry => (
              <View
                key={entry.label}
                className="flex-1 rounded-lg border border-ui-border bg-ui-surface px-2.5 py-2 items-center"
              >
                <Text className="font-poppins text-[11px] text-ui-text-muted">{entry.label}</Text>
                <Text className="font-poppins-black text-lg text-ui-text mt-0.5">
                  {entry.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View className="flex-1 min-w-[260px] rounded-xl border border-ui-border bg-ssf-bg p-3">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="font-poppins-bold text-xs text-ui-text">
              ഗ്രേഡ് · Grade Points
            </Text>
            <Text className="font-poppins text-[11px] text-ui-text-muted">
              {summary.gradeCompactLine}
            </Text>
          </View>
          <View className="flex-row gap-2">
            {summary.gradeEntries.map(entry => (
              <View
                key={entry.label}
                className="flex-1 rounded-lg border border-ui-border bg-ui-surface px-2 py-2 items-center"
              >
                <Text className="font-poppins-bold text-[11px] text-ui-text-muted">
                  {entry.label}
                </Text>
                <Text className="font-poppins-black text-lg text-ui-text mt-0.5">
                  {entry.value}
                </Text>
                <Text className="font-poppins text-[10px] text-ui-text-muted mt-0.5">
                  {entry.cutoff}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {summary.extras.length > 0 && (
        <View className="flex-row flex-wrap gap-2 mt-3 pt-3 border-t border-ui-border">
          {summary.extras.map(item => (
            <View key={item} className="rounded-md border border-ui-border bg-ssf-bg px-2.5 py-1">
              <Text className="font-poppins text-[11px] text-ui-text">{item}</Text>
            </View>
          ))}
        </View>
      )}
    </SsfCard>
  );
}

interface CommonTemplatesCardProps {
  hasSavedConfig: boolean;
  applyingTemplateId: string | null;
  disabled?: boolean;
  onUseTemplate: (template: PointsConfigTemplate) => void;
  onApplyAndSaveTemplate: (template: PointsConfigTemplate) => void;
}

export function CommonTemplatesCard({
  hasSavedConfig,
  applyingTemplateId,
  disabled,
  onUseTemplate,
  onApplyAndSaveTemplate,
}: CommonTemplatesCardProps) {
  return (
    <SsfCard className="mb-4">
      <View className="flex-row items-center gap-2 mb-1">
        <Sparkles size={16} color={ui.colors.primaryText} />
        <Text className="font-poppins-bold text-lg text-ui-text">
          Common Points Templates
        </Text>
      </View>
      <Text className="font-poppins text-xs text-ui-text-muted mb-3">
        {hasSavedConfig
          ? 'Switch to a standard template or load one into the editor to customize before saving.'
          : 'Pick a ready-made template to start quickly, or enter your own points below.'}
      </Text>

      <View className="flex-row flex-wrap gap-3">
        {COMMON_POINTS_TEMPLATES.map(template => {
          const isApplying = applyingTemplateId === template.id;
          return (
            <View
              key={template.id}
              className="flex-1 min-w-[260px] rounded-xl border border-ui-border bg-ssf-bg p-3.5 justify-between"
            >
              <View>
                <View className="flex-row items-center justify-between gap-2 mb-1">
                  <Text className="font-poppins-bold text-sm text-ui-text flex-1">
                    {template.name}
                  </Text>
                  <View className="rounded-md bg-ui-surface border border-ui-border px-2 py-0.5">
                    <Text className="font-poppins-bold text-[10px] text-ui-text-muted">
                      {template.badge}
                    </Text>
                  </View>
                </View>
                <Text className="font-poppins text-[11px] text-ui-text-muted mb-2.5">
                  {template.description}
                </Text>

                <View className="rounded-lg border border-ui-border bg-ui-surface p-2.5 mb-3 gap-1.5">
                  <View className="flex-row flex-wrap items-center justify-between gap-1">
                    <Text className="font-poppins-bold text-[11px] text-ui-text">മാർക്ക്</Text>
                    <Text className="font-poppins-bold text-xs text-ui-text">
                      1st - {template.rankPoints[0]}  ·  2nd - {template.rankPoints[1]}  ·  3rd - {template.rankPoints[2]}
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap items-center justify-between gap-1">
                    <Text className="font-poppins-bold text-[11px] text-ui-text">ഗ്രേഡ്</Text>
                    <Text className="font-poppins-bold text-xs text-ui-text">
                      A+ - {template.gradePoints[0]}  ·  A - {template.gradePoints[1]}  ·  B - {template.gradePoints[2]}  ·  C - {template.gradePoints[3]}
                    </Text>
                  </View>
                  <Text className="font-poppins text-[10px] text-ui-text-muted">
                    Cutoffs: A+ ≥ {template.thresholds.aPlus}% · A ≥ {template.thresholds.a}% · B ≥ {template.thresholds.b}% · C ≥ {template.thresholds.c}%
                  </Text>
                </View>
              </View>

              <View className="flex-row flex-wrap gap-2">
                <SsfButton
                  size="sm"
                  variant="primary"
                  label="Apply & Save"
                  icon={<Check size={14} color="#FFFFFF" />}
                  isLoading={isApplying}
                  disabled={disabled || (!!applyingTemplateId && !isApplying)}
                  onPress={() => onApplyAndSaveTemplate(template)}
                />
                <SsfButton
                  size="sm"
                  variant="outline"
                  label="Use template"
                  disabled={disabled || !!applyingTemplateId}
                  onPress={() => onUseTemplate(template)}
                />
              </View>
            </View>
          );
        })}
      </View>
    </SsfCard>
  );
}
