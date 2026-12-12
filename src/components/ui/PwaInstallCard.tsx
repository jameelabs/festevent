import React, { useEffect, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { Download, Share } from 'lucide-react-native';
import { FesteventLogo } from './FesteventLogo';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

type Device = 'ios' | 'android' | null;

export function PwaInstallCard({ appName }: { appName: string }) {
  const [device, setDevice] = useState<Device>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const userAgent = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(userAgent)
      || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setDevice(isIos ? 'ios' : /Android/i.test(userAgent) ? 'android' : null);
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallPrompt(null);
  };

  if (!device || installed) return null;

  return (
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: 'rgba(0, 0, 0, 0.06)',
      borderRadius: 16,
      backgroundColor: '#FFFFFF',
      ...(Platform.OS === 'web' ? ({ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)' } as any) : {}),
    }}>
      <FesteventLogo size={42} borderRadius={10} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#1D1D1F', fontSize: 13.5, fontWeight: '600' }} numberOfLines={1}>
          Add {appName} to Home Screen
        </Text>
        {device === 'ios' ? (
          <Text style={{ color: '#6E6E73', fontSize: 12, lineHeight: 17, marginTop: 2 }}>
            In Safari, tap Share, then “Add to Home Screen”.
          </Text>
        ) : (
          <Text style={{ color: '#6E6E73', fontSize: 12, lineHeight: 17, marginTop: 2 }}>
            {installPrompt ? 'Install for quick access from your Home Screen.' : 'Open the browser menu and choose “Install app”.'}
          </Text>
        )}
      </View>
      {device === 'ios' ? (
        <Share size={19} color="#007AFF" />
      ) : installPrompt ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => { void install(); }}
          style={{ minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: '#007AFF', paddingHorizontal: 14 }}
        >
          <Download size={14} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' }}>Install</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
