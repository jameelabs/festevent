import { coreColor } from '@/constants/coreTheme';
import { CoreAccountAppearance, useCoreAppearance } from '@/core/contexts/CoreAppearanceContext';
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, Platform, useWindowDimensions } from 'react-native';
import { useNotificationsInbox } from '../core/hooks/useNotificationsInbox';
import { SsfTableSkeleton } from '../components/ui/SsfSkeleton';
import { Bell, Clock, AlertTriangle, CheckCircle2, Megaphone, Check, ArrowLeft } from 'lucide-react-native';
import { useRouter } from 'expo-router';

function NotificationsInbox() {
  const router = useRouter();
  const appearance = useCoreAppearance();
  const isDark = appearance?.isDark ?? false;
  const { notifications, isLoading, refetch, markAsRead, isMarkingAsRead } = useNotificationsInbox();

  const getPriorityStyle = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return { color: isDark ? '#FF6961' : '#C83E14', bg: isDark ? 'rgba(255,105,97,0.16)' : '#FDECE6' };
      case 'HIGH':
        return { color: isDark ? '#FFD60A' : '#945B00', bg: isDark ? 'rgba(255,214,10,0.16)' : '#FEF4DF' };
      case 'LOW':
        return { color: isDark ? '#AEAEB2' : '#6E6E73', bg: isDark ? 'rgba(142,142,147,0.18)' : '#EFEFF4' };
      case 'NORMAL':
      default:
        return { color: isDark ? '#64B5FF' : '#007AFF', bg: isDark ? 'rgba(10,132,255,0.16)' : '#E8F2FF' };
    }
  };

  const getIcon = (type: string, color: string) => {
    switch (type) {
      case 'emergency': return <AlertTriangle size={20} color={color} />;
      case 'reminder': return <Clock size={20} color={color} />;
      case 'result': return <CheckCircle2 size={20} color={color} />;
      case 'announcement':
      default: return <Megaphone size={20} color={color} />;
    }
  };

  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const surfaceBg = coreColor('#FFFFFF', 'surface');
  const canvasBg = coreColor('#F5F5F7', 'background');
  const textColor = coreColor('#1D1D1F', 'text');
  const mutedColor = coreColor('#6E6E73', 'textMuted');
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.06)';

  return (
    <View style={{ flex: 1, backgroundColor: canvasBg }}>
      {/* Frosted Sticky Header */}
      <View
        style={{
          backgroundColor: isDark ? 'rgba(28, 28, 30, 0.80)' : 'rgba(255, 255, 255, 0.78)',
          borderBottomWidth: 1,
          borderBottomColor: borderColor,
          paddingHorizontal: 20,
          paddingTop: isDesktop ? 18 : (Platform.OS === 'web' ? 18 : 48),
          paddingBottom: 14,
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
        <View style={{ width: '100%', maxWidth: 780, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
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
            <ArrowLeft size={18} color={textColor} />
          </TouchableOpacity>
          <View>
            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 24, color: textColor, letterSpacing: -0.6 }}>
              Notifications
            </Text>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12.5, color: mutedColor }}>
              Recent alerts and festival updates
            </Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={{ flex: 1, padding: 20, maxWidth: 780, width: '100%', alignSelf: 'center' }}>
          <SsfTableSkeleton rows={8} columns={3} compact />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 20, paddingBottom: 48, maxWidth: 780, alignSelf: 'center', width: '100%' }}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={coreColor('#007AFF', 'primary')} />}
        >
          {notifications.length === 0 ? (
            <View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 64,
                backgroundColor: surfaceBg,
                borderRadius: 20,
                borderWidth: 1,
                borderColor,
              }}
            >
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 20,
                  backgroundColor: coreColor('#EFEFF4', 'surfaceMuted'),
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 16,
                }}
              >
                <Bell size={28} color={mutedColor} />
              </View>
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 17, color: textColor }}>No notifications yet</Text>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13.5, color: mutedColor, marginTop: 4 }}>
                You&apos;re all caught up!
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {notifications.map((item) => {
                const notif = item.notification;
                const isUnread = item.status === 'sent' || item.status === 'pending';
                const pStyle = getPriorityStyle(notif.priority);

                return (
                  <View
                    key={item.id}
                    style={{
                      backgroundColor: surfaceBg,
                      borderColor: isUnread ? coreColor('#007AFF', 'primary') : borderColor,
                      borderWidth: 1,
                      borderRadius: 16,
                      padding: isDesktop ? 18 : 15,
                      ...(Platform.OS === 'web'
                        ? ({
                            boxShadow: isDark
                              ? '0 4px 20px rgba(0, 0, 0, 0.35)'
                              : '0 2px 12px rgba(0, 0, 0, 0.04)',
                          } as any)
                        : {}),
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                      <View
                        style={{
                          marginRight: 14,
                          marginTop: 2,
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isUnread ? pStyle.bg : coreColor('#EFEFF4', 'surfaceMuted'),
                        }}
                      >
                        {getIcon(notif.type, isUnread ? pStyle.color : mutedColor)}
                      </View>

                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, marginRight: 8 }}>
                            {isUnread && (
                              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#007AFF' }} />
                            )}
                            <Text
                              style={{
                                fontFamily: isUnread ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                                fontSize: 15,
                                color: isUnread ? textColor : mutedColor,
                                flex: 1,
                                letterSpacing: -0.2,
                              }}
                            >
                              {notif.title}
                            </Text>
                          </View>
                          <Text
                            style={{
                              fontFamily: 'Outfit_400Regular',
                              fontSize: 12,
                              color: mutedColor,
                              ...(Platform.OS === 'web' ? ({ fontVariantNumeric: 'tabular-nums' } as any) : {}),
                            }}
                          >
                            {new Date(notif.created_at).toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' })}
                          </Text>
                        </View>

                        <Text
                          style={{
                            fontFamily: 'Outfit_400Regular',
                            fontSize: 13.5,
                            color: isUnread ? textColor : mutedColor,
                            lineHeight: 20,
                            opacity: isUnread ? 0.85 : 0.75,
                          }}
                        >
                          {notif.message}
                        </Text>

                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {notif.priority !== 'NORMAL' && (
                              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: pStyle.bg }}>
                                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10.5, color: pStyle.color, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                                  {notif.priority}
                                </Text>
                              </View>
                            )}
                            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: coreColor('#EFEFF4', 'surfaceMuted') }}>
                              <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: mutedColor, textTransform: 'capitalize' }}>
                                {notif.type}
                              </Text>
                            </View>
                          </View>

                          {isUnread && (
                            <TouchableOpacity
                              onPress={() => markAsRead(item.id)}
                              disabled={isMarkingAsRead}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                backgroundColor: coreColor('#E8F2FF', 'primarySoft'),
                                paddingHorizontal: 12,
                                paddingVertical: 6,
                                borderRadius: 999,
                                gap: 5,
                              }}
                            >
                              <Check size={13} color={coreColor('#007AFF', 'primaryText')} />
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: coreColor('#007AFF', 'primaryText') }}>
                                Mark Read
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

export default function NotificationsRoute() { return <CoreAccountAppearance><NotificationsInbox /></CoreAccountAppearance>; }
