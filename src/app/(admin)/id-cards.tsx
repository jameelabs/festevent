import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Switch,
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
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Palette,
  Plus,
  Printer,
  QrCode,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { ColorPickerCircle } from '@/components/ui/ColorPickerCircle';
import { PrintStudioHeader } from '@/components/studio/PrintStudioHeader';
import { CanvaDocumentDesk } from '@/components/studio/CanvaDocumentDesk';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import {
  buildIdCardsPrintHtml,
  buildVerifyUrl,
  downloadHtmlDocument,
  printHtmlDocument,
  sanitizeSafeImageSrc,
  type IdCardLayoutStyle,
  type IdCardRecord,
} from '@/services/credentialPrintService';

type InspectorTab = 'design' | 'passes' | 'staff';

const ROLE_ACCENTS: Record<string, string> = {
  Participant: '#0B70B8',
  'Team Leader': '#047857',
  Judge: '#7C3AED',
  Volunteer: '#D97706',
};

const LAYOUT_PRESETS: { id: IdCardLayoutStyle; label: string; meta: string }[] = [
  { id: 'classic_band', label: 'Classic Band', meta: '2 × 4 A4 grid' },
  { id: 'lanyard_portrait', label: 'Lanyard Portrait', meta: '3 × 3 A4 grid' },
  { id: 'minimal_split', label: 'Minimal Split', meta: 'Clean editorial' },
];

