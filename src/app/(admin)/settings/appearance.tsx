import React from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Monitor, Moon, Sun } from 'lucide-react-native';
import { CORE_PALETTES, CoreMode, CorePalette, DEFAULT_CORE_APPEARANCE } from '@/constants/coreTheme';
import { useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import { SsfCard } from '@/components/ui/SsfCard';
import { setSidebarAppearance, useSidebarAppearance } from '@/core/store/coreAppearanceStore';

export default function AppearanceSettings() {
  const theme = useCoreAppearance();
  const sidebarStyle = useSidebarAppearance();
  if (Platform.OS !== 'web') return <View style={{ padding: 16 }}><Text>Appearance settings are available in the web app.</Text></View>;
  if (!theme) return null;
  const { appearance, setAppearance, colors, isDark, saveError } = theme;

  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 20, maxWidth: 960, width: '100%', alignSelf: 'center' }}>
      <View>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.7 }}>
          Appearance
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 13.5, lineHeight: 20, marginTop: 4 }}>
          Personalize Core and Stage Management on this device. Team Leader and Judge portals keep their own appearance.
        </Text>
      </View>

      <SsfCard>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 12 }}>
          Appearance Mode
        </Text>
        {/* iOS Segmented Control */}
        <View
          style={{
            flexDirection: 'row',
            alignSelf: 'flex-start',
            backgroundColor: isDark ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.12)',
            borderRadius: 12,
            padding: 3,
            gap: 2,
          }}
        >
          {([
            { mode: 'light', label: 'Light', icon: Sun },
            { mode: 'dark', label: 'Dark', icon: Moon },
            { mode: 'system', label: 'Auto', icon: Monitor },
          ] as const).map(({ mode, label, icon: Icon }) => {
            const active = appearance.mode === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                aria-checked={active}
                accessibilityState={{ checked: active }}
                onPress={() => setAppearance({ ...appearance, mode: mode as CoreMode })}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 18,
                  borderRadius: 9.5,
                  backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  ...(active ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any) : {}),
                }}
              >
                <Icon size={15} color={active ? colors.text : colors.textMuted} />
                <Text style={{ color: active ? colors.text : colors.textMuted, fontWeight: active ? '600' : '500', fontSize: 13 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
          Dark mode uses Apple True Black & Elevated Charcoal surfaces. Auto follows your OS setting.
        </Text>
      </SsfCard>

      <SsfCard>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 4 }}>
          Sidebar Material
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 12 }}>
          Changes the navigation rail finish only.
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignSelf: 'flex-start',
            backgroundColor: isDark ? 'rgba(118,118,128,0.24)' : 'rgba(118,118,128,0.12)',
            borderRadius: 12,
            padding: 3,
            gap: 2,
          }}
        >
          {([
            { value: 'dark', label: 'Matte Ink', icon: Moon },
            { value: 'light', label: 'Frosted Light', icon: Sun },
          ] as const).map(({ value, label, icon: Icon }) => {
            const active = sidebarStyle === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => setSidebarAppearance(value)}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 16,
                  borderRadius: 9.5,
                  backgroundColor: active ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  ...(active ? ({ boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)' } as any) : {}),
                }}
              >
                <Icon size={15} color={active ? colors.text : colors.textMuted} />
                <Text style={{ color: active ? colors.text : colors.textMuted, fontWeight: active ? '600' : '500', fontSize: 13 }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SsfCard>

      <SsfCard>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 4 }}>
          Accent & Surface Palette
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 12.5, marginBottom: 14 }}>
          {isDark ? 'Your light palette is remembered when switching back to Light mode.' : 'Apple system surfaces harmonized with Festevent spectrum accents.'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {(Object.entries(CORE_PALETTES) as [CorePalette, typeof CORE_PALETTES[CorePalette]][]).map(([key, palette]) => {
            const selected = appearance.palette === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityLabel={palette.name}
                aria-checked={selected}
                accessibilityState={{ checked: selected }}
                onPress={() => setAppearance({ ...appearance, palette: key })}
                style={{
                  flexGrow: 1,
                  flexBasis: 220,
                  maxWidth: 310,
                  borderRadius: 16,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? colors.primary : colors.border,
                  padding: 12,
                  backgroundColor: colors.surface,
                  ...(selected ? ({ boxShadow: '0 0 0 4px rgba(0, 122, 255, 0.14)' } as any) : {}),
                }}
              >
                <View style={{ flexDirection: 'row', height: 68, borderRadius: 10, overflow: 'hidden', backgroundColor: palette.background, borderWidth: 1, borderColor: palette.border }}>
                  <View style={{ width: 32, backgroundColor: palette.sidebar }} />
                  <View style={{ flex: 1, padding: 9, gap: 6 }}>
                    <View style={{ height: 8, width: '60%', borderRadius: 4, backgroundColor: palette.primarySoft }} />
                    <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
                      <View style={{ flex: 1, borderRadius: 6, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }} />
                      <View style={{ width: 32, borderRadius: 6, backgroundColor: palette.primary }} />
                    </View>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{palette.name}</Text>
                  {selected && (
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </SsfCard>

      <SsfCard>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginBottom: 12 }}>
          Preview
        </Text>
        <View style={{ backgroundColor: colors.background, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 12 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: -0.3 }}>Festival overview</Text>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>Clear hierarchy, calm surfaces, and Liquid Glass depth.</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <View style={{ backgroundColor: colors.primary, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }}>
              <Text style={{ color: colors.onPrimary, fontWeight: '600', fontSize: 13 }}>Primary action</Text>
            </View>
            <View style={{ backgroundColor: colors.successSoft, borderRadius: 999, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ color: colors.success, fontWeight: '600', fontSize: 12.5 }}>Completed</Text>
            </View>
          </View>
        </View>
      </SsfCard>

      {saveError && <Text accessibilityRole="alert" style={{ color: colors.warning, fontSize: 12 }}>{saveError}</Text>}
      <Pressable
        accessibilityRole="button"
        onPress={() => { setAppearance(DEFAULT_CORE_APPEARANCE); setSidebarAppearance('dark'); }}
        style={{
          alignSelf: 'flex-start',
          minHeight: 40,
          paddingHorizontal: 16,
          backgroundColor: colors.surfaceMuted,
          borderRadius: 999,
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>Reset to Defaults</Text>
      </Pressable>
    </ScrollView>
  );
}
