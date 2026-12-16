import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import {
  Award,
  CheckCircle2,
  ExternalLink,
  Printer,
  QrCode,
  Search,
  Sparkles,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfCard } from '@/components/ui/SsfCard';
import { SsfButton } from '@/components/ui/SsfButton';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import {
  buildCertificatePrintHtml,
  buildVerifyUrl,
  formatOrdinalRank,
  printHtmlDocument,
  type CertificateRecord,
  type CertificateTemplateId,
} from '@/services/credentialPrintService';

const TEMPLATES: { id: CertificateTemplateId; label: string; accent: string }[] = [
  { id: 'classic_gold', label: 'Classic Gold', accent: '#B4832C' },
  { id: 'modern_emerald', label: 'Modern Emerald', accent: '#047857' },
  { id: 'minimal_slate', label: 'Minimal Slate', accent: '#0B70B8' },
];

export default function QrCertificatesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 980;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading: festLoading } = useActiveFestival();

  const [mode, setMode] = useState<'achievement' | 'participation'>('achievement');
  const [template, setTemplate] = useState<CertificateTemplateId>('classic_gold');
  const [subtitle, setSubtitle] = useState('OFFICIAL FESTIVAL CERTIFICATE');
  const [signatoryLeft, setSignatoryLeft] = useState('Festival Director');
  const [signatoryRight, setSignatoryRight] = useState('General Convener');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const winnersQuery = useQuery({
    queryKey: ['qr-certs', 'winners', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: async () => {
      const { data, error } = await apiClient
        .from('vw_public_results')
        .select('*')
        .eq('festival_id', festival!.id)
        .order('rank')
        .limit(300)
        .returns<any[]>();
      if (error) return [];
      return (data ?? []).map(
        (row): CertificateRecord => ({
          id: String(row.result_id || row.id),
          participantName: String(row.participant_name || row.organisation_name || 'Winner'),
          chestNumber: String(row.chest_number || ''),
          organisationName: String(row.organisation_name || 'Independent'),
          categoryCode: String(row.participant_category_code || ''),
          itemName: String(row.item_name || 'Competition'),
          awardKind: 'achievement',
          rank: row.rank !== null && row.rank !== undefined ? Number(row.rank) : null,
          grade: row.grade ? String(row.grade) : null,
          points: row.points_awarded !== null && row.points_awarded !== undefined ? Number(row.points_awarded) : null,
        }),
      );
    },
  });

  const participantsQuery = useQuery({
    queryKey: ['qr-certs', 'participants', tenantId, festival?.id],
    enabled: !!festival?.id,
    queryFn: async () => {
      const { data, error } = await apiClient
        .from('participants')
        .select('id, name, chest_number, category_code, org_name')
        .eq('festival_id', festival!.id)
        .order('chest_number')
        .limit(400)
        .returns<any[]>();
      if (error) return [];
      return (data ?? []).map(
        (row): CertificateRecord => ({
          id: String(row.id),
          participantName: String(row.name || 'Participant'),
          chestNumber: String(row.chest_number || ''),
          organisationName: String(row.org_name || 'Independent'),
          categoryCode: String(row.category_code || ''),
          itemName: festival?.name || 'Festival Participation',
          awardKind: 'participation',
        }),
      );
    },
  });

  const sourceRecords = useMemo(
    () => (mode === 'achievement' ? winnersQuery.data ?? [] : participantsQuery.data ?? []),
    [mode, winnersQuery.data, participantsQuery.data],
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sourceRecords;
    return sourceRecords.filter((rec) =>
      [rec.participantName, rec.chestNumber, rec.organisationName, rec.itemName, rec.categoryCode]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [sourceRecords, search]);

  const previewRecord = useMemo(
    () => filteredRecords.find((r) => r.id === selectedId) ?? filteredRecords[0] ?? null,
    [filteredRecords, selectedId],
  );

  const handlePrint = async (recordsToPrint: CertificateRecord[]) => {
    if (!festival || recordsToPrint.length === 0) return;
    setPrinting(true);
    setNotice(null);
    try {
      const html = buildCertificatePrintHtml(recordsToPrint, {
        festivalName: festival.name,
        subtitle,
        template,
        signatoryLeft,
        signatoryRight,
        issueDate: new Date().toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      });
      await printHtmlDocument(html);
      setNotice(`Prepared ${recordsToPrint.length} QR ${recordsToPrint.length === 1 ? 'certificate' : 'certificates'} for printing / PDF save.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to open print preview.');
    } finally {
      setPrinting(false);
    }
  };

  if (festLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-ssf-bg"
      contentContainerStyle={{
        padding: isWide ? 28 : 16,
        paddingBottom: 96,
        maxWidth: 1180,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      {/* Header */}
      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <View className="flex-row items-center gap-2">
            <Award size={22} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-2xl text-ssf-text">QR Certificate Generator</Text>
          </View>
          <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
            Generate printable PDF/HTML winner and participation certificates with scannable verification QR codes.
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <SsfButton
            label={printing ? 'Preparing…' : `Print All Filtered (${filteredRecords.length})`}
            onPress={() => void handlePrint(filteredRecords)}
            disabled={printing || filteredRecords.length === 0}
          />
        </View>
      </View>

      {notice && (
        <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 p-3">
          <CheckCircle2 size={16} color="#047857" />
          <Text className="flex-1 font-poppins text-xs text-core-success-emerald-800">{notice}</Text>
        </View>
      )}

      {/* Controls */}
      <SsfCard className="mb-5 p-4">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          {/* Mode toggle */}
          <View className="flex-row flex-wrap gap-1 rounded-xl border border-ssf-border bg-ssf-bg p-1">
            <Pressable
              onPress={() => setMode('achievement')}
              className={`rounded-lg px-3 py-1.5 ${mode === 'achievement' ? 'bg-core-surface-white' : ''}`}
            >
              <Text className="font-poppins-bold text-xs text-ssf-text">
                Published Winners ({winnersQuery.data?.length ?? 0})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('participation')}
              className={`rounded-lg px-3 py-1.5 ${mode === 'participation' ? 'bg-core-surface-white' : ''}`}
            >
              <Text className="font-poppins-bold text-xs text-ssf-text">
                Participation ({participantsQuery.data?.length ?? 0})
              </Text>
            </Pressable>
          </View>

          {/* Template Picker */}
          <View className="flex-row flex-wrap items-center gap-2">
            {TEMPLATES.map((t) => (
              <Pressable
                key={t.id}
                onPress={() => setTemplate(t.id)}
                className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
                  template === t.id ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50' : 'border-ssf-border bg-core-surface-white'
                }`}
              >
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.accent }} />
                <Text className="font-poppins-bold text-xs text-ssf-text">{t.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View className={`mt-4 ${isWide ? 'flex-row gap-3' : 'gap-2.5'}`}>
          <View className="flex-1">
            <Text className="mb-1 font-poppins-bold text-[11px] text-ssf-text-muted">Certificate Subtitle</Text>
            <TextInput
              value={subtitle}
              onChangeText={setSubtitle}
              className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 font-poppins-bold text-[11px] text-ssf-text-muted">Left Signatory</Text>
            <TextInput
              value={signatoryLeft}
              onChangeText={setSignatoryLeft}
              className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 font-poppins-bold text-[11px] text-ssf-text-muted">Right Signatory</Text>
            <TextInput
              value={signatoryRight}
              onChangeText={setSignatoryRight}
              className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
            />
          </View>
        </View>
      </SsfCard>

      {/* Main Split: Recipients List + Live QR Certificate Preview */}
      <View className={isWide ? 'flex-row items-start gap-5' : 'gap-5'}>
        <View className={isWide ? 'w-[360px]' : 'w-full'}>
          <SsfCard className="p-4">
            <View className="mb-3 flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2">
              <Search size={15} color={ui.colors.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search recipient, chest no, team, item…"
                placeholderTextColor={ui.colors.textMuted}
                className="ml-2 flex-1 font-poppins text-xs text-ssf-text"
              />
            </View>

            {winnersQuery.isLoading || participantsQuery.isLoading ? (
              <ActivityIndicator />
            ) : filteredRecords.length === 0 ? (
              <View className="items-center py-8">
                <Sparkles size={22} color={ui.colors.textMuted} />
                <Text className="mt-2 text-center font-poppins text-xs text-ssf-text-muted">
                  {mode === 'achievement'
                    ? 'No published results yet. Switch to Participation tab or publish results first.'
                    : 'No participants found for this festival.'}
                </Text>
              </View>
            ) : (
              <View className="gap-2">
                {filteredRecords.slice(0, 40).map((rec) => {
                  const active = previewRecord?.id === rec.id;
                  return (
                    <TouchableOpacity
                      key={rec.id}
                      onPress={() => setSelectedId(rec.id)}
                      className={`rounded-xl border p-3 ${
                        active ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50' : 'border-ssf-border bg-core-surface-white'
                      }`}
                    >
                      <Text className="font-poppins-bold text-xs text-ssf-text">{rec.participantName}</Text>
                      <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted">
                        {rec.itemName} · {rec.organisationName}
                        {rec.rank ? ` · ${formatOrdinalRank(rec.rank)}` : ''}
                        {rec.grade ? ` · ${rec.grade}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </SsfCard>
        </View>

        {/* Live Certificate Preview */}
        <View className="flex-1">
          {previewRecord && festival ? (
            <SsfCard className="p-6">
              <View
                style={{
                  borderWidth: 4,
                  borderColor: TEMPLATES.find((t) => t.id === template)?.accent || '#B4832C',
                  borderRadius: 16,
                  padding: 24,
                  backgroundColor: '#FFFDF8',
                }}
              >
                <Text className="text-center font-poppins-bold text-[11px] uppercase tracking-widest text-ssf-text-muted">
                  {subtitle}
                </Text>
                <Text className="mt-1 text-center font-poppins-bold text-2xl text-ssf-text">
                  {festival.name}
                </Text>
                <View className="my-2 self-center rounded-full bg-slate-900 px-4 py-1">
                  <Text className="font-poppins-bold text-[10px] tracking-widest text-white">
                    {previewRecord.awardKind === 'achievement'
                      ? 'CERTIFICATE OF ACHIEVEMENT'
                      : 'CERTIFICATE OF PARTICIPATION'}
                  </Text>
                </View>

                <Text className="mt-4 text-center font-poppins text-xs text-ssf-text-muted">
                  Proudly presented to
                </Text>
                <Text className="mt-1 text-center font-poppins-bold text-2xl text-ssf-text">
                  {previewRecord.participantName}
                </Text>
                <Text className="mt-1 text-center font-poppins text-xs text-ssf-text-muted">
                  {previewRecord.chestNumber ? `Chest #${previewRecord.chestNumber} · ` : ''}
                  {previewRecord.organisationName}
                </Text>
                <Text className="mt-3 text-center font-poppins text-sm text-ssf-text">
                  {previewRecord.itemName}
                  {previewRecord.rank ? ` — ${formatOrdinalRank(previewRecord.rank)}` : ''}
                  {previewRecord.grade ? ` (Grade ${previewRecord.grade})` : ''}
                </Text>

                <View className="mt-6 flex-row items-end justify-between border-t border-ssf-border pt-4">
                  <View className="items-center">
                    <Text className="font-poppins-bold text-xs text-ssf-text">{signatoryLeft}</Text>
                    <Text className="font-poppins text-[10px] text-ssf-text-muted">Authorized Signature</Text>
                  </View>

                  <View className="items-center">
                    <QRCode value={buildVerifyUrl('certificate', previewRecord.id)} size={72} />
                    <Text className="mt-1 font-poppins-bold text-[9px] text-ssf-text-muted">
                      CERT-{previewRecord.id.slice(0, 8).toUpperCase()}
                    </Text>
                  </View>

                  <View className="items-center">
                    <Text className="font-poppins-bold text-xs text-ssf-text">{signatoryRight}</Text>
                    <Text className="font-poppins text-[10px] text-ssf-text-muted">Authorized Signature</Text>
                  </View>
                </View>
              </View>

              <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2">
                <TouchableOpacity
                  onPress={() =>
                    router.push(`/verify?type=certificate&id=${encodeURIComponent(previewRecord.id)}` as any)
                  }
                  className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
                >
                  <QrCode size={15} color={ui.colors.primary} />
                  <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">Open QR Verify Page</Text>
                  <ExternalLink size={13} color={ui.colors.textMuted} style={{ marginLeft: 5 }} />
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={printing}
                  onPress={() => void handlePrint([previewRecord])}
                  className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
                >
                  <Printer size={15} color="#FFFFFF" />
                  <Text className="ml-1.5 font-poppins-bold text-xs text-white">Print This Certificate</Text>
                </TouchableOpacity>
              </View>
            </SsfCard>
          ) : (
            <SsfCard className="items-center p-10">
              <Award size={30} color={ui.colors.textMuted} />
              <Text className="mt-2 font-poppins-bold text-sm text-ssf-text">Select a recipient to preview</Text>
            </SsfCard>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
