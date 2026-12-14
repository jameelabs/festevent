import { coreColor } from '@/constants/coreTheme';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { apiClient } from '../../../core/config/apiClient';
import { Key, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react-native';
import { Card, CardContent } from '../../../components/ui/shadcn/card';
import { Button } from '../../../components/ui/shadcn/button';
import { Input } from '../../../components/ui/shadcn/input';
import { Label } from '../../../components/ui/shadcn/label';

type Provider = 'gemini' | 'openai' | 'anthropic';

interface TenantApiKey {
  id: string;
  tenant_id: string | null;
  provider: Provider;
  label: string | null;
  masked_key: string;
  is_active: boolean;
  created_at: string;
}

export default function ApiKeysSettingsScreen() {
  const [apiKeys, setApiKeys] = useState<TenantApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState('');
  const [keyLabel, setKeyLabel] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<Provider>('gemini');
  const [isAdding, setIsAdding] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchApiKeys = useCallback(async () => {
    setLoading(true);
    const { data, error } = await apiClient.ai.listKeys();
    if (error) {
      setFeedback({ type: 'error', message: error.message || 'Could not load workspace API keys.' });
      setApiKeys([]);
    } else {
      setApiKeys((data || []) as TenantApiKey[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchApiKeys();
  }, [fetchApiKeys]);

  const handleAddKey = async () => {
    setFeedback(null);
    if (!newKey.trim()) {
      setFeedback({ type: 'error', message: 'Please paste your API key before saving.' });
      return;
    }

    setIsAdding(true);
    const { error } = await apiClient.ai.addKey({
      provider: selectedProvider,
      apiKey: newKey.trim(),
      label: keyLabel.trim() || undefined,
    });

    if (error) {
      setFeedback({ type: 'error', message: error.message || 'Could not save API key.' });
    } else {
      setNewKey('');
      setKeyLabel('');
      setFeedback({
        type: 'success',
        message: `${selectedProvider.toUpperCase()} key saved and encrypted for this workspace.`,
      });
      await fetchApiKeys();
    }
    setIsAdding(false);
  };

  const toggleStatus = async (id: string, currentStatus: boolean) => {
    setFeedback(null);
    const { error } = await apiClient.ai.updateKey(id, { is_active: !currentStatus });
    if (error) {
      setFeedback({ type: 'error', message: error.message || 'Could not update key status.' });
    } else {
      await fetchApiKeys();
    }
  };

  const confirmDeleteKey = async (id: string) => {
    setFeedback(null);
    const { error } = await apiClient.ai.deleteKey(id);
    setPendingDeleteId(null);
    if (error) {
      setFeedback({ type: 'error', message: error.message || 'Could not delete API key.' });
    } else {
      setFeedback({ type: 'success', message: 'API key removed from your workspace.' });
      await fetchApiKeys();
    }
  };

  return (
    <ScrollView className="flex-1 bg-ssf-bg py-6 px-4">
      <View className="mb-6">
        <Text className="text-3xl font-poppins-black text-ui-text">Workspace AI Keys</Text>
        <Text className="text-sm font-poppins text-ui-text-muted mt-1">
          Attach your own API key to enable AI assistants for this tenant workspace.
        </Text>
      </View>

      <Card className="mb-5">
        <CardContent className="p-4 flex-row items-start gap-3">
          <ShieldCheck size={20} color={coreColor('#0F766E', 'primaryText')} />
          <View className="flex-1">
            <Text className="font-poppins-bold text-ui-text text-sm">Bring Your Own Key (BYOK)</Text>
            <Text className="font-poppins text-ui-text-muted text-xs mt-1 leading-5">
              Festevent does not bill or share a platform AI key. Your key is encrypted server-side,
              scoped strictly to your workspace, and never returned in full to browsers.
            </Text>
          </View>
        </CardContent>
      </Card>

      {feedback && (
        <Card className="mb-5">
          <CardContent className="p-3.5 flex-row items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} color={coreColor('#15803D', 'text')} />
            ) : (
              <AlertCircle size={18} color={coreColor('#B91C1C', 'text')} />
            )}
            <Text className="flex-1 font-poppins text-sm text-ui-text">{feedback.message}</Text>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardContent className="p-4">
          <Text className="font-poppins-bold text-ui-text text-base mb-4">Attach API Key</Text>

          <Label className="mb-2">AI Provider</Label>
          <View className="flex-row flex-wrap gap-2 mb-4">
            {(['gemini', 'openai', 'anthropic'] as Provider[]).map((provider) => (
              <Button
                key={provider}
                variant={selectedProvider === provider ? 'default' : 'outline'}
                size="sm"
                onPress={() => setSelectedProvider(provider)}
              >
                {provider}
              </Button>
            ))}
          </View>

          <View className="mb-4">
            <Label>Label (optional)</Label>
            <Input placeholder="e.g. Festival Main Key" value={keyLabel} onChangeText={setKeyLabel} />
          </View>

          <View className="mb-4">
            <Label>API Key</Label>
            <Input
              placeholder={`Paste your ${selectedProvider.toUpperCase()} API key`}
              value={newKey}
              onChangeText={setNewKey}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <Button onPress={handleAddKey} disabled={isAdding}>
            {isAdding ? 'Encrypting & Saving...' : 'Save Workspace Key'}
          </Button>
        </CardContent>
      </Card>

      <Text className="font-poppins-bold text-ui-text text-lg mb-3">Connected Keys</Text>
      {loading ? (
        <ActivityIndicator color={coreColor('#0F766E', 'primaryText')} style={{ marginTop: 40 }} />
      ) : apiKeys.length === 0 ? (
        <Card>
          <CardContent className="p-6 items-center">
            <Key size={36} color={coreColor('#CBD5E1', 'text')} />
            <Text className="font-poppins-bold text-ui-text mt-3 text-center">
              AI features are currently off for this workspace
            </Text>
            <Text className="font-poppins text-ui-text-muted mt-1 text-xs text-center">
              Attach your own Gemini, OpenAI, or Anthropic API key above to activate AI chat for your
              admin and public festival portal.
            </Text>
          </CardContent>
        </Card>
      ) : (
        apiKeys.map((key) => (
          <Card key={key.id} className="mb-3">
            <CardContent className="p-4 flex-row flex-wrap items-center justify-between gap-3">
              <View className="flex-1 min-w-[180px] pr-2">
                <View className="flex-row items-center flex-wrap gap-2 mb-1">
                  <Text className="font-poppins-bold text-ui-text text-base capitalize">
                    {key.label ? `${key.label} (${key.provider})` : key.provider}
                  </Text>
                  <View
                    className={`px-2 py-0.5 rounded ${
                      key.is_active ? 'bg-core-success-soft-green-100' : 'bg-ui-muted'
                    }`}
                  >
                    <Text
                      className={`font-poppins-bold text-[10px] ${
                        key.is_active ? 'text-core-success-green-700' : 'text-ui-text-muted'
                      }`}
                    >
                      {key.is_active ? 'ACTIVE' : 'PAUSED'}
                    </Text>
                  </View>
                </View>
                <Text className="font-poppins text-ui-text-muted text-xs" numberOfLines={1}>
                  {key.masked_key}
                </Text>
              </View>

              <View className="flex-row items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => toggleStatus(key.id, key.is_active)}
                >
                  {key.is_active ? 'Pause' : 'Activate'}
                </Button>
                {pendingDeleteId === key.id ? (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      onPress={() => confirmDeleteKey(key.id)}
                    >
                      Confirm
                    </Button>
                    <Button variant="ghost" size="sm" onPress={() => setPendingDeleteId(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" onPress={() => setPendingDeleteId(key.id)}>
                    Remove
                  </Button>
                )}
              </View>
            </CardContent>
          </Card>
        ))
      )}
    </ScrollView>
  );
}
