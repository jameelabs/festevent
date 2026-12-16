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
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  IdCard,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfCard } from '@/components/ui/SsfCard';
import { SsfButton } from '@/components/ui/SsfButton';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import {
  buildIdCardsPrintHtml,
  buildVerifyUrl,
  printHtmlDocument,
  type IdCardRecord,
} from '@/services/credentialPrintService';

const ROLE_ACCENTS: Record<string, string> = {
  Participant: '#0B70B8',
  'Team Leader': '#047857',
  Judge: '#7C3AED',
  Volunteer: '#D97706',
};

export default function IdCardGeneratorScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 980;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading: festLoading } = useActiveFestival();

  const [search, setSearch] = useState('');
  const [subtitle, setSubtitle] = useState('OFFICIAL FESTIVAL ID');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customCards, setCustomCards] = useState<IdCardRecord[]>([]);
  const [staffName, setStaffName] = useState('');
  const [staffOrg, setStaffOrg] = useState('');
  const [staffRole, setStaffRole] = useState<'Volunteer' | 'Judge' | 'Team Leader'>('Volunteer');
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const participantsQuery = useQuery({
    queryKey: ['id-cards', 'participants', tenantId, festival?.id],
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
        (row): IdCardRecord => ({
          id: String(row.id),
          fullName: String(row.name || 'Participant'),
          codeNumber: String(row.chest_number || String(row.id).slice(0, 6).toUpperCase()),
          roleLabel: 'Participant',
          organisationName: String(row.org_name || 'Independent'),
          categoryCode: String(row.category_code || ''),
          accentColor: ROLE_ACCENTS.Participant,
        }),
      );
    },
  });

  const allCards = useMemo(
    () => [...customCards, ...(participantsQuery.data ?? [])],
    [customCards, participantsQuery.data],
  );

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allCards;
    return allCards.filter((card) =>
      [card.fullName, card.codeNumber, card.organisationName, card.categoryCode, card.roleLabel]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [allCards, search]);

  const previewCard = useMemo(
    () => filteredCards.find((c) => c.id === selectedId) ?? filteredCards[0] ?? null,
    [filteredCards, selectedId],
  );

  const addStaffCard = () => {
    if (!staffName.trim()) return;
    const newCard: IdCardRecord = {
      id: `pass-${Date.now()}`,
      fullName: staffName.trim(),
      codeNumber: `${staffRole.slice(0, 3).toUpperCase()}-${String(customCards.length + 1).padStart(3, '0')}`,
      roleLabel: staffRole,
      organisationName: staffOrg.trim() || festival?.name || 'Organizing Committee',
      categoryCode: '',
      accentColor: ROLE_ACCENTS[staffRole] || '#0B70B8',
    };
    setCustomCards((prev) => [newCard, ...prev]);
    setSelectedId(newCard.id);
    setStaffName('');
    setStaffOrg('');
  };

  const handlePrint = async (cardsToPrint: IdCardRecord[]) => {
    if (!festival || cardsToPrint.length === 0) return;
    setPrinting(true);
    setNotice(null);
    try {
      const html = buildIdCardsPrintHtml(cardsToPrint, {
        festivalName: festival.name,
        subtitle,
      });
      await printHtmlDocument(html);
      setNotice(`Prepared ${cardsToPrint.length} ID ${cardsToPrint.length === 1 ? 'card' : 'cards'} on A4 print grid.`);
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
      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <View className="flex-row items-center gap-2">
            <IdCard size={22} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-2xl text-ssf-text">ID Card Generator</Text>
          </View>
          <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
            Generate printable A4 ID cards with scannable QR verification badges for participants, team leaders, judges, and volunteers.
          </Text>
        </View>
        <SsfButton
          label={printing ? 'Preparing…' : `Print All Filtered (${filteredCards.length})`}
          onPress={() => void handlePrint(filteredCards)}
          disabled={printing || filteredCards.length === 0}
        />
      </View>

      {notice && (
        <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 p-3">
          <CheckCircle2 size={16} color="#047857" />
          <Text className="flex-1 font-poppins text-xs text-core-success-emerald-800">{notice}</Text>
        </View>
      )}

      {/* Quick Volunteer / Judge / Team Pass Creator */}
      <SsfCard className="mb-5 p-4">
        <Text className="mb-2 font-poppins-bold text-sm text-ssf-text">Add Volunteer, Judge, or Official Pass</Text>
        <View className={isWide ? 'flex-row items-end gap-3' : 'gap-2.5'}>
          <View className="flex-1">
            <Text className="mb-1 font-poppins text-[11px] text-ssf-text-muted">Full Name</Text>
            <TextInput
              value={staffName}
              onChangeText={setStaffName}
              placeholder="e.g. Dr. Ananya Menon"
              placeholderTextColor={ui.colors.textMuted}
              className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
            />
          </View>
          <View className="flex-1">
            <Text className="mb-1 font-poppins text-[11px] text-ssf-text-muted">Department / Committee</Text>
            <TextInput
              value={staffOrg}
              onChangeText={setStaffOrg}
              placeholder="e.g. Stage 1 Jury / Media Team"
              placeholderTextColor={ui.colors.textMuted}
              className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
            />
          </View>
          <View className="flex-row flex-wrap gap-1.5">
            {(['Volunteer', 'Judge', 'Team Leader'] as const).map((role) => (
              <Pressable
                key={role}
                onPress={() => setStaffRole(role)}
                className={`rounded-xl border px-3 py-2 ${
                  staffRole === role ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50' : 'border-ssf-border bg-core-surface-white'
                }`}
              >
                <Text className="font-poppins-bold text-xs text-ssf-text">{role}</Text>
              </Pressable>
            ))}
          </View>
          <TouchableOpacity
            onPress={addStaffCard}
            className="flex-row items-center justify-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
          >
            <Plus size={15} color="#FFFFFF" />
            <Text className="ml-1 font-poppins-bold text-xs text-white">Add Pass</Text>
          </TouchableOpacity>
        </View>
      </SsfCard>

      <View className={isWide ? 'flex-row items-start gap-5' : 'gap-5'}>
        <View className={isWide ? 'w-[360px]' : 'w-full'}>
          <SsfCard className="p-4">
            <View className="mb-3 flex-row items-center rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2">
              <Search size={15} color={ui.colors.textMuted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search participant, chest no, team…"
                placeholderTextColor={ui.colors.textMuted}
                className="ml-2 flex-1 font-poppins text-xs text-ssf-text"
              />
            </View>
            <View className="mb-3">
              <Text className="mb-1 font-poppins text-[11px] text-ssf-text-muted">Pass Header Subtitle</Text>
              <TextInput
                value={subtitle}
                onChangeText={setSubtitle}
                className="rounded-xl border border-ssf-border bg-ssf-bg px-3 py-2 font-poppins text-xs text-ssf-text"
              />
            </View>
            {participantsQuery.isLoading ? (
              <ActivityIndicator />
            ) : (
              <View className="gap-2">
                {filteredCards.slice(0, 40).map((card) => {
                  const isCustom = card.id.startsWith('pass-');
                  return (
                    <View
                      key={card.id}
                      className={`flex-row items-center rounded-xl border p-3 ${
                        previewCard?.id === card.id
                          ? 'border-core-success-emerald-700 bg-core-success-soft-emerald-50'
                          : 'border-ssf-border bg-core-surface-white'
                      }`}
                    >
                      <TouchableOpacity
                        onPress={() => setSelectedId(card.id)}
                        className="flex-1"
                        style={{ minWidth: 0 }}
                      >
                        <Text className="font-poppins-bold text-xs text-ssf-text" numberOfLines={1}>{card.fullName}</Text>
                        <Text className="mt-0.5 font-poppins text-[11px] text-ssf-text-muted" numberOfLines={1}>
                          {card.roleLabel} · #{card.codeNumber} · {card.organisationName}
                        </Text>
                      </TouchableOpacity>
                      {isCustom && (
                        <TouchableOpacity
                          onPress={() => {
                            setCustomCards((prev) => prev.filter((c) => c.id !== card.id));
                            if (selectedId === card.id) setSelectedId(null);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete pass for ${card.fullName}`}
                          className="ml-2 rounded-lg border border-core-danger-red-200 bg-core-danger-red-50 p-1.5"
                        >
                          <Trash2 size={14} color={ui.colors.destructive} />
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </SsfCard>
        </View>

        <View className="flex-1">
          {previewCard && festival ? (
            <SsfCard className="items-center p-6">
              <View
                style={{
                  width: '100%',
                  maxWidth: 380,
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  overflow: 'hidden',
                  backgroundColor: '#FFFFFF',
                }}
              >
                <View style={{ backgroundColor: previewCard.accentColor || '#0B70B8', padding: 16 }}>
                  <Text className="font-poppins-bold text-base text-white">{festival.name}</Text>
                  <Text className="font-poppins text-[10px] uppercase tracking-widest text-white/80">
                    {subtitle}
                  </Text>
                </View>

                <View className="p-5">
                  <View className="flex-row items-center justify-between">
                    <View className="rounded-full bg-slate-100 px-3 py-1">
                      <Text className="font-poppins-bold text-[10px] uppercase text-slate-900">
                        {previewCard.roleLabel}
                      </Text>
                    </View>
                    {previewCard.categoryCode ? (
                      <View className="rounded-md bg-emerald-50 px-2.5 py-1">
                        <Text className="font-poppins-bold text-[10px] text-emerald-800">
                          {previewCard.categoryCode.toUpperCase()}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text className="mt-3 font-poppins-bold text-xl text-slate-900">{previewCard.fullName}</Text>
                  <Text className="mt-0.5 font-poppins text-xs text-slate-600">{previewCard.organisationName}</Text>

                  <View className="mt-5 flex-row items-end justify-between border-t border-dashed border-slate-300 pt-4">
                    <View>
                      <Text className="font-poppins-bold text-[9px] uppercase tracking-wider text-slate-500">
                        CHEST / PASS NO
                      </Text>
                      <Text className="font-poppins-bold text-2xl text-slate-900">{previewCard.codeNumber}</Text>
                    </View>
                    <QRCode value={buildVerifyUrl('id_card', previewCard.id)} size={72} />
                  </View>
                </View>
              </View>

              <View className="mt-5 flex-row flex-wrap gap-2">
                {!previewCard.id.startsWith('pass-') && (
                  <TouchableOpacity
                    onPress={() =>
                      router.push(`/verify?type=id_card&id=${encodeURIComponent(previewCard.id)}` as any)
                    }
                    className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
                  >
                    <QrCode size={15} color={ui.colors.primary} />
                    <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">Test QR Verify</Text>
                    <ExternalLink size={13} color={ui.colors.textMuted} style={{ marginLeft: 5 }} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  disabled={printing}
                  onPress={() => void handlePrint([previewCard])}
                  className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-4 py-2.5"
                >
                  <Printer size={15} color="#FFFFFF" />
                  <Text className="ml-1.5 font-poppins-bold text-xs text-white">Print This ID Card</Text>
                </TouchableOpacity>
              </View>
            </SsfCard>
          ) : (
            <SsfCard className="items-center p-10">
              <BadgeCheck size={30} color={ui.colors.textMuted} />
              <Text className="mt-2 font-poppins-bold text-sm text-ssf-text">No ID cards to preview</Text>
            </SsfCard>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
