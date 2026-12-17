import { coreColor } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import { ui } from '@/constants/designSystem';
import { getResponsiveModalLayout } from '@/core/utils/responsiveWidget';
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
  const isDialog = presentation === 'dialog';
  const layout = getResponsiveModalLayout(
    width,
    height,
    isDialog ? (compactDialog ? 'formWide' : 'detail') : 'sheet',
    { allowBottomSheetOnPhone: isDialog },
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={layout.useBottomSheet ? 'slide' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[
          styles.root,
          isDialog && {
            justifyContent: layout.useBottomSheet ? 'flex-end' : 'center',
            alignItems: 'center',
            padding: layout.outerPadding,
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          style={[
            styles.backdrop,
            isDialog && { backgroundColor: 'rgba(15, 23, 42, 0.42)' },
            Platform.OS === 'web' ? ({ backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as any) : undefined,
          ]}
          onPress={onClose}
        />

        <View
          {...({ dataSet: { coreGlass: 'sheet' } } as any)}
          style={[
            styles.panel,
            { width: layout.width },
            isDialog
              ? {
                  maxHeight: layout.maxHeight,
                  height: undefined,
                  borderTopLeftRadius: layout.borderRadius,
                  borderTopRightRadius: layout.borderRadius,
                  borderBottomLeftRadius: layout.useBottomSheet ? 0 : layout.borderRadius,
                  borderBottomRightRadius: layout.useBottomSheet ? 0 : layout.borderRadius,
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  overflow: 'hidden',
                }
              : {
                  borderTopLeftRadius: layout.isPhone ? 0 : 20,
                  borderBottomLeftRadius: layout.isPhone ? 0 : 20,
                  overflow: 'hidden',
                },
          ]}
        >
          <View
            style={[
              styles.header,
              {
                paddingHorizontal: layout.headerPaddingX,
                paddingTop: !isDialog && Platform.OS === 'ios' ? 54 : layout.headerPaddingY,
                paddingBottom: layout.headerPaddingY,
              },
            ]}
          >
            <View style={styles.headerCopy}>
              <Text className={`font-poppins-bold ${layout.isPhone ? 'text-base' : 'text-xl'} text-ssf-text tracking-tight`}>{title}</Text>
              {description ? (
                <Text className={`mt-1 font-poppins ${layout.isPhone ? 'text-xs' : 'text-sm'} leading-5 text-ssf-text-muted`}>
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
            contentContainerStyle={[
              styles.contentContainer,
              {
                paddingHorizontal: layout.bodyPaddingX,
                paddingVertical: layout.bodyPaddingY,
              },
            ]}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>

          {footer ? (
            <View
              style={[
                styles.footer,
                {
                  flexDirection: isDialog ? 'row' : 'column',
                  justifyContent: isDialog ? 'flex-end' : 'flex-start',
                  alignItems: isDialog ? 'center' : 'stretch',
                  paddingHorizontal: layout.footerPaddingX,
                  paddingTop: layout.footerPaddingY,
                  paddingBottom: Platform.OS === 'ios' ? 28 : layout.footerPaddingY,
                },
              ]}
            >
              {footer}
            </View>
          ) : null}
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
