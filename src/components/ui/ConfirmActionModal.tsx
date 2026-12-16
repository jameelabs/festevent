import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AlertTriangle, Trash2, X } from 'lucide-react-native';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';

export interface ConfirmActionModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmActionModal({
  visible,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  if (!visible) return null;

  const accentBg = destructive ? '#DC2626' : ui.colors.primary;
  const iconBg = destructive ? '#FEE2E2' : '#E0F2FE';
  const iconColor = destructive ? '#DC2626' : '#0284C7';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(15, 23, 42, 0.52)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close dialog"
          onPress={() => {
            if (!busy) onCancel();
          }}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />

        <View
          style={{
            width: '100%',
            maxWidth: 420,
            borderRadius: 18,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: '#E2E8F0',
            padding: 22,
            ...(Platform.OS === 'web'
              ? ({ boxShadow: '0 24px 60px rgba(15, 23, 42, 0.24)' } as any)
              : {}),
          }}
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
              {destructive ? (
                <Trash2 size={20} color={iconColor} />
              ) : (
                <AlertTriangle size={20} color={iconColor} />
              )}
            </View>
            <TouchableOpacity
              onPress={() => {
                if (!busy) onCancel();
              }}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: '#F8FAFC',
                borderWidth: 1,
                borderColor: '#E2E8F0',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} color="#64748B" />
            </TouchableOpacity>
          </View>

          <Text
            style={{
              marginTop: 14,
              fontFamily: 'Outfit_700Bold',
              fontSize: 18,
              lineHeight: 24,
              color: '#0F172A',
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              marginTop: 8,
              fontFamily: 'Outfit_400Regular',
              fontSize: 13.5,
              lineHeight: 20,
              color: '#475569',
            }}
          >
            {message}
          </Text>

          {error ? (
            <View
              style={{
                marginTop: 12,
                padding: 10,
                borderRadius: 10,
                backgroundColor: '#FEF2F2',
                borderWidth: 1,
                borderColor: '#FECACA',
              }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#B91C1C' }}>
                {error}
              </Text>
            </View>
          ) : null}

          <View style={{ marginTop: 20, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <TouchableOpacity
              onPress={onCancel}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
              style={{
                minHeight: 42,
                paddingHorizontal: 16,
                borderRadius: 11,
                borderWidth: 1,
                borderColor: '#CBD5E1',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: busy ? 0.6 : 1,
              }}
            >
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: '#334155' }}>
                {cancelLabel}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void onConfirm()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              style={{
                minHeight: 42,
                paddingHorizontal: 18,
                borderRadius: 11,
                backgroundColor: accentBg,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                opacity: busy ? 0.72 : 1,
              }}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : null}
              <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 13, color: '#FFFFFF' }}>
                {busy ? 'Processing…' : confirmLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
