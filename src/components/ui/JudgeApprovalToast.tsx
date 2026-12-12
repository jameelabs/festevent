import { coreColor } from '@/constants/coreTheme';
import { ui } from '@/constants/designSystem';
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { X, ShieldCheck, CheckCircle2 } from 'lucide-react-native';
import { apiClient } from '../../core/config/apiClient';
import { useAuthStore } from '../../core/store/authStore';
import { useJudgeApprovalStore } from '../../core/store/judgeApprovalStore';
import { useRouter } from 'expo-router';

export const JudgeApprovalToast = () => {
  const { tenant_id } = useAuthStore();
  const { setPendingCount, incrementCount, decrementCount, pendingCount } = useJudgeApprovalStore();
  const [visible, setVisible] = useState(false);
  const [fadeAnim] = useState(new Animated.Value(0));
  const [translateY] = useState(new Animated.Value(-100));
  const [currentNotif, setCurrentNotif] = useState<any>(null);
  const [hasShownInitialToast, setHasShownInitialToast] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!tenant_id) return;

    // Fetch initial count
    const fetchCount = async () => {
      const { count } = await apiClient
        .from('judge_tokens')
        .select('*', { count: 'exact', head: true })
        .eq('tenant_id', tenant_id)
        .eq('status', 'pending_approval');
      
      if (count !== null) {
        setPendingCount(count);
        // If there are existing approvals when the app loads, show a toast!
        if (count > 0 && !hasShownInitialToast) {
          setCurrentNotif({
            type: 'waiting',
            title: 'Pending Approvals',
            body: `You have ${count} pending judge login request(s).`,
          });
          showToast();
          setTimeout(() => hideToast(), 8000);
          setHasShownInitialToast(true);
        }
      }
    };
    fetchCount();

    const channel = apiClient
      .channel(`judge_approvals_global_${tenant_id}_${Math.random().toString(36).substring(7)}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'judge_tokens',
          filter: `tenant_id=eq.${tenant_id}`,
        },
        async (payload) => {
          const { data: judgeData } = await apiClient
            .from('judges')
            .select('name')
            .eq('id', payload.new.judge_id)
            .single();

          const judgeName = judgeData?.name || 'A judge';
          const deviceInfo = payload.new.device_info || 'Unknown Device';

          // Manual Approval Required
          if (payload.new.status === 'pending_approval' && payload.old.status !== 'pending_approval') {
            incrementCount();
            setCurrentNotif({
              type: 'waiting',
              title: 'Login Request',
              body: `${judgeName} is requesting login from ${deviceInfo}.`,
            });
            showToast();
            setTimeout(() => hideToast(), 8000);
          } 
          // Auto Approved by Device
          else if (payload.new.status === 'approved' && payload.old.status !== 'approved' && payload.old.status !== 'pending_approval') {
            setCurrentNotif({
              type: 'auto',
              title: 'Auto-Approved',
              body: `${judgeName} auto-logged in from trusted device (${deviceInfo}).`,
            });
            showToast();
            setTimeout(() => hideToast(), 6000);
          }
          // Request was approved or rejected (decrement the count)
          else if (payload.old.status === 'pending_approval' && payload.new.status !== 'pending_approval') {
            decrementCount();
          }
        }
      )
      .subscribe();

    return () => {
      apiClient.removeChannel(channel);
    };
  }, [tenant_id]);

  const showToast = () => {
    setVisible(true);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  };

  const hideToast = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -100, duration: 300, useNativeDriver: true }),
    ]).start(() => {
      setVisible(false);
      setCurrentNotif(null);
    });
  };

  if (!visible || !currentNotif) return null;

  const isAuto = currentNotif.type === 'auto';

  return (
    <Animated.View
      style={[styles.container, { opacity: fadeAnim, transform: [{ translateY }] }]}
      className={`absolute top-4 left-4 right-4 sm:top-6 sm:right-6 sm:left-auto sm:w-96 z-[9999] flex-row items-center p-4 rounded-2xl border shadow-xl ${isAuto ? 'bg-core-success-soft-green-50 border-core-success-soft-green-200' : 'bg-core-info-soft-blue-50 border-core-info-soft-blue-200'}`}
    >
      <View className={`mr-3 p-2.5 rounded-xl ${isAuto ? 'bg-core-success-soft-green-100' : 'bg-core-info-soft-blue-100'}`}>
        {isAuto ? <CheckCircle2 size={22} color={coreColor("#0C8B69", 'success')} /> : <ShieldCheck size={22} color={ui.colors.info} />}
      </View>
      <View className="flex-1">
        <Text className={`font-poppins-bold text-sm ${isAuto ? 'text-core-success-green-900' : 'text-core-info-blue-900'}`}>{currentNotif.title}</Text>
        <Text className={`font-poppins-regular text-xs mt-0.5 ${isAuto ? 'text-core-success-green-800' : 'text-core-info-blue-800'}`}>{currentNotif.body}</Text>
      </View>
      
      {!isAuto && (
        <TouchableOpacity 
          onPress={() => {
            hideToast();
            router.push('/(admin)/judges');
          }} 
          className="bg-button-primary px-3.5 py-1.5 rounded-full ml-2"
        >
          <Text className="font-poppins-semibold text-button-foreground text-xs">View</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity onPress={hideToast} className="w-7 h-7 rounded-full bg-black/[0.06] items-center justify-center ml-1.5">
        <X size={15} color={isAuto ? coreColor("#0C8B69", 'success') : ui.colors.info} />
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: { elevation: 6 },
});
