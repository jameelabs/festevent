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
  Printer,
  QrCode,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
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
  buildCertificatePrintHtml,
  buildVerifyUrl,
  downloadHtmlDocument,
  formatOrdinalRank,
  printHtmlDocument,
  sanitizeSafeImageSrc,
  type CertificateBorderStyle,
  type CertificateFontStyle,
  type CertificateRecord,
  type CertificateTemplateId,
} from '@/services/credentialPrintService';

type InspectorTab = 'design' | 'text' | 'elements' | 'recipients';

const CERTIFICATE_PRESETS: {
  id: string;
  template: CertificateTemplateId;
  label: string;
  accent: string;
  surface: string;
  text: string;
  borderStyle: CertificateBorderStyle;
  fontStyle: CertificateFontStyle;
}[] = [
  {
    id: 'classic_gold',
    template: 'classic_gold',
    label: 'Classic Gold',
    accent: '#B4832C',
    surface: '#FFFDF7',
    text: '#1F2937',
    borderStyle: 'double',
    fontStyle: 'classic',
  },
  {
    id: 'modern_emerald',
    template: 'modern_emerald',
    label: 'Modern Emerald',
    accent: '#047857',
    surface: '#F4FBF8',
    text: '#0F172A',
    borderStyle: 'solid',
    fontStyle: 'modern',
  },
  {
    id: 'minimal_slate',
    template: 'minimal_slate',
    label: 'Minimal Slate',
    accent: '#0B70B8',
    surface: '#FFFFFF',
    text: '#0F172A',
    borderStyle: 'minimal',
    fontStyle: 'modern',
  },
  {
    id: 'royal_editorial',
    template: 'classic_gold',
    label: 'Royal Editorial',
    accent: '#4338CA',
    surface: '#F8FAFC',
    text: '#0F172A',
    borderStyle: 'double',
    fontStyle: 'editorial',
  },
];

const BORDER_OPTIONS: { id: CertificateBorderStyle; label: string }[] = [
  { id: 'double', label: 'Double' },
  { id: 'solid', label: 'Solid' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'none', label: 'Clean' },
];

const FONT_OPTIONS: { id: CertificateFontStyle; label: string }[] = [
  { id: 'classic', label: 'Classic Serif' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'modern', label: 'Modern Sans' },
];

