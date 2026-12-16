import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { HowToManualView } from '@/components/help/HowToManualView';
import { useAuthStore } from '@/core/store/authStore';

export default function AdminHowToManualScreen() {
  const params = useLocalSearchParams<{ section?: string; tab?: string }>();
  const tenantId = useAuthStore((state) => state.tenant_id);
  const initialSection = typeof params.section === 'string' ? params.section : undefined;
  const initialTab = params.tab === 'videos' ? 'videos' : 'guides';

  return (
    <HowToManualView
      portal="admin"
      tenantId={tenantId}
      initialSection={initialSection}
      initialTab={initialTab}
    />
  );
}
