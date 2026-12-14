import { coreColor } from '@/constants/coreTheme';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { apiClient } from '../../../core/config/apiClient';
import { useAuthStore } from '../../../core/store/authStore';
import { Key, Trash2 } from 'lucide-react-native';
import { Card, CardContent } from '../../../components/ui/shadcn/card';
import { Button } from '../../../components/ui/shadcn/button';
import { Input } from '../../../components/ui/shadcn/input';
import { Label } from '../../../components/ui/shadcn/label';

export default function ApiKeysSettingsScreen() {
  const tenantId = useAuthStore((state) => state.tenant_id);
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const fetchKeyStatus = useCallback(async () => {
    if (!tenantId) {
      setLoading(false);
      setConfigured(false);
      return;
    }

    setLoading(true);
    const { data, error } = await apiClient.functions.invoke<{ configured: boolean }>('tenant-ai', {
      body: { operation: 'key-status', tenantId },
    });
    if (error) {
      Alert.alert('Unable to load AI settings', error.message);
    } else {
      setConfigured(data?.configured === true);
    }
    setLoading(false);
  }, [tenantId]);

  useEffect(() => {
    void fetchKeyStatus();
  }, [fetchKeyStatus]);

  const saveKey = async () => {
    if (!tenantId) {
      Alert.alert('Tenant required', 'Sign in to a tenant admin account to configure its AI service.');
      return;
    }
    if (!newKey.trim()) {
      Alert.alert('API key required', 'Enter a Gemini API key to continue.');
      return;
    }

    setIsSaving(true);
    const { error } = await apiClient.functions.invoke('tenant-ai', {
      body: { operation: 'save-key', tenantId, apiKey: newKey.trim() },
    });
    if (error) {
      Alert.alert('Unable to save AI key', error.message);
    } else {
      setNewKey('');
      setConfigured(true);
      Alert.alert('Saved', 'This tenant’s Gemini key is encrypted and stored securely.');
    }
    setIsSaving(false);
  };

  const deleteKey = () => {
    Alert.alert('Remove Gemini key', 'AI features for this tenant will stop until a new key is added.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await apiClient.functions.invoke('tenant-ai', {
            body: { operation: 'delete-key', tenantId },
          });
          if (error) {
            Alert.alert('Unable to remove AI key', error.message);
          } else {
            setConfigured(false);
          }
        },
      },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-ssf-bg py-6 px-4">
      <View className="mb-6">
        <Text className="text-3xl font-poppins-black text-ui-text">AI Service</Text>
        <Text className="text-sm font-poppins text-ui-text-muted mt-1">
          Configure the Gemini API key for this tenant’s AI features.
        </Text>
      </View>

      <Card className="mb-6">
        <CardContent className="p-4">
          <Text className="font-poppins-bold text-ui-text text-base mb-2">Gemini API key</Text>
          <Text className="font-poppins text-ui-text-muted text-sm mb-4">
            Your key is encrypted before it is stored and is never sent to the browser after saving.
          </Text>
          <Label className="mb-2">API key</Label>
          <Input
            placeholder={configured ? 'Enter a new key to replace the saved key' : 'Paste your Gemini API key'}
            value={newKey}
            onChangeText={setNewKey}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button className="mt-4" onPress={saveKey} disabled={isSaving || !tenantId}>
            {isSaving ? 'Saving...' : configured ? 'Replace key' : 'Save key'}
          </Button>
          {!tenantId ? (
            <Text className="font-poppins text-ui-text-muted text-xs mt-3">
              A tenant admin session is required to manage a tenant key.
            </Text>
          ) : null}
        </CardContent>
      </Card>

      <Text className="font-poppins-bold text-ui-text text-lg mb-3">Tenant configuration</Text>
      {loading ? (
        <ActivityIndicator color={coreColor('#0F766E', 'primaryText')} style={{ marginTop: 24 }} />
      ) : (
        <Card>
          <CardContent className="p-4 flex-row items-center justify-between">
            <View className="flex-row items-center flex-1 pr-3">
              <Key size={22} color={coreColor('#0F766E', 'primaryText')} />
              <View className="ml-3 flex-1">
                <Text className="font-poppins-bold text-ui-text">Gemini</Text>
                <Text className="font-poppins text-ui-text-muted text-xs mt-1">
                  {configured ? 'Configured for this tenant' : 'No tenant key configured'}
                </Text>
              </View>
            </View>
            {configured ? (
              <Button variant="ghost" size="sm" onPress={deleteKey}>
                <Trash2 size={16} color={coreColor('#B91C1C', 'danger')} />
                <Text className="ml-1 text-core-danger-red-700">Remove</Text>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      )}
    </ScrollView>
  );
}
