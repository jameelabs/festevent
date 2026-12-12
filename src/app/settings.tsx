import { coreColor } from '@/constants/coreTheme';
import React, { useEffect, useState } from 'react';
import { View, Text, Switch, TouchableOpacity, ActivityIndicator, ScrollView, Platform } from 'react-native';
import { Bell, ArrowLeft } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { apiClient } from '../core/config/apiClient';
import { useAuthStore } from '../core/store/authStore';
import { PageHeader } from '../components/ui/PageHeader';
import { CoreAccountAppearance, useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';

function SettingsScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const [loading, setLoading] = useState(true);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      fetchPreferences();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchPreferences = async () => {
    try {
      const { data, error } = await apiClient
        .from('profiles')
        .select('notification_enabled')
        .eq('id', user?.id)
        .single();

      if (error) throw error;

      if (data && data.notification_enabled !== null) {
        setNotificationsEnabled(data.notification_enabled);
      }
    } catch (error) {
      console.error('Failed to fetch preferences', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleNotifications = async (value: boolean) => {
    setNotificationsEnabled(value);
    if (!user) return;

    setSaving(true);
    try {
      await apiClient
        .from('profiles')
        .update({ notification_enabled: value })
        .eq('id', user.id);
    } catch (error) {
      console.error('Failed to update preferences', error);
      setNotificationsEnabled(!value);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: coreColor('#F5F5F7', 'background') }}>
      <PageHeader
        title="Settings"
        subtitle="Manage your application preferences"
        leftComponent={
          <TouchableOpacity
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: coreColor('#EFEFF4', 'surfaceMuted'),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ArrowLeft size={18} color={coreColor('#1D1D1F', 'text')} />
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={{ padding: 20, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <Text
          style={{
            fontFamily: 'Outfit_600SemiBold',
            fontSize: 11,
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            color: coreColor('#6E6E73', 'textMuted'),
            marginBottom: 8,
            paddingHorizontal: 6,
          }}
        >
          Notifications
        </Text>

        {!user ? (
          <View
            style={{
              backgroundColor: coreColor('#FFFFFF', 'surface'),
              padding: 20,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
            }}
          >
            <Text style={{ color: coreColor('#6E6E73', 'textMuted'), textAlign: 'center', fontSize: 14 }}>
              You must be logged in to manage settings.
            </Text>
          </View>
        ) : loading ? (
          <ActivityIndicator size="large" color={coreColor('#007AFF', 'primary')} style={{ marginTop: 40 }} />
        ) : (
          <View
            style={{
              backgroundColor: coreColor('#FFFFFF', 'surface'),
              paddingHorizontal: 18,
              paddingVertical: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              ...(Platform.OS === 'web'
                ? ({ boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.35)' : '0 2px 12px rgba(0,0,0,0.04)' } as any)
                : {}),
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 16 }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  backgroundColor: notificationsEnabled ? '#E85A28' : coreColor('#EFEFF4', 'surfaceMuted'),
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 14,
                }}
              >
                <Bell size={19} color={notificationsEnabled ? '#FFFFFF' : coreColor('#6E6E73', 'textMuted')} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', color: coreColor('#1D1D1F', 'text'), fontSize: 15 }}>
                  Push Notifications
                </Text>
                <Text style={{ fontFamily: 'Outfit_400Regular', color: coreColor('#6E6E73', 'textMuted'), fontSize: 12.5, marginTop: 2 }}>
                  Receive event reminders, announcements, and alerts.
                </Text>
              </View>
            </View>

            {saving ? (
              <ActivityIndicator size="small" color={coreColor('#007AFF', 'primary')} />
            ) : (
              <Switch
                value={notificationsEnabled}
                onValueChange={toggleNotifications}
                trackColor={{ false: '#D1D1D6', true: '#34C759' }}
                thumbColor="#FFFFFF"
              />
            )}
          </View>
        )}

        <Text
          style={{
            fontFamily: 'Outfit_400Regular',
            fontSize: 12,
            lineHeight: 18,
            color: coreColor('#6E6E73', 'textMuted'),
            marginTop: 10,
            paddingHorizontal: 6,
          }}
        >
          Emergency alerts and critical safety broadcasts will always be delivered, even if notifications are turned off.
        </Text>
      </ScrollView>
    </View>
  );
}

export default function SettingsRoute() { return <CoreAccountAppearance><SettingsScreen /></CoreAccountAppearance>; }
