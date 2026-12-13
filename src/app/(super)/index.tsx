import React from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, Bell, BookOpen, ChevronRight, Globe, Layers, LogOut, Settings, Shield, Trophy, Users, FileText } from 'lucide-react-native';
import { useAuthStore } from '../../core/store/authStore';
import { useSuperAdmin } from '../../core/hooks/useSuperAdmin';
import { FesteventLogo } from '@/components/ui/FesteventLogo';

const C = {
  bg: '#F5F5F7',
  surface: '#FFFFFF',
  border: 'rgba(0, 0, 0, 0.06)',
  primary: '#007AFF',
  deep: '#1D1E20',
  text: '#1D1D1F',
  muted: '#6E6E73',
  soft: '#E8F2FF',
  danger: '#E85A28',
};

export default function SuperadminDashboard() {
  const router = useRouter();
  const { logout, user } = useAuthStore();
  const { useStats } = useSuperAdmin();
  const { data: statsData, isLoading: loadingStats } = useStats();
  const { width } = useWindowDimensions();
  const compact = width < 640;
  const stats = statsData || { orgs: 0, tenants: 0 };

  const handleLogout = async () => {
    if (Platform.OS === 'web' && !window.confirm('Are you sure you want to log out?')) return;
    await logout();
    router.replace('/(public)');
  };

  const cards = [
    { label: 'Organisations', value: stats.orgs, icon: Layers, accent: '#007AFF', bg: '#E8F2FF' },
    { label: 'Users', value: stats.tenants, icon: Users, accent: '#0C8B69', bg: '#E4F6F0' },
    { label: 'System', value: 'Healthy', icon: Activity, accent: '#F2A723', bg: '#FEF4DF' },
  ];
  const modules = [
    { title: 'Organisation Hierarchy', desc: 'Manage Units, Sectors & Divisions globally', icon: Layers, accent: '#007AFF', bg: '#E8F2FF', route: '/(super)/organisations' },
    { title: 'Tenant Accounts', desc: 'View and configure all tenant settings', icon: Globe, accent: '#0C8B69', bg: '#E4F6F0', route: '/(super)/tenants' },
    { title: 'Tenant Setup Guide', desc: 'Create tenant accounts and manage access', icon: BookOpen, accent: '#0B70B8', bg: '#E6F2FB', route: '/(super)/tenant-guide' },
    { title: 'System Logs', desc: 'Monitor application and server activity', icon: FileText, accent: '#6E6E73', bg: '#EFEFF4', route: null },
    { title: 'Festival Settings', desc: 'Manage global scoring rules and items', icon: Settings, accent: '#6E6E73', bg: '#EFEFF4', route: null },
    { title: 'Communication Center', desc: 'Send notifications across all tenants', icon: Bell, accent: '#6E6E73', bg: '#EFEFF4', route: null },
    { title: 'Leaderboard Management', desc: 'Control visibility and calculate results', icon: Trophy, accent: '#6E6E73', bg: '#EFEFF4', route: null },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 44 }}>
      {/* Sticky Frosted Control Header */}
      <View
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.80)',
          borderBottomWidth: 1,
          borderBottomColor: C.border,
          paddingHorizontal: compact ? 16 : 28,
          paddingTop: Platform.OS === 'web' ? 20 : 52,
          paddingBottom: 18,
          zIndex: 15,
          ...(Platform.OS === 'web'
            ? ({
                position: 'sticky',
                top: 0,
                backdropFilter: 'blur(22px) saturate(180%)',
                WebkitBackdropFilter: 'blur(22px) saturate(180%)',
              } as any)
            : {}),
        }}
      >
        <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
            <FesteventLogo size={42} borderRadius={11} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: C.primary, fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase' }}>
                JAMEE Labs · Festevent Superadmin
              </Text>
              <Text style={{ color: C.text, fontFamily: 'Outfit_700Bold', fontSize: 24, letterSpacing: -0.6, lineHeight: 29 }}>
                System Control Center
              </Text>
              <Text numberOfLines={1} style={{ color: C.muted, fontFamily: 'Outfit_400Regular', fontSize: 12, marginTop: 2 }}>
                {user?.email ?? 'Ultimate Admin'}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Log out"
            onPress={handleLogout}
            style={{
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 999,
              backgroundColor: '#EFEFF4',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <LogOut size={15} color={C.text} />
            {!compact && <Text style={{ color: C.text, fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>Sign out</Text>}
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: compact ? 16 : 28, paddingTop: 24 }}>
        <Text style={{ color: C.muted, fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 10 }}>
          System Overview
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 28 }}>
          {cards.map(({ label, value, icon: Icon, accent, bg }) => (
            <View
              key={label}
              style={{
                flexGrow: 1,
                flexBasis: compact ? '45%' : '30%',
                backgroundColor: C.surface,
                borderColor: C.border,
                borderWidth: 1,
                borderRadius: 16,
                padding: 18,
                minHeight: 108,
                justifyContent: 'space-between',
                ...(Platform.OS === 'web' ? ({ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)' } as any) : {}),
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: C.muted, fontFamily: 'Outfit_600SemiBold', fontSize: 12.5 }}>{label}</Text>
                <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={16} color={accent} />
                </View>
              </View>
              {loadingStats && label !== 'System' ? (
                <ActivityIndicator size="small" color={C.primary} style={{ alignSelf: 'flex-start' }} />
              ) : (
                <Text
                  style={{
                    color: C.text,
                    fontFamily: 'Outfit_700Bold',
                    fontSize: 28,
                    letterSpacing: -0.7,
                    ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                  }}
                >
                  {value}
                </Text>
              )}
            </View>
          ))}
        </View>

        <Text style={{ color: C.muted, fontFamily: 'Outfit_600SemiBold', fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 10 }}>
          System Modules
        </Text>
        <View
          style={{
            backgroundColor: C.surface,
            borderWidth: 1,
            borderColor: C.border,
            borderRadius: 16,
            overflow: 'hidden',
            ...(Platform.OS === 'web' ? ({ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)' } as any) : {}),
          }}
        >
          {modules.map(({ title, desc, icon: Icon, accent, bg, route }, idx) => (
            <TouchableOpacity
              key={title}
              accessibilityRole="button"
              accessibilityLabel={route ? title : `${title}, coming soon`}
              accessibilityState={{ disabled: !route }}
              disabled={!route}
              onPress={() => route && router.push(route as any)}
              activeOpacity={0.75}
              {...(Platform.OS === 'web' ? ({ className: 'workos-row' } as any) : {})}
              style={{
                minHeight: 68,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                paddingHorizontal: 18,
                paddingVertical: 14,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderTopColor: C.border,
                opacity: route ? 1 : 0.62,
              }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}>
                <Icon size={19} color={accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: C.text, fontFamily: 'Outfit_600SemiBold', fontSize: 14.5 }}>{title}</Text>
                  {!route && (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: '#EFEFF4' }}>
                      <Text style={{ color: C.muted, fontFamily: 'Outfit_600SemiBold', fontSize: 10 }}>Coming soon</Text>
                    </View>
                  )}
                </View>
                <Text style={{ color: C.muted, fontFamily: 'Outfit_400Regular', fontSize: 12.5, lineHeight: 18, marginTop: 2 }}>{desc}</Text>
              </View>
              {route ? <ChevronRight size={17} color={C.muted} /> : null}
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
          <Shield size={14} color={C.primary} />
          <Text style={{ flex: 1, color: C.muted, fontFamily: 'Outfit_400Regular', fontSize: 12, lineHeight: 18 }}>
            Changes here affect all tenants globally. Proceed with caution.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
