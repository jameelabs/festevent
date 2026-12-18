import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Modal } from './CoreModal';
import { isTransparentColor, normalizePickerHex } from '@/core/utils/colorHex';

const QUICK_SWATCHES = [
  '#000000',
  '#FFFFFF',
  '#1D1E20',
  '#007AFF',
  '#0B70B8',
  '#0C8B69',
  '#0F766E',
  '#16B8D9',
  '#EAB308',
  '#F59E0B',
  '#E85A28',
  '#EF4444',
  '#AF52DE',
  '#64748B',
];

export interface ColorPickerCircleProps {
  value?: string | null;
  onChange: (hex: string) => void;
  size?: number;
  fallbackColor?: string;
  accessibilityLabel?: string;
  testID?: string;
}

export function ColorPickerCircle({
  value,
  onChange,
  size = 26,
  fallbackColor = '#000000',
  accessibilityLabel = 'Pick color',
  testID,
}: ColorPickerCircleProps) {
  const [nativeModalOpen, setNativeModalOpen] = useState(false);
  const transparent = isTransparentColor(value);
  const normalizedHex = normalizePickerHex(value, fallbackColor);
  const displayBg = transparent ? '#FFFFFF' : normalizedHex;

  if (Platform.OS === 'web') {
    return (
      <View
        testID={testID}
        style={[
          styles.circleWrap,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: displayBg,
          },
        ]}
      >
        {transparent ? (
          <View
            pointerEvents="none"
            style={[
              styles.transparentSlash,
              {
                width: size + 4,
              },
            ]}
          />
        ) : null}
        <input
          type="color"
          aria-label={accessibilityLabel}
          title={accessibilityLabel}
          value={normalizedHex}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0,
            cursor: 'pointer',
            border: 'none',
            padding: 0,
            margin: 0,
          }}
        />
      </View>
    );
  }

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={() => setNativeModalOpen(true)}
        style={[
          styles.circleWrap,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: displayBg,
          },
        ]}
      >
        {transparent ? (
          <View
            pointerEvents="none"
            style={[
              styles.transparentSlash,
              {
                width: size + 4,
              },
            ]}
          />
        ) : null}
      </Pressable>
      <Modal visible={nativeModalOpen} transparent animationType="fade" onRequestClose={() => setNativeModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setNativeModalOpen(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Choose Color</Text>
            <View style={styles.swatchGrid}>
              {QUICK_SWATCHES.map((swatch) => (
                <TouchableOpacity
                  key={swatch}
                  onPress={() => {
                    onChange(swatch);
                    setNativeModalOpen(false);
                  }}
                  style={[
                    styles.quickSwatch,
                    { backgroundColor: swatch },
                    normalizedHex === swatch && styles.quickSwatchActive,
                  ]}
                />
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  circleWrap: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(15, 23, 42, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  transparentSlash: {
    height: 2,
    backgroundColor: '#EF4444',
    transform: [{ rotate: '-45deg' }],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 280,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  modalTitle: {
    fontFamily: 'Outfit_700Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickSwatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: 'rgba(15, 23, 42, 0.18)',
  },
  quickSwatchActive: {
    borderWidth: 2.5,
    borderColor: '#007AFF',
  },
});
