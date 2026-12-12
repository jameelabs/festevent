import { coreColor } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { X } from 'lucide-react-native';

type SsfSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  presentation?: 'sheet' | 'dialog';
  compactDialog?: boolean;
};

export function SsfSheet({
  visible,
  onClose,
  title,
  description,
  children,
  footer,
  keyboardShouldPersistTaps = 'handled',
  presentation = 'sheet',
  compactDialog = false,
}: SsfSheetProps) {
  const { width, height } = useWindowDimensions();
  const compact = compactDialog && presentation === 'dialog';
  const desktopDense = compact && width >= 1200;
  const sheetWidth = presentation === 'dialog' ? Math.min(desktopDense ? 540 : compact ? 680 : 720, width - (compact ? 24 : 48)) : width < 640 ? width : Math.min(520, width * 0.42);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.root, presentation === 'dialog' && { justifyContent: 'center', alignItems: 'center', padding: compact ? 12 : 24 }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          style={[
            styles.backdrop,
            presentation === 'dialog' && { backgroundColor: 'rgba(0, 0, 0, 0.32)' },
            Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as any) : undefined,
          ]}
          onPress={onClose}
        />

        <View {...{ dataSet: { coreGlass: 'sheet' } } as any} style={[styles.panel, { width: sheetWidth }, presentation === 'dialog' ? { height: compact ? Math.min(desktopDense ? 500 : 620, height - 24) : '88%', maxHeight: desktopDense ? 540 : 840, borderRadius: compact ? 16 : 20, borderWidth: 1, borderColor: ui.colors.border, overflow: 'hidden' } : { borderTopLeftRadius: 20, borderBottomLeftRadius: 20, overflow: 'hidden' }]}>
          <View style={[styles.header, compact && { paddingHorizontal: desktopDense ? 14 : 18, paddingTop: desktopDense ? 12 : 16, paddingBottom: desktopDense ? 10 : 12 }]}>
            <View style={styles.headerCopy}>
              <Text className={`font-poppins-bold ${compact ? 'text-base' : 'text-xl'} text-ssf-text tracking-tight`}>{title}</Text>
              {description ? (
                <Text className={`mt-1 font-poppins ${compact ? 'text-xs' : 'text-sm'} leading-5 text-ssf-text-muted`}>
                  {description}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
              onPress={onClose}
              style={({ pressed }) => [styles.closeButton, pressed && styles.closeButtonPressed]}
            >
              <X size={17} color={ui.colors.text} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={[styles.contentContainer, compact && { paddingHorizontal: desktopDense ? 14 : 18, paddingVertical: desktopDense ? 12 : 16 }]}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>

          {footer ? <View style={[styles.footer, compact && { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: desktopDense ? 14 : 18, paddingTop: desktopDense ? 10 : 12, paddingBottom: desktopDense ? 12 : 14 }]}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  panel: {
    height: '100%',
    backgroundColor: ui.colors.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: ui.colors.border,
    shadowColor: "#000000",
    shadowOffset: { width: -10, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 32,
    elevation: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 54 : 22,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: coreColor('#E5E5EA', 'border'),
  },
  headerCopy: {
    flex: 1,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: coreColor('#EFEFF4', 'surfaceMuted'),
  },
  closeButtonPressed: {
    backgroundColor: ui.colors.surfaceStrong,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  footer: {
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'ios' ? 30 : 18,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: coreColor('#E5E5EA', 'border'),
    backgroundColor: ui.colors.surface,
  },
});
