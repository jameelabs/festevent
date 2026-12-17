import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { apiClient } from '@/core/config/apiClient';
import { ui } from '@/constants/designSystem';
import { formatOrdinalRank } from '@/services/credentialPrintService';

interface VerifiedResult {
  verified: boolean;
  type: 'certificate' | 'id_card';
  code: string;
  participant_name: string | null;
  chest_number: string | null;
  category_code: string | null;
  organisation_name: string | null;
  festival_name: string | null;
  item_name: string | null;
  rank: number | null;
  grade: string | null;
  points_awarded: number | null;
  published_at: string | null;
}

export default function PublicQrVerificationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string; id?: string }>();
  const initialType: 'certificate' | 'id_card' = params.type === 'id_card' ? 'id_card' : 'certificate';
  const initialId = typeof params.id === 'string' ? params.id : '';

  const [lookupType, setLookupType] = useState<'certificate' | 'id_card'>(initialType);
  const [lookupId, setLookupId] = useState(initialId);
  const [submitted, setSubmitted] = useState<{ type: 'certificate' | 'id_card'; id: string }>({
    type: initialType,
    id: initialId,
  });

  const verifyQuery = useQuery({
    queryKey: ['public-verify-qr', submitted.type, submitted.id],
    enabled: submitted.id.trim().length > 0,
    queryFn: async () => {
      const { data, error } = await apiClient.rpc('verify_credential_qr', {
        p_type: submitted.type,
        p_id: submitted.id.trim(),
      });
      if (error) throw new Error(error.message);
      return data as VerifiedResult;
    },
  });

  const result = verifyQuery.data;

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: 20,
        paddingVertical: 40,
        maxWidth: 640,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <View className="mb-6 items-center">
        <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl bg-core-success-soft-emerald-50">
          <ShieldCheck size={28} color="#047857" />
        </View>
        <Text className="text-center font-poppins-bold text-xl sm:text-2xl text-ssf-text">Official Credential Verification</Text>
        <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
          Scan any Festevent Certificate or ID Card QR code to confirm live authenticity directly from festival records.
        </Text>
      </View>

      {/* Manual lookup card */}
      <View className="mb-5 rounded-2xl border border-ssf-border bg-core-surface-white p-4 sm:p-5">
        <View className="mb-3 flex-row gap-2">
          {(
            [
              { id: 'certificate', label: 'Certificate' },
              { id: 'id_card', label: 'ID Card' },
            ] as const
          ).map((tab) => (
            <Pressable
              key={tab.id}
              onPress={() => setLookupType(tab.id)}
              className={`min-h-[42px] flex-1 items-center justify-center rounded-xl border py-2 ${
                lookupType === tab.id ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50' : 'border-ssf-border bg-ssf-bg'
              }`}
            >
              <Text className="font-poppins-bold text-xs text-ssf-text">{tab.label}</Text>
            </Pressable>
          ))}
        </View>
        <View className="flex-col sm:flex-row gap-2">
          <TextInput
            value={lookupId}
            onChangeText={setLookupId}
            placeholder="Paste Certificate or Participant ID"
            placeholderTextColor={ui.colors.textMuted}
            autoCapitalize="none"
            className="min-h-[44px] flex-1 rounded-xl border border-ssf-border bg-ssf-bg px-3.5 py-2.5 font-poppins text-base sm:text-xs text-ssf-text"
          />
          <Pressable
            onPress={() => setSubmitted({ type: lookupType, id: lookupId.trim() })}
            className="min-h-[44px] items-center justify-center rounded-xl bg-core-success-emerald-700 px-5 py-2.5"
          >
            <Text className="font-poppins-bold text-xs text-white">Verify</Text>
          </Pressable>
        </View>
      </View>

      {/* Result Card */}
      {verifyQuery.isLoading ? (
        <View className="items-center rounded-2xl border border-ssf-border bg-core-surface-white p-10">
          <ActivityIndicator />
          <Text className="mt-2 font-poppins text-xs text-ssf-text-muted">Checking official festival registry…</Text>
        </View>
      ) : result ? (
        result.verified ? (
          <View className="rounded-2xl border border-core-success-soft-emerald-300 bg-core-surface-white p-6">
            <View className="mb-4 flex-row items-center gap-2.5 rounded-xl bg-core-success-soft-emerald-50 p-3.5">
              <CheckCircle2 size={22} color="#047857" />
              <View className="flex-1">
                <Text className="font-poppins-bold text-sm text-core-success-emerald-800">
                  Verified Authentic {result.type === 'id_card' ? 'ID Card' : 'Certificate'}
                </Text>
                <Text className="font-poppins text-[11px] text-core-success-emerald-800">
                  Verification Code: {result.code}
                </Text>
              </View>
            </View>

            <View className="gap-3">
              <Row label="Festival" value={result.festival_name || 'Festevent'} />
              <Row label="Recipient" value={result.participant_name || '—'} strong />
              {result.chest_number ? <Row label="Chest / Pass No." value={result.chest_number} /> : null}
              {result.organisation_name ? <Row label="Team / Unit" value={result.organisation_name} /> : null}
              {result.category_code ? <Row label="Category" value={result.category_code.toUpperCase()} /> : null}
              {result.item_name ? <Row label="Programme" value={result.item_name} /> : null}
              {result.rank ? <Row label="Position" value={formatOrdinalRank(result.rank)} strong /> : null}
              {result.grade ? <Row label="Grade" value={result.grade} strong /> : null}
            </View>
          </View>
        ) : (
          <View className="items-center rounded-2xl border border-core-danger-red-200 bg-core-surface-white p-8">
            <ShieldAlert size={34} color={ui.colors.destructive} />
            <Text className="mt-3 font-poppins-bold text-base text-core-danger-red-700">
              Credential Not Found
            </Text>
            <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
              No published certificate or registered participant matched this QR code. Please double-check the code or contact the festival office.
            </Text>
          </View>
        )
      ) : (
        <View className="items-center rounded-2xl border border-dashed border-ssf-border bg-core-surface-white p-8">
          <Award size={26} color={ui.colors.textMuted} />
          <Text className="mt-2 font-poppins text-xs text-ssf-text-muted">
            Enter a credential ID above or scan a Festevent QR code to verify.
          </Text>
        </View>
      )}

      <Pressable
        onPress={() => router.push('/' as any)}
        className="mt-6 self-center rounded-xl border border-ssf-border bg-core-surface-white px-4 py-2"
      >
        <Text className="font-poppins-bold text-xs text-ssf-text">Return to Festevent Home</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-b border-ssf-border pb-2">
      <Text className="font-poppins text-xs text-ssf-text-muted shrink-0">{label}</Text>
      <Text className={`flex-1 text-right ${strong ? 'font-poppins-bold text-sm' : 'font-poppins text-xs'} text-ssf-text`}>
        {value}
      </Text>
    </View>
  );
}
