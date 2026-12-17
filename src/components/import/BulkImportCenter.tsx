import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  ListMusic,
  MapPin,
  RefreshCw,
  UploadCloud,
  Users,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { ui } from '@/constants/designSystem';
import { useAuthStore } from '@/core/store/authStore';
import { useFestival } from '@/core/hooks/useFestival';
import { useGoBack } from '@/core/hooks/useGoBack';
import { apiClient } from '@/core/config/apiClient';
import {
  autoMapColumns,
  BULK_DATASET_SPECS,
  buildErrorReportCsv,
  commitBulkImport,
  downloadBulkTemplate,
  fetchBulkValidationContext,
  fetchGoogleSheetTable,
  parseCsvText,
  parseSpreadsheetBuffer,
  parseUploadedWebFile,
  validateBulkRows,
  type BulkImportDataset,
  type BulkImportSummary,
  type BulkValidatedRow,
} from '@/services/bulkImportService';

const DATASET_ORDER: BulkImportDataset[] = ['participants', 'items', 'venues', 'schedules'];

const DATASET_ICONS: Record<BulkImportDataset, React.ComponentType<any>> = {
  participants: Users,
  items: ListMusic,
  venues: MapPin,
  schedules: CalendarDays,
};

interface BulkImportCenterProps {
  initialDataset?: BulkImportDataset;
  backHref?: string;
}

