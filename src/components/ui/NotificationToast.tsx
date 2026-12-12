import { coreColor } from '@/constants/coreTheme';
import { useCoreOverlayScope } from '@/core/contexts/CoreAppearanceContext';
import React, { useEffect, useState } from 'react';
import { usePathname } from 'expo-router';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { X, Bell, AlertTriangle, Info, AlertCircle } from 'lucide-react-native';
import { useNotification } from '../../core/contexts/NotificationContext';

export const NotificationToast = () => {
  const { style: themeStyle, ...themeProps } = useCoreOverlayScope();
  const { notification } = useNotification();
  const isTeamPortal = usePathname().startsWith('/team');
  const [visible, setVisible] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [translateY] = useState(new Animated.Value(-100));
  const [currentNotif, setCurrentNotif] = useState<any>(null);

  useEffect(() => {
    if (notification) {
      const { title, body, data } = notification.request.content;
      setCurrentNotif({ title, body, data });
      showToast();
      
      const priority = data?.priority || 'NORMAL';
      let timeout = 5000;
      
      switch (priority) {
        case 'LOW': timeout = 3000; break;
        case 'HIGH': timeout = 8000; break;
        case 'URGENT': timeout = 0; break; // Manual dismiss
      }

      if (timeout > 0) {
        const timer = setTimeout(() => {
          hideToast();
        }, timeout);
        return () => clearTimeout(timer);
      }
    }
  }, [notification]);

  const showToast = () => {
    setVisible(true);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const hideToast = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: -100,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
      setCurrentNotif(null);
    });
  };

  if (!visible || !currentNotif) return null;

  const getIcon = () => {
    switch (currentNotif.data?.priority) {
      case 'URGENT': return <AlertTriangle size={24} color={isTeamPortal ? coreColor('#B84015', 'danger') : coreColor('#EF4444', 'danger')} />;
      case 'HIGH': return <AlertCircle size={24} color={isTeamPortal ? coreColor('#EC5E27', 'danger') : coreColor('#F59E0B', 'warning')} />;
      default: return <Bell size={24} color={isTeamPortal ? coreColor('#EC5E27', 'danger') : coreColor('#3B82F6', 'info')} />;
    }
  };

  const getBgColor = () => {
    switch (currentNotif.data?.priority) {
      case 'URGENT': return 'bg-core-danger-soft-red-50 border-core-danger-soft-red-200';
      case 'HIGH': return 'bg-core-warning-soft-amber-50 border-core-warning-soft-amber-200';
      default: return 'bg-core-surface-white border-core-border-gray-200';
    }
  };

  return (
    <Animated.View
      {...themeProps}
      style={[
        themeStyle,
        styles.container,
        {
          ...(isTeamPortal ? { backgroundColor: coreColor('#FFFFFF', 'surface'), borderColor: coreColor('rgba(0,0,0,0.08)', 'border'), borderWidth: 1 } : {}),
          opacity: fadeAnim,
          transform: [{ translateY }],
        },
      ]}
      className={`absolute top-12 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 flex-row items-center p-4 rounded-2xl border shadow-xl ${isTeamPortal ? '' : getBgColor()}`}
    >
      <View className="mr-3 w-10 h-10 rounded-xl bg-black/[0.04] items-center justify-center">
        {getIcon()}
      </View>
      <View className="flex-1">
        <Text className={isTeamPortal ? "font-bold text-sm" : "font-bold text-core-text-gray-900 text-sm"} style={isTeamPortal ? { color: coreColor('#1D1D1F', 'text') } : undefined}>{currentNotif.title}</Text>
        <Text className={isTeamPortal ? "mt-0.5 text-xs" : "text-core-text-gray-700 mt-0.5 text-xs"} style={isTeamPortal ? { color: coreColor('#6E6E73', 'textMuted') } : undefined}>{currentNotif.body}</Text>
      </View>
      <TouchableOpacity onPress={hideToast} className="w-7 h-7 rounded-full bg-black/[0.06] items-center justify-center ml-2">
        <X size={15} color={isTeamPortal ? coreColor("#1D1D1F", 'text') : coreColor("#6E6E73", 'text')} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    elevation: 5,
  },
});
