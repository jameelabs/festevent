import React from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Minus, Plus, RotateCcw } from 'lucide-react-native';

interface CanvaDocumentDeskProps {
  zoom: number;
  onChangeZoom: (next: number) => void;
  paperLabel: string;
  children: React.ReactNode;
  footerActions?: React.ReactNode;
}

const ZOOM_STEPS = [0.65, 0.8, 0.9, 1, 1.15, 1.3];

export function CanvaDocumentDesk({
  zoom,
  onChangeZoom,
  paperLabel,
  children,
  footerActions,
}: CanvaDocumentDeskProps) {
  const stepDown = () => {
    const lower = [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.01);
    onChangeZoom(lower ?? ZOOM_STEPS[0]);
  };
  const stepUp = () => {
    const higher = ZOOM_STEPS.find((z) => z > zoom + 0.01);
    onChangeZoom(higher ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#EDF1F6',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#DCE3EC',
        overflow: 'hidden',
        minHeight: 540,
        ...(Platform.OS === 'web'
          ? ({
              backgroundImage: 'radial-gradient(#CBD5E1 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            } as any)
          : {}),
      }}
    >
      {/* Top Document Context Strip */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 10,
          backgroundColor: 'rgba(255,255,255,0.88)',
          borderBottomWidth: 1,
          borderBottomColor: '#E2E8F0',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#475569' }}>
          {paperLabel}
        </Text>

        {/* Zoom Controls */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Zoom out document"
            onPress={stepDown}
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: '#CBD5E1',
              backgroundColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Minus size={13} color="#334155" />
          </TouchableOpacity>
          <Text
            style={{
              fontFamily: 'Outfit_600SemiBold',
              fontSize: 12,
              color: '#0F172A',
              minWidth: 44,
              textAlign: 'center',
              ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
            }}
          >
            {Math.round(zoom * 100)}%
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Zoom in document"
            onPress={stepUp}
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: '#CBD5E1',
              backgroundColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={13} color="#334155" />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Reset zoom to 100 percent"
            onPress={() => onChangeZoom(1)}
            style={{
              height: 28,
              paddingHorizontal: 8,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: '#CBD5E1',
              backgroundColor: '#FFFFFF',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <RotateCcw size={12} color="#475569" />
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#475569' }}>Fit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Scrollable Artboard Desk */}
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: Platform.OS === 'web' ? 28 : 16,
        }}
      >
        <View
          style={{
            width: '100%',
            alignItems: 'center',
            transform: [{ scale: zoom }],
            ...(Platform.OS === 'web' ? ({ transformOrigin: 'center top', transition: 'transform 160ms ease' } as any) : {}),
          }}
        >
          {children}
        </View>
      </ScrollView>

      {/* Bottom Action Footer */}
      {footerActions ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            paddingHorizontal: 16,
            paddingVertical: 12,
            backgroundColor: '#FFFFFF',
            borderTopWidth: 1,
            borderTopColor: '#E2E8F0',
          }}
        >
          {footerActions}
        </View>
      ) : null}
    </View>
  );
}
