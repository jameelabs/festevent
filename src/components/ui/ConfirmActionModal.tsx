import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { AlertTriangle, Trash2, X } from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import { ui } from '@/constants/designSystem';
import { getResponsiveModalLayout } from '@/core/utils/responsiveWidget';

export interface ConfirmActionModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  tone?: 'danger' | 'primary' | 'warning';
  busy?: boolean;
  loading?: boolean;
  error?: string | null;
  errorMessage?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmActionModal({
  visible,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive,
  tone,
  busy,
  loading,
  error,
  errorMessage,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const { width, height } = useWindowDimensions();
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;

  if (!visible) return null;

  const isDestructive = destructive ?? (tone ? tone === 'danger' : true);
  const isBusy = Boolean(busy ?? loading);
  const resolvedError = error ?? errorMessage ?? null;
  const layout = getResponsiveModalLayout(width, height, 'confirm');

  const accentBg = isDestructive ? '#DC2626' : tone === 'warning' ? '#D97706' : ui.colors.primary;
  const iconBg = isDestructive
    ? (isDark ? 'rgba(220, 38, 38, 0.2)' : '#FEE2E2')
    : tone === 'warning'
      ? (isDark ? 'rgba(217, 119, 6, 0.2)' : '#FEF3C7')
      : (isDark ? 'rgba(2, 132, 199, 0.2)' : '#E0F2FE');
  const iconColor = isDestructive
    ? (isDark ? '#FCA5A5' : '#DC2626')
    : tone === 'warning'
      ? (isDark ? '#FCD34D' : '#D97706')
      : (isDark ? '#7DD3FC' : '#0284C7');

  const surfaceBg = isDark ? '#1C1C1E' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.12)' : '#E2E8F0';
  const titleCol = isDark ? '#F8FAFC' : '#0F172A';
  const bodyCol = isDark ? '#CBD5E1' : '#475569';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isBusy) onCancel();
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.52)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: layout.outerPadding,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
          onPress={() => {
            if (!isBusy) onCancel();
          }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />

        <View
          style={{
            width: layout.width,
            maxHeight: layout.maxHeight,
            borderRadius: layout.borderRadius,
            backgroundColor: surfaceBg,
            borderWidth: 1,
            borderColor: borderCol,
            overflow: 'hidden',
            ...(Platform.OS === 'web'
              ? ({ boxShadow: '0 24px 60px rgba(15, 23, 42, 0.28)' } as any)
              : {}),
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: layout.bodyPaddingX }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: iconBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isDestructive ? (
                  <Trash2 size={20} color={iconColor} />
                ) : (
                  <AlertTriangle size={20} color={iconColor} />
                )}
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (!isBusy) onCancel();
                }}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: borderCol,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} color={bodyCol} />
              </TouchableOpacity>
            </View>

            <Text
              style={{
                marginTop: 14,
                fontFamily: 'Outfit_700Bold',
                fontSize: layout.isPhone ? 17 : 19,
                lineHeight: 24,
                color: titleCol,
              }}
            >
              {title}
            </Text>
            <Text
              style={{
                marginTop: 8,
                fontFamily: 'Outfit_400Regular',
                fontSize: 14,
                lineHeight: 21,
                color: bodyCol,
              }}
            >
              {message}
            </Text>

            {resolvedError ? (
              <View
                style={{
                  marginTop: 12,
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : '#FECACA',
                }}
              >
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: isDark ? '#FCA5A5' : '#B91C1C' }}>
                  {resolvedError}
                </Text>
              </View>
            ) : null}

            <View
              style={{
                marginTop: 22,
                flexDirection: layout.isPhone ? 'column-reverse' : 'row',
                justifyContent: 'flex-end',
                gap: 10,
              }}
            >
              <TouchableOpacity
                onPress={onCancel}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel={cancelLabel}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 18,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(255,255,255,0.16)' : '#CBD5E1',
                  backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: isBusy ? 0.6 : 1,
                }}
              >
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13.5, color: isDark ? '#E2E8F0' : '#334155' }}>
                  {cancelLabel}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void onConfirm()}
                disabled={isBusy}
                accessibilityRole="button"
                accessibilityLabel={confirmLabel}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 20,
                  borderRadius: 11,
                  backgroundColor: accentBg,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  opacity: isBusy ? 0.72 : 1,
                }}
              >
                {isBusy ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : null}
                <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 13.5, color: '#FFFFFF' }}>
                  {isBusy ? 'Processing…' : confirmLabel}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