export default function IdCardGeneratorScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 1040;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading: festLoading } = useActiveFestival();

  const festivalTitle =
    festival?.custom_name?.trim() ||
    (festival as any)?.name?.trim() ||
    `Festival ${festival?.festival_year || ''}`.trim() ||
    'Festevent';

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('design');
  const [layout, setLayout] = useState<IdCardLayoutStyle>('classic_band');
  const [headerColorOverride, setHeaderColorOverride] = useState<string>('');
  const [surfaceColor, setSurfaceColor] = useState('#FFFFFF');
  const [textColor, setTextColor] = useState('#0F172A');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(true);
  const [showCategory, setShowCategory] = useState(true);
  const [showRoleBadge, setShowRoleBadge] = useState(true);
  const [zoom, setZoom] = useState(1);

  const [search, setSearch] = useState('');
  const [subtitle, setSubtitle] = useState('OFFICIAL FESTIVAL ID');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [customCards, setCustomCards] = useState<IdCardRecord[]>([]);
  const [staffName, setStaffName] = useState('');
  const [staffOrg, setStaffOrg] = useState('');
  const [staffRole, setStaffRole] = useState<'Volunteer' | 'Judge' | 'Team Leader'>('Volunteer');
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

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

  const sampleCard = useMemo<IdCardRecord>(
    () => ({
      id: 'SAMPLE-PASS',
      fullName: 'Ameen Rahman',
      codeNumber: 'HS-104',
      roleLabel: 'Participant',
      organisationName: 'Malappuram East Unit',
      categoryCode: 'HS',
      accentColor: ROLE_ACCENTS.Participant,
    }),
    [],
  );

  const activeCard = previewCard ?? sampleCard;

  const resolvedHeaderColor =
    headerColorOverride.trim() || activeCard.accentColor || ROLE_ACCENTS.Participant;

  const addStaffCard = () => {
    if (!staffName.trim()) return;
    const newCard: IdCardRecord = {
      id: `pass-${Date.now()}`,
      fullName: staffName.trim(),
      codeNumber: `${staffRole.slice(0, 3).toUpperCase()}-${String(customCards.length + 1).padStart(3, '0')}`,
      roleLabel: staffRole,
      organisationName: staffOrg.trim() || festivalTitle || 'Organizing Committee',
      categoryCode: '',
      accentColor: ROLE_ACCENTS[staffRole] || '#0B70B8',
    };
    setCustomCards((prev) => [newCard, ...prev]);
    setSelectedId(newCard.id);
    setStaffName('');
    setStaffOrg('');
    setNotice(`Added ${staffRole} pass for ${newCard.fullName}.`);
  };

  const buildDocumentHtml = (cardsToRender: IdCardRecord[]) =>
    buildIdCardsPrintHtml(cardsToRender, {
      festivalName: festivalTitle,
      subtitle,
      layout,
      headerColor: headerColorOverride.trim() || undefined,
      surfaceColor,
      textColor,
      backgroundImageUrl,
      showQr,
      showCategory,
      showRoleBadge,
    });

  const handlePrint = async (cardsToPrint: IdCardRecord[]) => {
    if (!festival || cardsToPrint.length === 0) return;
    setPrinting(true);
    setNotice(null);
    try {
      const html = buildDocumentHtml(cardsToPrint);
      await printHtmlDocument(html);
      setNotice(`Prepared ${cardsToPrint.length} ID ${cardsToPrint.length === 1 ? 'card' : 'cards'} on A4 print grid.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to open print preview.');
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadHtml = (cardsToSave: IdCardRecord[]) => {
    if (!festival || cardsToSave.length === 0) return;
    const html = buildDocumentHtml(cardsToSave);
    const slug =
      cardsToSave.length === 1
        ? `id-card-${cardsToSave[0].fullName}`
        : `${festivalTitle}-id-cards-${cardsToSave.length}`;
    downloadHtmlDocument(html, slug);
    setNotice(`Downloaded print-ready ID card sheet for ${cardsToSave.length} pass(es).`);
  };

  const handlePickBackgroundWeb = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setNotice('Please choose a background image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeSafeImageSrc(dataUrl);
      if (!safe) {
        setNotice('Unsupported image format. Please select a PNG, JPG, or WebP image.');
        return;
      }
      setBackgroundImageUrl(safe);
      setNotice('Applied custom background texture to ID cards.');
    };
    reader.readAsDataURL(file);
  };

  if (festLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-ssf-bg">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      <PrintStudioHeader
        activeSection="id-cards"
        title="ID Card Designer"
        subtitle="Printable A4 Badge & Lanyard Studio"
        festivalName={festivalTitle}
        rightActions={
          <>
            {Platform.OS === 'web' && (
              <TouchableOpacity
                disabled={filteredCards.length === 0}
                onPress={() => handleDownloadHtml(filteredCards)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  backgroundColor: '#FFFFFF',
                  opacity: filteredCards.length === 0 ? 0.5 : 1,
                }}
              >
                <Download size={14} color="#0F172A" />
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                  Save HTML ({filteredCards.length})
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              disabled={printing || filteredCards.length === 0}
              onPress={() => void handlePrint(filteredCards)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 8,
                backgroundColor: '#0F172A',
                opacity: printing || filteredCards.length === 0 ? 0.5 : 1,
              }}
            >
              <Printer size={14} color="#FFFFFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                {printing ? 'Preparing…' : `Print A4 Sheet (${filteredCards.length})`}
              </Text>
            </TouchableOpacity>
          </>
        }
      />

      {Platform.OS === 'web' && (
        <input
          ref={bgFileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handlePickBackgroundWeb}
          style={{ display: 'none' }}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: isWide ? 20 : 14,
          paddingBottom: 64,
          maxWidth: 1440,
          width: '100%',
          alignSelf: 'center',
          gap: 14,
        }}
      >
        {notice && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: '#A7F3D0',
              backgroundColor: '#ECFDF5',
            }}
          >
            <CheckCircle2 size={16} color="#047857" />
            <Text style={{ flex: 1, fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#065F46' }}>
              {notice}
            </Text>
          </View>
        )}

        {/* Canva-Style Split Studio */}
        <View style={{ flexDirection: isWide ? 'row' : 'column', alignItems: 'stretch', gap: 16 }}>
          {/* Left Inspector Panel */}
          <View
            style={{
              width: isWide ? 360 : '100%',
              backgroundColor: '#FFFFFF',
              borderRadius: 14,
              borderWidth: 1,
              borderColor: '#E2E8F0',
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                borderBottomWidth: 1,
                borderBottomColor: '#E2E8F0',
                backgroundColor: '#F8FAFC',
                padding: 6,
                gap: 4,
              }}
            >
              {(
                [
                  { id: 'design', label: 'Design', Icon: Palette },
                  { id: 'passes', label: `Passes (${filteredCards.length})`, Icon: Users },
                  { id: 'staff', label: 'Add Pass', Icon: UserPlus },
                ] as const
              ).map((tab) => {
                const active = inspectorTab === tab.id;
                const Icon = tab.Icon;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setInspectorTab(tab.id)}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                      paddingVertical: 8,
                      paddingHorizontal: 6,
                      borderRadius: 8,
                      backgroundColor: active ? '#FFFFFF' : 'transparent',
                      borderWidth: active ? 1 : 0,
                      borderColor: '#E2E8F0',
                    }}
                  >
                    <Icon size={13} color={active ? '#0F172A' : '#64748B'} />
                    <Text
                      style={{
                        fontFamily: active ? 'Outfit_600SemiBold' : 'Outfit_500Medium',
                        fontSize: 11,
                        color: active ? '#0F172A' : '#64748B',
                      }}
                      numberOfLines={1}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ padding: 16, gap: 16 }}>
              {inspectorTab === 'design' && (
                <>
                  {/* Card Layout Selector */}
                  <View style={{ gap: 8 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Card Layout
                    </Text>
                    <View style={{ gap: 6 }}>
                      {LAYOUT_PRESETS.map((preset) => {
                        const active = layout === preset.id;
                        return (
                          <Pressable
                            key={preset.id}
                            onPress={() => setLayout(preset.id)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingHorizontal: 12,
                              paddingVertical: 10,
                              borderRadius: 9,
                              borderWidth: active ? 1.5 : 1,
                              borderColor: active ? '#0F172A' : '#E2E8F0',
                              backgroundColor: active ? '#F8FAFC' : '#FFFFFF',
                            }}
                          >
                            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                              {preset.label}
                            </Text>
                            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B' }}>
                              {preset.meta}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Pass Header Subtitle */}
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Pass Header Subtitle
                    </Text>
                    <TextInput
                      value={subtitle}
                      onChangeText={setSubtitle}
                      style={{
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        backgroundColor: '#F8FAFC',
                        fontFamily: 'Outfit_500Medium',
                        fontSize: 12,
                        color: '#0F172A',
                      }}
                    />
                  </View>

                  {/* Colors with Circular Pickers */}
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Colors
                      </Text>
                      {headerColorOverride ? (
                        <TouchableOpacity onPress={() => setHeaderColorOverride('')}>
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: ui.colors.primary }}>
                            Use Role Colors
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {[
                      {
                        label: 'Header Accent',
                        value: resolvedHeaderColor,
                        onChange: setHeaderColorOverride,
                      },
                      { label: 'Card Surface', value: surfaceColor, onChange: setSurfaceColor },
                      { label: 'Text Ink', value: textColor, onChange: setTextColor },
                    ].map((row) => (
                      <View
                        key={row.label}
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
                      >
                        <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#475569' }}>
                          {row.label}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <ColorPickerCircle
                            value={row.value}
                            onChange={row.onChange}
                            accessibilityLabel={`Pick ${row.label} color`}
                          />
                          <TextInput
                            value={row.value}
                            onChangeText={row.onChange}
                            autoCapitalize="characters"
                            style={{
                              width: 88,
                              paddingHorizontal: 8,
                              paddingVertical: 5,
                              borderRadius: 7,
                              borderWidth: 1,
                              borderColor: '#CBD5E1',
                              backgroundColor: '#F8FAFC',
                              fontFamily: 'Outfit_500Medium',
                              fontSize: 12,
                              color: '#0F172A',
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Background Texture */}
                  {Platform.OS === 'web' && (
                    <View style={{ gap: 8 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Card Background Texture
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={() => bgFileInputRef.current?.click()}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingVertical: 9,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: '#CBD5E1',
                            backgroundColor: '#F8FAFC',
                          }}
                        >
                          <ImageIcon size={14} color="#334155" />
                          <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#334155' }}>
                            {backgroundImageUrl ? 'Replace Image' : 'Upload Texture'}
                          </Text>
                        </TouchableOpacity>
                        {backgroundImageUrl && (
                          <TouchableOpacity
                            accessibilityLabel="Remove background texture"
                            onPress={() => setBackgroundImageUrl(null)}
                            style={{
                              paddingHorizontal: 11,
                              borderRadius: 8,
                              borderWidth: 1,
                              borderColor: '#FECACA',
                              backgroundColor: '#FEF2F2',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Trash2 size={14} color="#DC2626" />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Elements Toggles */}
                  <View style={{ gap: 10 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Visible Elements
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#475569' }}>
                        Verification QR Code
                      </Text>
                      <Switch value={showQr} onValueChange={setShowQr} />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#475569' }}>
                        Category Label
                      </Text>
                      <Switch value={showCategory} onValueChange={setShowCategory} />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#475569' }}>
                        Role Label
                      </Text>
                      <Switch value={showRoleBadge} onValueChange={setShowRoleBadge} />
                    </View>
                  </View>
                </>
              )}

              {inspectorTab === 'passes' && (
                <View style={{ gap: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: '#CBD5E1',
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      backgroundColor: '#F8FAFC',
                    }}
                  >
                    <Search size={14} color="#64748B" />
                    <TextInput
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search participant, chest no, team…"
                      placeholderTextColor="#94A3B8"
                      style={{
                        marginLeft: 8,
                        flex: 1,
                        fontFamily: 'Outfit_400Regular',
                        fontSize: 12,
                        color: '#0F172A',
                      }}
                    />
                  </View>

                  {participantsQuery.isLoading ? (
                    <ActivityIndicator style={{ marginVertical: 20 }} />
                  ) : (
                    <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 6 }}>
                      {filteredCards.slice(0, 60).map((card) => {
                        const isCustom = card.id.startsWith('pass-');
                        const active = previewCard?.id === card.id;
                        return (
                          <View
                            key={card.id}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              padding: 10,
                              borderRadius: 9,
                              borderWidth: 1,
                              borderColor: active ? '#0F172A' : '#E2E8F0',
                              backgroundColor: active ? '#F8FAFC' : '#FFFFFF',
                            }}
                          >
                            <TouchableOpacity
                              onPress={() => setSelectedId(card.id)}
                              style={{ flex: 1, minWidth: 0 }}
                            >
                              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }} numberOfLines={1}>
                                {card.fullName}
                              </Text>
                              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B', marginTop: 2 }} numberOfLines={1}>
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
                                style={{
                                  marginLeft: 8,
                                  padding: 6,
                                  borderRadius: 7,
                                  borderWidth: 1,
                                  borderColor: '#FECACA',
                                  backgroundColor: '#FEF2F2',
                                }}
                              >
                                <Trash2 size={13} color={ui.colors.destructive} />
                              </TouchableOpacity>
                            )}
                          </View>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              )}

              {inspectorTab === 'staff' && (
                <View style={{ gap: 12 }}>
                  <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: '#0F172A' }}>
                    Create Official / Jury / Volunteer Pass
                  </Text>
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#475569' }}>Full Name</Text>
                    <TextInput
                      value={staffName}
                      onChangeText={setStaffName}
                      placeholder="e.g. Dr. Ananya Menon"
                      placeholderTextColor="#94A3B8"
                      style={{
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        backgroundColor: '#F8FAFC',
                        fontFamily: 'Outfit_500Medium',
                        fontSize: 12,
                        color: '#0F172A',
                      }}
                    />
                  </View>
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#475569' }}>
                      Department / Committee
                    </Text>
                    <TextInput
                      value={staffOrg}
                      onChangeText={setStaffOrg}
                      placeholder="e.g. Stage 1 Jury / Media Team"
                      placeholderTextColor="#94A3B8"
                      style={{
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        backgroundColor: '#F8FAFC',
                        fontFamily: 'Outfit_500Medium',
                        fontSize: 12,
                        color: '#0F172A',
                      }}
                    />
                  </View>
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 11, color: '#475569' }}>Role</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {(['Volunteer', 'Judge', 'Team Leader'] as const).map((role) => (
                        <Pressable
                          key={role}
                          onPress={() => setStaffRole(role)}
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: staffRole === role ? ROLE_ACCENTS[role] : '#E2E8F0',
                            backgroundColor: staffRole === role ? ROLE_ACCENTS[role] : '#FFFFFF',
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'Outfit_600SemiBold',
                              fontSize: 11,
                              color: staffRole === role ? '#FFFFFF' : '#334155',
                            }}
                          >
                            {role}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={addStaffCard}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 10,
                      borderRadius: 9,
                      backgroundColor: '#047857',
                    }}
                  >
                    <Plus size={15} color="#FFFFFF" />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                      Add Official Pass
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>

          {/* Center Canva Document Desk */}
          <CanvaDocumentDesk
            zoom={zoom}
            onChangeZoom={setZoom}
            paperLabel={
              layout === 'lanyard_portrait'
                ? 'Lanyard Portrait · 3 × 3 A4 Print Sheet'
                : layout === 'minimal_split'
                ? 'Minimalist Credential · 2 × 4 A4 Print Sheet'
                : 'Classic Badge · 2 × 4 A4 Print Sheet'
            }
            footerActions={
              previewCard ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {!previewCard.id.startsWith('pass-') && (
                      <TouchableOpacity
                        onPress={() =>
                          router.push(`/verify?type=id_card&id=${encodeURIComponent(previewCard.id)}` as any)
                        }
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: '#CBD5E1',
                          backgroundColor: '#FFFFFF',
                        }}
                      >
                        <QrCode size={14} color={ui.colors.primary} />
                        <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                          Test QR Verify
                        </Text>
                        <ExternalLink size={12} color="#64748B" />
                      </TouchableOpacity>
                    )}
                    {Platform.OS === 'web' && (
                      <TouchableOpacity
                        onPress={() => handleDownloadHtml([previewCard])}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: '#CBD5E1',
                          backgroundColor: '#FFFFFF',
                        }}
                      >
                        <Download size={14} color="#334155" />
                        <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#334155' }}>
                          Download Current
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <TouchableOpacity
                    disabled={printing}
                    onPress={() => void handlePrint([previewCard])}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 8,
                      backgroundColor: '#047857',
                      opacity: printing ? 0.55 : 1,
                    }}
                  >
                    <Printer size={14} color="#FFFFFF" />
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                      Print This ID Card
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#64748B' }}>
                  Sample Preview — import participants or create an official pass in Add Pass to print real ID cards.
                </Text>
              )
            }
          >
            {layout === 'lanyard_portrait' ? (
              <View
                style={{
                  width: '100%',
                  maxWidth: 300,
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  overflow: 'hidden',
                  backgroundColor: surfaceColor,
                  position: 'relative',
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: '0 20px 44px rgba(15, 23, 42, 0.14)' } as any)
                    : {}),
                }}
              >
                {backgroundImageUrl ? (
                  <Image
                    source={{ uri: backgroundImageUrl }}
                    resizeMode="cover"
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.14 }}
                  />
                ) : null}
                <View style={{ backgroundColor: resolvedHeaderColor, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 18, alignItems: 'center' }}>
                  <View style={{ width: 42, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)', marginBottom: 10 }} />
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 16, color: '#FFFFFF', textAlign: 'center' }}>
                    {festivalTitle}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase', color: 'rgba(255,255,255,0.88)', marginTop: 2 }}>
                    {subtitle}
                  </Text>
                </View>
                <View style={{ padding: 20, alignItems: 'center', gap: 6 }}>
                  {(showRoleBadge || (showCategory && activeCard.categoryCode)) && (
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: resolvedHeaderColor, letterSpacing: 0.8, textTransform: 'uppercase' }}>
                      {[
                        showRoleBadge ? activeCard.roleLabel : null,
                        showCategory && activeCard.categoryCode ? activeCard.categoryCode.toUpperCase() : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  )}
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 21, color: textColor, textAlign: 'center', marginTop: 2 }}>
                    {activeCard.fullName}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#475569', textAlign: 'center' }}>
                    {activeCard.organisationName}
                  </Text>
                  <View
                    style={{
                      marginTop: 8,
                      paddingHorizontal: 18,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: '#F8FAFC',
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.2, color: '#64748B' }}>
                      CHEST / PASS NO
                    </Text>
                    <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 22, color: textColor }}>
                      {activeCard.codeNumber}
                    </Text>
                  </View>
                  {showQr && (
                    <View style={{ marginTop: 10, padding: 6, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' }}>
                      <QRCode value={buildVerifyUrl('id_card', activeCard.id)} size={82} />
                    </View>
                  )}
                </View>
              </View>
            ) : layout === 'minimal_split' ? (
              <View
                style={{
                  width: '100%',
                  maxWidth: 420,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  overflow: 'hidden',
                  backgroundColor: surfaceColor,
                  position: 'relative',
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: '0 20px 44px rgba(15, 23, 42, 0.14)' } as any)
                    : {}),
                }}
              >
                {backgroundImageUrl ? (
                  <Image
                    source={{ uri: backgroundImageUrl }}
                    resizeMode="cover"
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.14 }}
                  />
                ) : null}
                <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase', color: resolvedHeaderColor }}>
                      {subtitle}
                    </Text>
                    <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 17, color: textColor, marginTop: 2 }}>
                      {festivalTitle}
                    </Text>
                  </View>
                  {showCategory && activeCard.categoryCode ? (
                    <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 12, color: '#047857' }}>
                      {activeCard.categoryCode.toUpperCase()}
                    </Text>
                  ) : null}
                </View>
                <View style={{ height: 3, backgroundColor: resolvedHeaderColor }} />
                <View style={{ padding: 20 }}>
                  {showRoleBadge && (
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', color: '#64748B' }}>
                      {activeCard.roleLabel}
                    </Text>
                  )}
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 22, color: textColor, marginTop: 3 }}>
                    {activeCard.fullName}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: '#475569', marginTop: 2 }}>
                    {activeCard.organisationName}
                  </Text>
                  <View style={{ marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#E2E8F0', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                    <View>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.2, color: '#64748B' }}>
                        CHEST / PASS NO
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 24, color: textColor }}>
                        {activeCard.codeNumber}
                      </Text>
                    </View>
                    {showQr && (
                      <View style={{ padding: 5, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' }}>
                        <QRCode value={buildVerifyUrl('id_card', activeCard.id)} size={72} />
                      </View>
                    )}
                  </View>
                </View>
              </View>
            ) : (
              <View
                style={{
                  width: '100%',
                  maxWidth: 420,
                  borderRadius: 16,
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  overflow: 'hidden',
                  backgroundColor: surfaceColor,
                  position: 'relative',
                  ...(Platform.OS === 'web'
                    ? ({ boxShadow: '0 20px 44px rgba(15, 23, 42, 0.14)' } as any)
                    : {}),
                }}
              >
                {backgroundImageUrl ? (
                  <Image
                    source={{ uri: backgroundImageUrl }}
                    resizeMode="cover"
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.14 }}
                  />
                ) : null}
                <View style={{ backgroundColor: resolvedHeaderColor, padding: 18 }}>
                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 17, color: '#FFFFFF' }}>
                    {festivalTitle}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase', color: 'rgba(255,255,255,0.86)', marginTop: 2 }}>
                    {subtitle}
                  </Text>
                </View>
                <View style={{ padding: 20 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    {showRoleBadge ? (
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: resolvedHeaderColor }}>
                        {activeCard.roleLabel}
                      </Text>
                    ) : <View />}
                    {showCategory && activeCard.categoryCode ? (
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 11, color: '#047857' }}>
                        {activeCard.categoryCode.toUpperCase()}
                      </Text>
                    ) : null}
                  </View>

                  <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 22, color: textColor, marginTop: 8 }}>
                    {activeCard.fullName}
                  </Text>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: '#475569', marginTop: 2 }}>
                    {activeCard.organisationName}
                  </Text>

                  <View style={{ marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: '#CBD5E1', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                    <View>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.2, color: '#64748B' }}>
                        CHEST / PASS NO
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 25, color: textColor }}>
                        {activeCard.codeNumber}
                      </Text>
                    </View>
                    {showQr && (
                      <View style={{ padding: 5, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' }}>
                        <QRCode value={buildVerifyUrl('id_card', activeCard.id)} size={74} />
                      </View>
                    )}
                  </View>
                </View>
              </View>
            )}
          </CanvaDocumentDesk>
        </View>
      </ScrollView>
    </View>
  );
}