export default function QrCertificatesScreen() {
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
  const [mode, setMode] = useState<'achievement' | 'participation'>('achievement');
  const [template, setTemplate] = useState<CertificateTemplateId>('classic_gold');
  const [accentColor, setAccentColor] = useState('#B4832C');
  const [surfaceColor, setSurfaceColor] = useState('#FFFDF7');
  const [textColor, setTextColor] = useState('#1F2937');
  const [borderStyle, setBorderStyle] = useState<CertificateBorderStyle>('double');
  const [fontStyle, setFontStyle] = useState<CertificateFontStyle>('classic');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(true);
  const [showSeal, setShowSeal] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const [zoom, setZoom] = useState(1);

  const [subtitle, setSubtitle] = useState('OFFICIAL FESTIVAL CERTIFICATE');
  const [certificateHeading, setCertificateHeading] = useState('');
  const [signatoryLeft, setSignatoryLeft] = useState('Festival Director');
  const [signatoryRight, setSignatoryRight] = useState('General Convener');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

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
          itemName: festivalTitle,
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

  const sampleRecord = useMemo<CertificateRecord>(
    () => ({
      id: 'SAMPLE01',
      participantName: 'Ameen Rahman',
      chestNumber: 'HS-104',
      organisationName: 'Malappuram East Unit',
      categoryCode: 'HS',
      itemName: mode === 'winners' ? 'Mappilappattu (Boys)' : festivalTitle,
      rank: mode === 'winners' ? 1 : null,
      grade: mode === 'winners' ? 'A' : null,
      awardKind: mode === 'winners' ? 'achievement' : 'participation',
    }),
    [mode, festivalTitle],
  );

  const activePreview = previewRecord ?? sampleRecord;
  const isSamplePreview = !previewRecord;

  const issueDateLabel = useMemo(
    () =>
      new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    [],
  );

  const applyPreset = (preset: (typeof CERTIFICATE_PRESETS)[number]) => {
    setTemplate(preset.template);
    setAccentColor(preset.accent);
    setSurfaceColor(preset.surface);
    setTextColor(preset.text);
    setBorderStyle(preset.borderStyle);
    setFontStyle(preset.fontStyle);
  };

  const buildDocumentHtml = (recordsToRender: CertificateRecord[]) =>
    buildCertificatePrintHtml(recordsToRender, {
      festivalName: festivalTitle,
      subtitle,
      template,
      signatoryLeft,
      signatoryRight,
      issueDate: issueDateLabel,
      accentColor,
      surfaceColor,
      textColor,
      borderStyle,
      fontStyle,
      backgroundImageUrl,
      showQr,
      showSeal,
      showDate,
      certificateHeading: certificateHeading.trim() || undefined,
    });

  const handlePrint = async (recordsToPrint: CertificateRecord[]) => {
    if (!festival || recordsToPrint.length === 0) return;
    setPrinting(true);
    setNotice(null);
    try {
      const html = buildDocumentHtml(recordsToPrint);
      await printHtmlDocument(html);
      setNotice(
        `Prepared ${recordsToPrint.length} QR ${recordsToPrint.length === 1 ? 'certificate' : 'certificates'} for printing / PDF save.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to open print preview.');
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadHtml = (recordsToSave: CertificateRecord[]) => {
    if (!festival || recordsToSave.length === 0) return;
    const html = buildDocumentHtml(recordsToSave);
    const slug =
      recordsToSave.length === 1
        ? `certificate-${recordsToSave[0].participantName}`
        : `${festivalTitle}-certificates-${recordsToSave.length}`;
    downloadHtmlDocument(html, slug);
    setNotice(`Downloaded print-ready certificate file for ${recordsToSave.length} recipient(s).`);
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
      setNotice('Applied custom background artwork to the certificate canvas.');
    };
    reader.readAsDataURL(file);
  };

  const previewHeading =
    certificateHeading.trim() ||
    (previewRecord?.awardKind === 'participation'
      ? 'CERTIFICATE OF PARTICIPATION'
      : 'CERTIFICATE OF ACHIEVEMENT');

  const previewFontFamily =
    fontStyle === 'classic'
      ? Platform.OS === 'web'
        ? 'Georgia, "Times New Roman", serif'
        : undefined
      : fontStyle === 'editorial'
      ? Platform.OS === 'web'
        ? '"Palatino Linotype", Georgia, serif'
        : undefined
      : 'Outfit_700Bold';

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
        activeSection="certificates"
        title="Certificate Designer"
        subtitle="A4 Landscape Document Studio"
        festivalName={festivalTitle}
        rightActions={
          <>
            {Platform.OS === 'web' && (
              <TouchableOpacity
                disabled={filteredRecords.length === 0}
                onPress={() => handleDownloadHtml(filteredRecords)}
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
                  opacity: filteredRecords.length === 0 ? 0.5 : 1,
                }}
              >
                <Download size={14} color="#0F172A" />
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                  Save HTML ({filteredRecords.length})
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              disabled={printing || filteredRecords.length === 0}
              onPress={() => void handlePrint(filteredRecords)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 8,
                backgroundColor: '#0F172A',
                opacity: printing || filteredRecords.length === 0 ? 0.5 : 1,
              }}
            >
              <Printer size={14} color="#FFFFFF" />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#FFFFFF' }}>
                {printing ? 'Preparing…' : `Print / PDF (${filteredRecords.length})`}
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

        {/* Canva-Style Split Studio: Left Inspector Rail + Center Document Desk */}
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
            {/* Tool Switcher Tabs */}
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
                  { id: 'text', label: 'Text', Icon: Type },
                  { id: 'elements', label: 'Elements', Icon: SlidersHorizontal },
                  { id: 'recipients', label: `List (${filteredRecords.length})`, Icon: Users },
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
                  {/* Style Presets */}
                  <View style={{ gap: 8 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Document Presets
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {CERTIFICATE_PRESETS.map((preset) => {
                        const isSelected =
                          accentColor.toLowerCase() === preset.accent.toLowerCase() &&
                          surfaceColor.toLowerCase() === preset.surface.toLowerCase() &&
                          borderStyle === preset.borderStyle;
                        return (
                          <Pressable
                            key={preset.id}
                            onPress={() => applyPreset(preset)}
                            style={{
                              width: '48%',
                              padding: 10,
                              borderRadius: 10,
                              borderWidth: isSelected ? 1.5 : 1,
                              borderColor: isSelected ? '#0F172A' : '#E2E8F0',
                              backgroundColor: preset.surface,
                              gap: 6,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View
                                style={{
                                  width: 14,
                                  height: 14,
                                  borderRadius: 7,
                                  backgroundColor: preset.accent,
                                }}
                              />
                              <Text
                                style={{
                                  fontFamily: 'Outfit_600SemiBold',
                                  fontSize: 12,
                                  color: preset.text,
                                }}
                                numberOfLines={1}
                              >
                                {preset.label}
                              </Text>
                            </View>
                            <View
                              style={{
                                height: 3,
                                borderRadius: 2,
                                backgroundColor: preset.accent,
                                opacity: 0.75,
                              }}
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* Custom Colors with Small Circular Color Pickers */}
                  <View style={{ gap: 10 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Colors
                    </Text>
                    {[
                      { label: 'Accent & Border', value: accentColor, onChange: setAccentColor },
                      { label: 'Paper Surface', value: surfaceColor, onChange: setSurfaceColor },
                      { label: 'Ink / Text', value: textColor, onChange: setTextColor },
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

                  {/* Frame Border */}
                  <View style={{ gap: 8 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Border Frame
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {BORDER_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.id}
                          onPress={() => setBorderStyle(opt.id)}
                          style={{
                            flex: 1,
                            paddingVertical: 7,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: borderStyle === opt.id ? '#0F172A' : '#E2E8F0',
                            backgroundColor: borderStyle === opt.id ? '#0F172A' : '#FFFFFF',
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'Outfit_600SemiBold',
                              fontSize: 11,
                              color: borderStyle === opt.id ? '#FFFFFF' : '#334155',
                            }}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Font Pairing */}
                  <View style={{ gap: 8 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                      Typography
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {FONT_OPTIONS.map((opt) => (
                        <Pressable
                          key={opt.id}
                          onPress={() => setFontStyle(opt.id)}
                          style={{
                            flex: 1,
                            paddingVertical: 7,
                            borderRadius: 8,
                            borderWidth: 1,
                            borderColor: fontStyle === opt.id ? '#0F172A' : '#E2E8F0',
                            backgroundColor: fontStyle === opt.id ? '#0F172A' : '#FFFFFF',
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'Outfit_600SemiBold',
                              fontSize: 11,
                              color: fontStyle === opt.id ? '#FFFFFF' : '#334155',
                            }}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {/* Background Image Upload */}
                  {Platform.OS === 'web' && (
                    <View style={{ gap: 8 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Background Artwork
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
                            {backgroundImageUrl ? 'Replace Image' : 'Upload Artwork'}
                          </Text>
                        </TouchableOpacity>
                        {backgroundImageUrl && (
                          <TouchableOpacity
                            accessibilityLabel="Remove background artwork"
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
                </>
              )}

              {inspectorTab === 'text' && (
                <View style={{ gap: 12 }}>
                  <View style={{ gap: 5 }}>
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#475569' }}>
                      Certificate Kicker / Subtitle
                    </Text>
                    <TextInput
                      value={subtitle}
                      onChangeText={setSubtitle}
                      placeholder="OFFICIAL FESTIVAL CERTIFICATE"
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
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#475569' }}>
                      Heading Override (optional)
                    </Text>
                    <TextInput
                      value={certificateHeading}
                      onChangeText={setCertificateHeading}
                      placeholder="Auto (Certificate of Achievement / Participation)"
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
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#475569' }}>
                      Left Signatory
                    </Text>
                    <TextInput
                      value={signatoryLeft}
                      onChangeText={setSignatoryLeft}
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
                    <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#475569' }}>
                      Right Signatory
                    </Text>
                    <TextInput
                      value={signatoryRight}
                      onChangeText={setSignatoryRight}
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
                </View>
              )}

              {inspectorTab === 'elements' && (
                <View style={{ gap: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Verification QR Code
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B' }}>
                        Scannable link to verify authenticity
                      </Text>
                    </View>
                    <Switch value={showQr} onValueChange={setShowQr} />
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Official Emblem Seal
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B' }}>
                        Shown in center footer when QR is disabled
                      </Text>
                    </View>
                    <Switch value={showSeal} onValueChange={setShowSeal} />
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                        Issue Date
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B' }}>
                        {issueDateLabel}
                      </Text>
                    </View>
                    <Switch value={showDate} onValueChange={setShowDate} />
                  </View>
                </View>
              )}

              {inspectorTab === 'recipients' && (
                <View style={{ gap: 10 }}>
                  {/* Mode Toggle */}
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: 4,
                      padding: 4,
                      borderRadius: 10,
                      backgroundColor: '#F1F5F9',
                    }}
                  >
                    <Pressable
                      onPress={() => setMode('achievement')}
                      style={{
                        flex: 1,
                        paddingVertical: 7,
                        borderRadius: 7,
                        backgroundColor: mode === 'achievement' ? '#FFFFFF' : 'transparent',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#0F172A' }}>
                        Winners ({winnersQuery.data?.length ?? 0})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setMode('participation')}
                      style={{
                        flex: 1,
                        paddingVertical: 7,
                        borderRadius: 7,
                        backgroundColor: mode === 'participation' ? '#FFFFFF' : 'transparent',
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, color: '#0F172A' }}>
                        Participation ({participantsQuery.data?.length ?? 0})
                      </Text>
                    </Pressable>
                  </View>

                  {/* Search */}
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
                      placeholder="Search recipient, chest no, team…"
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

                  {winnersQuery.isLoading || participantsQuery.isLoading ? (
                    <ActivityIndicator style={{ marginVertical: 24 }} />
                  ) : filteredRecords.length === 0 ? (
                    <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                      <Sparkles size={20} color="#94A3B8" />
                      <Text style={{ textAlign: 'center', fontFamily: 'Outfit_400Regular', fontSize: 12, color: '#64748B' }}>
                        {mode === 'achievement'
                          ? 'No published results yet. Switch to Participation or publish results first.'
                          : 'No participants found for this festival.'}
                      </Text>
                    </View>
                  ) : (
                    <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 6 }}>
                      {filteredRecords.slice(0, 60).map((rec) => {
                        const active = previewRecord?.id === rec.id;
                        return (
                          <TouchableOpacity
                            key={rec.id}
                            onPress={() => setSelectedId(rec.id)}
                            style={{
                              padding: 10,
                              borderRadius: 9,
                              borderWidth: 1,
                              borderColor: active ? '#0F172A' : '#E2E8F0',
                              backgroundColor: active ? '#F8FAFC' : '#FFFFFF',
                            }}
                          >
                            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: '#0F172A' }}>
                              {rec.participantName}
                            </Text>
                            <Text
                              style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: '#64748B', marginTop: 2 }}
                              numberOfLines={1}
                            >
                              {[
                                rec.itemName,
                                rec.organisationName,
                                rec.rank ? formatOrdinalRank(rec.rank) : null,
                                rec.grade ? `Grade ${rec.grade}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </View>
              )}
            </View>
          </View>

          {/* Center Canva Document Desk */}
          <CanvaDocumentDesk
            zoom={zoom}
            onChangeZoom={setZoom}
            paperLabel="A4 Landscape · 297 × 210 mm · Print Ready"
            footerActions={
              previewRecord ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <TouchableOpacity
                      onPress={() =>
                        router.push(`/verify?type=certificate&id=${encodeURIComponent(previewRecord.id)}` as any)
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
                        QR Verify
                      </Text>
                      <ExternalLink size={12} color="#64748B" />
                    </TouchableOpacity>
                    {Platform.OS === 'web' && (
                      <TouchableOpacity
                        onPress={() => handleDownloadHtml([previewRecord])}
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
                    onPress={() => void handlePrint([previewRecord])}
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
                      Print This Certificate
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 12, color: '#64748B' }}>
                  Sample Preview — choose a recipient from List or publish results to print real certificates.
                </Text>
              )
            }
          >
            <View
              style={{
                width: '100%',
                maxWidth: 760,
                backgroundColor: surfaceColor,
                  borderRadius: 4,
                  padding: 16,
                  borderWidth: borderStyle === 'none' ? 1 : borderStyle === 'minimal' ? 2 : 6,
                  borderColor: borderStyle === 'none' ? '#E2E8F0' : accentColor,
                  overflow: 'hidden',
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
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      opacity: 0.2,
                    }}
                  />
                ) : null}

                <View
                  style={{
                    borderWidth: borderStyle === 'double' ? 1.5 : borderStyle === 'solid' ? 1 : 0,
                    borderColor: accentColor,
                    paddingVertical: 28,
                    paddingHorizontal: 32,
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: 'Outfit_600SemiBold',
                      fontSize: 11,
                      letterSpacing: 2.2,
                      textTransform: 'uppercase',
                      color: accentColor,
                      textAlign: 'center',
                    }}
                  >
                    {subtitle}
                  </Text>

                  <Text
                    style={{
                      fontFamily: previewFontFamily,
                      fontWeight: '800',
                      fontSize: 28,
                      color: textColor,
                      textAlign: 'center',
                    }}
                  >
                    {festivalTitle}
                  </Text>

                  <View
                    style={{
                      marginTop: 6,
                      paddingHorizontal: 18,
                      paddingVertical: 6,
                      borderRadius: 6,
                      backgroundColor: accentColor,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: 'Outfit_700Bold',
                        fontSize: 10,
                        letterSpacing: 1.6,
                        color: '#FFFFFF',
                      }}
                    >
                      {previewHeading}
                    </Text>
                  </View>

                  <Text
                    style={{
                      marginTop: 18,
                      fontFamily: 'Outfit_400Regular',
                      fontSize: 13,
                      color: '#475569',
                    }}
                  >
                    This is proudly presented to
                  </Text>

                  <View
                    style={{
                      borderBottomWidth: 2,
                      borderBottomColor: accentColor,
                      paddingHorizontal: 24,
                      paddingBottom: 6,
                      marginTop: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: previewFontFamily,
                        fontWeight: '800',
                        fontSize: 30,
                        color: textColor,
                        textAlign: 'center',
                      }}
                    >
                      {activePreview.participantName}
                    </Text>
                  </View>

                  <Text
                    style={{
                      marginTop: 8,
                      fontFamily: 'Outfit_500Medium',
                      fontSize: 12,
                      color: '#334155',
                      textAlign: 'center',
                    }}
                  >
                    {[
                      activePreview.chestNumber ? `Chest #${activePreview.chestNumber}` : null,
                      activePreview.categoryCode ? `Category ${activePreview.categoryCode.toUpperCase()}` : null,
                      activePreview.organisationName,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>

                  <Text
                    style={{
                      marginTop: 10,
                      maxWidth: 540,
                      fontFamily: 'Outfit_500Medium',
                      fontSize: 14,
                      lineHeight: 22,
                      color: textColor,
                      textAlign: 'center',
                    }}
                  >
                    {activePreview.awardKind === 'achievement'
                      ? `For outstanding performance in ${activePreview.itemName}${
                          activePreview.rank ? ` — ${formatOrdinalRank(activePreview.rank)}` : ''
                        }${activePreview.grade ? ` (Grade ${activePreview.grade})` : ''}.`
                      : `For active participation in ${activePreview.itemName || festivalTitle}.`}
                  </Text>

                  {/* Footer Signatures + QR / Seal */}
                  <View
                    style={{
                      width: '100%',
                      marginTop: 26,
                      paddingTop: 14,
                      borderTopWidth: 1,
                      borderTopColor: 'rgba(148,163,184,0.35)',
                      flexDirection: 'row',
                      alignItems: 'flex-end',
                      justifyContent: 'space-between',
                      gap: 16,
                    }}
                  >
                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ width: '80%', height: 1, backgroundColor: '#64748B', marginBottom: 6 }} />
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: textColor }}>
                        {signatoryLeft}
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 10, color: '#64748B' }}>
                        Authorized Signature
                      </Text>
                    </View>

                    <View style={{ alignItems: 'center' }}>
                      {showQr ? (
                        <View
                          style={{
                            padding: 6,
                            borderRadius: 8,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 1,
                            borderColor: '#E2E8F0',
                            alignItems: 'center',
                          }}
                        >
                          <QRCode value={buildVerifyUrl('certificate', activePreview.id)} size={68} />
                          <Text
                            style={{
                              marginTop: 4,
                              fontFamily: 'Outfit_700Bold',
                              fontSize: 9,
                              color: '#0F172A',
                            }}
                          >
                            {isSamplePreview ? 'SAMPLE PREVIEW' : `CERT-${activePreview.id.slice(0, 8).toUpperCase()}`}
                          </Text>
                        </View>
                      ) : showSeal ? (
                        <View
                          style={{
                            width: 68,
                            height: 68,
                            borderRadius: 34,
                            borderWidth: 2,
                            borderColor: accentColor,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'Outfit_700Bold',
                              fontSize: 9,
                              color: accentColor,
                              textAlign: 'center',
                            }}
                          >
                            OFFICIAL{'\n'}SEAL
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ width: '80%', height: 1, backgroundColor: '#64748B', marginBottom: 6 }} />
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 12, color: textColor }}>
                        {signatoryRight}
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 10, color: '#64748B' }}>
                        {showDate ? issueDateLabel : 'Authorized Signature'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
          </CanvaDocumentDesk>
        </View>
      </ScrollView>
    </View>
  );
}