export function BulkImportCenter({
  initialDataset = 'participants',
  backHref = '/(admin)',
}: BulkImportCenterProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isNarrow = width < 640;
  const webFileInputRef = useRef<HTMLInputElement | null>(null);
  const goBack = useGoBack(backHref);
  const { tenant_id: authTenantId, user } = useAuthStore();
  const tenantId = authTenantId || '';

  const { useActiveFestival } = useFestival();
  const { data: activeFestival, isLoading: isLoadingFestival } = useActiveFestival();
  const festivalId = activeFestival?.id || '';

  const [dataset, setDataset] = useState<BulkImportDataset>(initialDataset);
  const [sourceMode, setSourceMode] = useState<'file' | 'google_sheet'>('file');
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');

  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [validatedRows, setValidatedRows] = useState<BulkValidatedRow[] | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'ready' | 'errors'>('all');

  const [organisations, setOrganisations] = useState<{ id: string; name: string }[]>([]);
  const [defaultOrgId, setDefaultOrgId] = useState<string>('');

  const [busy, setBusy] = useState(false);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<BulkImportSummary | null>(null);
  const [showColumnMap, setShowColumnMap] = useState(false);

  const spec = BULK_DATASET_SPECS[dataset];

  useEffect(() => {
    if (!tenantId) return;
    apiClient
      .rpc('get_visible_organisations', { p_tenant_id: tenantId })
      .then(({ data }) => {
        if (Array.isArray(data)) {
          const activeOrgs = data
            .filter((org: any) => org?.id && org?.name && !org?.archived_at)
            .map((org: any) => ({ id: String(org.id), name: String(org.name) }))
            .sort((a, b) => a.name.localeCompare(b.name));
          setOrganisations(activeOrgs);
        }
      })
      .catch(() => {});
  }, [tenantId]);

  const resetImportState = () => {
    setHeaders([]);
    setRawRows([]);
    setColumnMapping({});
    setValidatedRows(null);
    setFilterMode('all');
    setSourceLabel('');
    setErrorMessage(null);
    setSummary(null);
    setShowColumnMap(false);
  };

  const handleDatasetSwitch = (next: BulkImportDataset) => {
    if (next === dataset) return;
    setDataset(next);
    resetImportState();
  };

  const runValidation = async (
    nextDataset: BulkImportDataset,
    nextRows: Record<string, string>[],
    nextMapping: Record<string, string>,
    orgOverride?: string,
  ) => {
    if (!tenantId || !festivalId) {
      setErrorMessage('Select or activate a festival before validating spreadsheet rows.');
      return;
    }
    setValidating(true);
    setErrorMessage(null);
    try {
      const ctx = await fetchBulkValidationContext(
        nextDataset,
        tenantId,
        festivalId,
        orgOverride !== undefined ? orgOverride || null : defaultOrgId || null,
      );
      const result = validateBulkRows(nextDataset, nextRows, nextMapping, ctx);
      setValidatedRows(result);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to validate spreadsheet rows.');
    } finally {
      setValidating(false);
    }
  };

  const ingestParsedTable = async (
    parsedHeaders: string[],
    parsedRows: Record<string, string>[],
    label: string,
  ) => {
    const autoMapped = autoMapColumns(dataset, parsedHeaders);
    setHeaders(parsedHeaders);
    setRawRows(parsedRows);
    setColumnMapping(autoMapped);
    setSourceLabel(label);
    setSummary(null);
    setFilterMode('all');

    const missingRequired = spec.columns.some((c) => c.required && !autoMapped[c.key]);
    setShowColumnMap(missingRequired);
    await runValidation(dataset, parsedRows, autoMapped);
  };

  const handleWebFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setBusy(true);
    try {
      const parsed = await parseUploadedWebFile(file);
      await ingestParsedTable(parsed.headers, parsed.rows, file.name || 'Uploaded spreadsheet');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not read the selected file. Please use .xlsx, .xls, or .csv.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickFile = async () => {
    setErrorMessage(null);
    if (Platform.OS === 'web' && webFileInputRef.current) {
      webFileInputRef.current.value = '';
      webFileInputRef.current.click();
      return;
    }

    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          'text/plain',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        setBusy(false);
        return;
      }

      const file = result.assets[0] as any;
      if (file.file instanceof File) {
        const parsed = await parseUploadedWebFile(file.file);
        await ingestParsedTable(parsed.headers, parsed.rows, file.name || 'Uploaded spreadsheet');
        return;
      }
      const response = await fetch(file.uri);
      const lowerName = String(file.name || '').toLowerCase();
      const parsed = lowerName.endsWith('.csv') || lowerName.endsWith('.txt')
        ? parseCsvText((await response.text()).replace(/^\uFEFF/, ''))
        : parseSpreadsheetBuffer(await response.arrayBuffer());
      await ingestParsedTable(parsed.headers, parsed.rows, file.name || 'Uploaded spreadsheet');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not read the selected file. Please use .xlsx, .xls, or .csv.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadGoogleSheet = async () => {
    if (!googleSheetUrl.trim()) {
      setErrorMessage('Paste a shared Google Sheets link first.');
      return;
    }
    setErrorMessage(null);
    setBusy(true);
    try {
      const parsed = await fetchGoogleSheetTable(googleSheetUrl);
      await ingestParsedTable(parsed.headers, parsed.rows, 'Google Sheet');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not load Google Sheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeMapping = async (colKey: string, headerValue: string) => {
    const next = { ...columnMapping, [colKey]: headerValue };
    setColumnMapping(next);
    if (rawRows.length > 0) {
      await runValidation(dataset, rawRows, next);
    }
  };

  const handleCommit = async () => {
    if (!validatedRows || !tenantId || !festivalId) return;
    const readyCount = validatedRows.filter((r) => r.errors.length === 0).length;
    if (readyCount === 0) {
      setErrorMessage('There are no valid rows ready to import. Fix the highlighted errors or adjust column mapping.');
      return;
    }

    setCommitting(true);
    setErrorMessage(null);
    try {
      const result = await commitBulkImport(dataset, validatedRows, tenantId, festivalId, user?.id || null);
      setSummary(result);
      void queryClient.invalidateQueries({ queryKey: [dataset] });
      void queryClient.invalidateQueries({ queryKey: ['participants'] });
      void queryClient.invalidateQueries({ queryKey: ['items'] });
      void queryClient.invalidateQueries({ queryKey: ['venues'] });
      void queryClient.invalidateQueries({ queryKey: ['schedules'] });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Import failed while saving records.');
    } finally {
      setCommitting(false);
    }
  };

  const handleDownloadErrorCsv = () => {
    if (!summary || summary.errors.length === 0 || Platform.OS !== 'web') return;
    const csv = buildErrorReportCsv(summary.errors);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Festevent_${dataset}_Import_Errors.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const counts = useMemo(() => {
    const list = validatedRows || [];
    const ready = list.filter((r) => r.errors.length === 0).length;
    const errors = list.length - ready;
    const warnings = list.filter((r) => r.errors.length === 0 && r.warnings.length > 0).length;
    return { total: list.length, ready, errors, warnings };
  }, [validatedRows]);

  const filteredRows = useMemo(() => {
    const list = validatedRows || [];
    if (filterMode === 'ready') return list.filter((r) => r.errors.length === 0);
    if (filterMode === 'errors') return list.filter((r) => r.errors.length > 0);
    return list;
  }, [validatedRows, filterMode]);

  const tabularStyle: any = Platform.OS === 'web' ? { fontVariantNumeric: 'tabular-nums' } : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: ui.colors.background }}>
      {/* Hidden native web file input for 100% reliable browser & iframe uploads */}
      {Platform.OS === 'web' ? (
        <input
          ref={webFileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          style={{ display: 'none' }}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            void handleWebFileSelected(picked);
            e.target.value = '';
          }}
        />
      ) : null}

      {/* Top Bar */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: isNarrow ? 14 : 20,
          paddingVertical: isNarrow ? 12 : 14,
          backgroundColor: ui.colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: ui.colors.border,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 }}>
          <TouchableOpacity
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: ui.colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: ui.colors.background,
            }}
          >
            <ArrowLeft size={18} color={ui.colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: isNarrow ? 17 : 19, color: ui.colors.text }}>
              Bulk Import Center
            </Text>
            <Text style={{ fontSize: 12, color: ui.colors.textMuted, marginTop: 1 }}>
              Import Participants, Items, Venues, or Schedules via Excel, CSV, or Google Sheets
            </Text>
          </View>
        </View>
        {activeFestival?.custom_name ? (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: ui.colors.border,
              backgroundColor: ui.colors.background,
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: ui.colors.textMuted }}>
              {activeFestival.custom_name}
            </Text>
          </View>
        ) : !isLoadingFestival && !festivalId ? (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: 'rgba(217, 119, 6, 0.12)',
              borderWidth: 1,
              borderColor: 'rgba(217, 119, 6, 0.35)',
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#B45309' }}>
              No active festival selected
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: isNarrow ? 14 : 20,
          paddingBottom: 120,
          maxWidth: 1120,
          width: '100%',
          alignSelf: 'center',
          gap: 16,
        }}
      >
        {/* 4-Dataset Segmented Selector */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
          }}
          {...(Platform.OS === 'web'
            ? ({
                dataSet: {
                  tourTitle: 'Choose Dataset to Import',
                  tourDesc: 'Switch between Participants, Items, Venues, and Schedules — each comes with its own ready-to-fill template.',
                  tourCategory: 'Import',
                },
              } as any)
            : {})}
        >
          {DATASET_ORDER.map((id) => {
            const itemSpec = BULK_DATASET_SPECS[id];
            const Icon = DATASET_ICONS[id];
            const active = dataset === id;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => handleDatasetSwitch(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: active ? ui.colors.primary : ui.colors.border,
                  backgroundColor: active ? ui.colors.primary : ui.colors.surface,
                }}
              >
                <Icon size={16} color={active ? '#FFFFFF' : ui.colors.textMuted} />
                <Text
                  style={{
                    fontFamily: 'Outfit_700Bold',
                    fontSize: 13.5,
                    color: active ? '#FFFFFF' : ui.colors.text,
                  }}
                >
                  {itemSpec.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Step 1: Download Template */}
        <View
          style={{
            backgroundColor: ui.colors.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: ui.colors.border,
            padding: 18,
            gap: 14,
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 240 }}>
              <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 15.5, color: ui.colors.text }}>
                1. Download {spec.label} Template
              </Text>
              <Text style={{ fontSize: 12.5, color: ui.colors.textMuted, marginTop: 3, lineHeight: 18 }}>
                {spec.description}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <TouchableOpacity
                onPress={() => void downloadBulkTemplate(dataset, 'xlsx')}
                accessibilityRole="button"
                accessibilityLabel={`Download ${spec.label} Excel template`}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Download Excel Template (.xlsx)',
                        tourDesc: 'Downloads a pre-formatted Excel workbook with sample rows and an Instructions tab.',
                        tourCategory: 'Import',
                      },
                    } as any)
                  : {})}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: ui.colors.primary,
                }}
              >
                <Download size={15} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                  Excel (.xlsx)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void downloadBulkTemplate(dataset, 'csv')}
                accessibilityRole="button"
                accessibilityLabel={`Download ${spec.label} CSV template`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  backgroundColor: ui.colors.background,
                }}
              >
                <FileSpreadsheet size={15} color={ui.colors.text} />
                <Text style={{ color: ui.colors.text, fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                  CSV (.csv)
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Compact Column Reference */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 6,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: ui.colors.border,
            }}
          >
            {spec.columns.map((col) => (
              <View
                key={col.key}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: col.required ? ui.colors.primary + '45' : ui.colors.border,
                  backgroundColor: col.required ? ui.colors.primarySoft : ui.colors.background,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: col.required ? '700' : '500',
                    color: col.required ? ui.colors.primary : ui.colors.textMuted,
                  }}
                >
                  {col.key}
                  {col.required ? ' *' : ''}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Step 2: Upload Excel/CSV or Paste Google Sheet Link */}
        <View
          style={{
            backgroundColor: ui.colors.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: ui.colors.border,
            padding: 18,
            gap: 14,
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 15.5, color: ui.colors.text }}>
              2. Load Filled Sheet
            </Text>
            <View
              style={{
                flexDirection: 'row',
                borderRadius: 9,
                borderWidth: 1,
                borderColor: ui.colors.border,
                overflow: 'hidden',
              }}
            >
              <TouchableOpacity
                onPress={() => setSourceMode('file')}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  backgroundColor: sourceMode === 'file' ? ui.colors.primary : ui.colors.background,
                }}
              >
                <UploadCloud size={14} color={sourceMode === 'file' ? '#FFFFFF' : ui.colors.textMuted} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: sourceMode === 'file' ? '#FFFFFF' : ui.colors.text }}>
                  Upload Excel / CSV
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSourceMode('google_sheet')}
                {...(Platform.OS === 'web'
                  ? ({
                      dataSet: {
                        tourTitle: 'Import from Google Sheets',
                        tourDesc: 'Paste any shared Google Sheet link (Anyone with the link: Viewer) to load rows directly.',
                        tourCategory: 'Import',
                      },
                    } as any)
                  : {})}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  backgroundColor: sourceMode === 'google_sheet' ? ui.colors.primary : ui.colors.background,
                }}
              >
                <Link2 size={14} color={sourceMode === 'google_sheet' ? '#FFFFFF' : ui.colors.textMuted} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: sourceMode === 'google_sheet' ? '#FFFFFF' : ui.colors.text }}>
                  Google Sheet Link
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {dataset === 'participants' && organisations.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: ui.colors.textMuted }}>
                Default Team / Organisation (used when a row has no org_name column)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <TouchableOpacity
                  onPress={() => {
                    setDefaultOrgId('');
                    if (rawRows.length > 0) void runValidation(dataset, rawRows, columnMapping, '');
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: defaultOrgId === '' ? ui.colors.primary : ui.colors.border,
                    backgroundColor: defaultOrgId === '' ? ui.colors.primarySoft : ui.colors.background,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: defaultOrgId === '' ? ui.colors.primary : ui.colors.text }}>
                    Auto-match from sheet
                  </Text>
                </TouchableOpacity>
                {organisations.map((org) => {
                  const selected = defaultOrgId === org.id;
                  return (
                    <TouchableOpacity
                      key={org.id}
                      onPress={() => {
                        setDefaultOrgId(org.id);
                        if (rawRows.length > 0) void runValidation(dataset, rawRows, columnMapping, org.id);
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: selected ? ui.colors.primary : ui.colors.border,
                        backgroundColor: selected ? ui.colors.primarySoft : ui.colors.background,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: selected ? ui.colors.primary : ui.colors.text }}>
                        {org.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {sourceMode === 'file' ? (
            <TouchableOpacity
              onPress={() => void handlePickFile()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Choose Excel or CSV file for ${spec.label}`}
              style={{
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: ui.colors.border,
                borderRadius: 12,
                paddingVertical: 28,
                paddingHorizontal: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: ui.colors.background,
                gap: 8,
              }}
            >
              {busy ? (
                <ActivityIndicator color={ui.colors.primary} />
              ) : (
                <UploadCloud size={28} color={ui.colors.primary} />
              )}
              <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 14, color: ui.colors.text }}>
                {sourceLabel && sourceMode === 'file' ? `Loaded: ${sourceLabel} (click to replace)` : 'Choose Excel (.xlsx, .xls) or CSV file'}
              </Text>
              <Text style={{ fontSize: 12, color: ui.colors.textMuted }}>
                First worksheet is parsed automatically with header matching and live validation
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <TextInput
                  value={googleSheetUrl}
                  onChangeText={setGoogleSheetUrl}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  placeholderTextColor={ui.colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{
                    flex: 1,
                    minWidth: isNarrow ? 180 : 260,
                    backgroundColor: ui.colors.background,
                    borderWidth: 1,
                    borderColor: ui.colors.border,
                    borderRadius: 10,
                    paddingHorizontal: 13,
                    paddingVertical: 10,
                    color: ui.colors.text,
                    fontSize: 13,
                  }}
                />
                <TouchableOpacity
                  onPress={() => void handleLoadGoogleSheet()}
                  disabled={busy}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: ui.colors.primary,
                    opacity: busy ? 0.65 : 1,
                  }}
                >
                  {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Link2 size={15} color="#FFFFFF" />}
                  <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 13 }}>
                    Load Sheet
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontSize: 12, color: ui.colors.textMuted }}>
                In Google Sheets, click Share → General access → Anyone with the link (Viewer), then paste the URL (including #gid=... for a specific tab).
              </Text>
            </View>
          )}

          {errorMessage ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                padding: 12,
                borderRadius: 10,
                backgroundColor: 'rgba(220, 38, 38, 0.08)',
                borderWidth: 1,
                borderColor: 'rgba(220, 38, 38, 0.35)',
              }}
            >
              <AlertCircle size={16} color="#DC2626" />
              <Text style={{ color: '#DC2626', fontSize: 12.5, flex: 1, fontWeight: '600' }}>{errorMessage}</Text>
            </View>
          ) : null}
        </View>

        {/* Step 3: Validation Preview & Column Mapping */}
        {validatedRows && !summary ? (
          <View
            style={{
              backgroundColor: ui.colors.surface,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: ui.colors.border,
              padding: 18,
              gap: 14,
            }}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View>
                <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 15.5, color: ui.colors.text }}>
                  3. Review &amp; Import ({spec.label})
                </Text>
                <Text style={{ fontSize: 12, color: ui.colors.textMuted, marginTop: 2 }}>
                  Source: {sourceLabel}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  onPress={() => setShowColumnMap((v) => !v)}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: ui.colors.border,
                    backgroundColor: ui.colors.background,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: ui.colors.text }}>
                    {showColumnMap ? 'Hide Column Mapping' : 'Adjust Column Mapping'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={resetImportState}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: ui.colors.border,
                    backgroundColor: ui.colors.background,
                  }}
                >
                  <RefreshCw size={13} color={ui.colors.textMuted} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: ui.colors.textMuted }}>Reset</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Metric Strip */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {[
                { label: 'Total Rows', value: counts.total, color: ui.colors.text },
                { label: 'Ready to Import', value: counts.ready, color: '#16A34A' },
                { label: 'Warnings', value: counts.warnings, color: '#D97706' },
                { label: 'Errors (Skipped)', value: counts.errors, color: '#DC2626' },
              ].map((stat) => (
                <View
                  key={stat.label}
                  style={{
                    flex: 1,
                    minWidth: 130,
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: ui.colors.border,
                    backgroundColor: ui.colors.background,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '600', color: ui.colors.textMuted }}>{stat.label}</Text>
                  <Text
                    style={{
                      fontFamily: 'Outfit_700Bold',
                      fontSize: 22,
                      color: stat.color,
                      marginTop: 2,
                      ...tabularStyle,
                    }}
                  >
                    {stat.value}
                  </Text>
                </View>
              ))}
            </View>

            {/* Optional Column Mapping Editor */}
            {showColumnMap ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  borderRadius: 10,
                  padding: 12,
                  backgroundColor: ui.colors.background,
                  gap: 10,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: ui.colors.text }}>
                  Column Mapping (click a sheet header to map each field)
                </Text>
                {spec.columns.map((col) => (
                  <View key={col.key} style={{ gap: 5 }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: ui.colors.text }}>
                      {col.label} ({col.key}){col.required ? ' *' : ''}
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => void handleChangeMapping(col.key, '')}
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: 7,
                          borderWidth: 1,
                          borderColor: !columnMapping[col.key] ? ui.colors.primary : ui.colors.border,
                          backgroundColor: !columnMapping[col.key] ? ui.colors.primarySoft : ui.colors.surface,
                        }}
                      >
                        <Text style={{ fontSize: 11.5, color: !columnMapping[col.key] ? ui.colors.primary : ui.colors.textMuted }}>
                          Unmapped
                        </Text>
                      </TouchableOpacity>
                      {headers.map((header) => {
                        const active = columnMapping[col.key] === header;
                        return (
                          <TouchableOpacity
                            key={`${col.key}-${header}`}
                            onPress={() => void handleChangeMapping(col.key, header)}
                            style={{
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: 7,
                              borderWidth: 1,
                              borderColor: active ? ui.colors.primary : ui.colors.border,
                              backgroundColor: active ? ui.colors.primary : ui.colors.surface,
                            }}
                          >
                            <Text style={{ fontSize: 11.5, fontWeight: '600', color: active ? '#FFFFFF' : ui.colors.text }}>
                              {header}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Filter Tabs */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(
                  [
                    { id: 'all', label: `All (${counts.total})` },
                    { id: 'ready', label: `Ready (${counts.ready})` },
                    { id: 'errors', label: `Errors (${counts.errors})` },
                  ] as const
                ).map((tab) => {
                  const active = filterMode === tab.id;
                  return (
                    <TouchableOpacity
                      key={tab.id}
                      onPress={() => setFilterMode(tab.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? ui.colors.primary : ui.colors.border,
                        backgroundColor: active ? ui.colors.primarySoft : ui.colors.background,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? ui.colors.primary : ui.colors.textMuted,
                          ...tabularStyle,
                        }}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={() => void handleCommit()}
                disabled={committing || validating || counts.ready === 0}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: counts.ready > 0 ? '#16A34A' : ui.colors.border,
                  opacity: committing || validating ? 0.65 : 1,
                }}
              >
                {committing ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <CheckCircle2 size={16} color="#FFFFFF" />
                )}
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 13, ...tabularStyle }}>
                  Import {counts.ready} Ready {counts.ready === 1 ? spec.singular : spec.label}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Validation Rows Grid */}
            {validating ? (
              <View style={{ padding: 24, alignItems: 'center', gap: 8 }}>
                <ActivityIndicator color={ui.colors.primary} />
                <Text style={{ fontSize: 12.5, color: ui.colors.textMuted }}>Validating against festival records...</Text>
              </View>
            ) : (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  borderRadius: 10,
                  overflow: 'hidden',
                }}
              >
                {filteredRows.slice(0, 100).map((row, idx) => {
                  const hasError = row.errors.length > 0;
                  const hasWarn = !hasError && row.warnings.length > 0;
                  return (
                    <View
                      key={`row-${row.rowNumber}-${idx}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderTopColor: ui.colors.border,
                        backgroundColor: hasError
                          ? 'rgba(220, 38, 38, 0.05)'
                          : hasWarn
                          ? 'rgba(217, 119, 6, 0.05)'
                          : ui.colors.surface,
                      }}
                    >
                      <Text
                        style={{
                          width: 44,
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: ui.colors.textMuted,
                          ...tabularStyle,
                        }}
                      >
                        #{row.rowNumber}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: ui.colors.text }}>
                          {row.displayPrimary}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: ui.colors.textMuted, marginTop: 1 }}>
                          {row.displaySecondary}
                        </Text>
                        {hasError ? (
                          <Text style={{ fontSize: 11.5, color: '#DC2626', fontWeight: '600', marginTop: 3 }}>
                            {row.errors.join(' · ')}
                          </Text>
                        ) : hasWarn ? (
                          <Text style={{ fontSize: 11.5, color: '#D97706', fontWeight: '600', marginTop: 3 }}>
                            {row.warnings.join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        {hasError ? (
                          <AlertCircle size={15} color="#DC2626" />
                        ) : hasWarn ? (
                          <AlertTriangle size={15} color="#D97706" />
                        ) : (
                          <CheckCircle2 size={15} color="#16A34A" />
                        )}
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: hasError ? '#DC2626' : hasWarn ? '#D97706' : '#16A34A',
                          }}
                        >
                          {hasError ? 'Error' : hasWarn ? 'Warning' : 'Ready'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
                {filteredRows.length > 100 ? (
                  <View style={{ padding: 10, alignItems: 'center', borderTopWidth: 1, borderTopColor: ui.colors.border }}>
                    <Text style={{ fontSize: 12, color: ui.colors.textMuted, ...tabularStyle }}>
                      Showing first 100 of {filteredRows.length} rows — all ready rows will be imported.
                    </Text>
                  </View>
                ) : null}
              </View>
            )}
          </View>
        ) : null}

        {/* Completion Summary */}
        {summary ? (
          <View
            style={{
              backgroundColor: ui.colors.surface,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: '#16A34A',
              padding: 20,
              gap: 14,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={24} color="#16A34A" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: 'Outfit_700Bold', fontSize: 17, color: ui.colors.text }}>
                  {BULK_DATASET_SPECS[summary.dataset].label} Import Complete
                </Text>
                <Text style={{ fontSize: 13, color: ui.colors.textMuted, marginTop: 2, ...tabularStyle }}>
                  Imported {summary.imported} records · Skipped {summary.skipped} rows
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {summary.errors.length > 0 && Platform.OS === 'web' ? (
                <TouchableOpacity
                  onPress={handleDownloadErrorCsv}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#DC2626',
                    backgroundColor: 'rgba(220, 38, 38, 0.08)',
                  }}
                >
                  <Download size={14} color="#DC2626" />
                  <Text style={{ color: '#DC2626', fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                    Download Error Report CSV
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={resetImportState}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: ui.colors.primary,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                  Import Another Sheet
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const targetPath =
                    summary.dataset === 'participants'
                      ? '/(admin)/participants'
                      : summary.dataset === 'items'
                      ? '/(admin)/settings/items'
                      : summary.dataset === 'venues'
                      ? '/(admin)/schedule/venues'
                      : '/(admin)/schedule';
                  router.push(targetPath as never);
                }}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: ui.colors.border,
                  backgroundColor: ui.colors.background,
                }}
              >
                <Text style={{ color: ui.colors.text, fontFamily: 'Outfit_700Bold', fontSize: 12.5 }}>
                  View {BULK_DATASET_SPECS[summary.dataset].label}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
