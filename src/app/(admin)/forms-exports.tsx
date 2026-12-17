import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  IdCard,
  Printer,
} from 'lucide-react-native';
import { ui } from '@/constants/designSystem';
import { SsfCard } from '@/components/ui/SsfCard';
import { useFestival } from '@/core/hooks/useFestival';
import { useAuthStore } from '@/core/store/authStore';
import { apiClient } from '@/core/config/apiClient';
import {
  READY_FESTIVAL_FORMS,
  exportRowsToSpreadsheet,
  printReadyFestivalForm,
  type ReadyFormId,
} from '@/services/sheetsAndFormsService';

type ExportDatasetId = 'participants' | 'results' | 'standings' | 'schedules';

const EXPORT_DATASETS: { id: ExportDatasetId; title: string; subtitle: string }[] = [
  {
    id: 'participants',
    title: 'Participants Roster',
    subtitle: 'Chest numbers, candidate names, categories, and team/unit assignments.',
  },
  {
    id: 'results',
    title: 'Published Competition Results',
    subtitle: 'Official winners, ranks, grades, scores, and points awarded.',
  },
  {
    id: 'standings',
    title: 'Unit / Team Standings',
    subtitle: 'Team leaderboard totals, 1st/2nd/3rd medal counts, and A+/A/B grade breakdowns.',
  },
  {
    id: 'schedules',
    title: 'Master Festival Schedule',
    subtitle: 'Programme timetables, venues, start/end timestamps, and live status.',
  },
];

export default function FormsAndSheetsExportScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 960;
  const tenantId = useAuthStore((s) => s.tenant_id);
  const { useActiveFestival } = useFestival();
  const { data: festival, isLoading } = useActiveFestival();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleExport = async (dataset: ExportDatasetId, format: 'xlsx' | 'csv') => {
    if (!festival) return;
    const key = `${dataset}-${format}`;
    setBusyKey(key);
    setNotice(null);
    try {
      let rows: Record<string, unknown>[] = [];
      if (dataset === 'participants') {
        const { data } = await apiClient
          .from('participants')
          .select('chest_number, name, category_code, org_name, gender, created_at')
          .eq('festival_id', festival.id)
          .order('chest_number')
          .limit(2000)
          .returns<Record<string, unknown>[]>();
        rows = data ?? [];
      } else if (dataset === 'results') {
        const { data } = await apiClient
          .from('vw_public_results')
          .select('item_code, item_name, participant_name, chest_number, organisation_name, rank, grade, points_awarded')
          .eq('festival_id', festival.id)
          .limit(2000)
          .returns<Record<string, unknown>[]>();
        rows = data ?? [];
      } else if (dataset === 'standings') {
        const { data } = await apiClient
          .from('vw_public_leaderboard')
          .select('organisation_name, total_points, first_place_count, second_place_count, third_place_count, grade_a_plus_count, grade_a_count')
          .eq('festival_id', festival.id)
          .limit(500)
          .returns<Record<string, unknown>[]>();
        rows = data ?? [];
      } else {
        const { data } = await apiClient
          .from('vw_public_schedule')
          .select('item_name_en, item_name_ml, venue_name, start_time, end_time, status')
          .eq('festival_id', festival.id)
          .limit(1000)
          .returns<Record<string, unknown>[]>();
        rows = data ?? [];
      }

      const festivalDisplayName =
        festival.custom_name?.trim() ||
        `${festival.level || 'festival'}-${festival.festival_year || ''}`.replace(/-+$/, '');
      const result = exportRowsToSpreadsheet({
        filenameBase: `${festivalDisplayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dataset}`,
        sheetName: dataset.toUpperCase(),
        rows,
        format,
      });
      setNotice(`Exported ${result.count} rows to ${result.filename}`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to export spreadsheet.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePrintForm = async (formId: ReadyFormId) => {
    if (!festival) return;
    setBusyKey(formId);
    setNotice(null);
    try {
      const festivalDisplayName =
        festival.custom_name?.trim() ||
        `${festival.level || 'festival'} ${festival.festival_year || ''}`.trim();
      await printReadyFestivalForm(formId, festivalDisplayName);
      setNotice('Opened printable A4 form.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to open print preview.');
    } finally {
      setBusyKey(null);
    }
  };

  if (isLoading) {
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
        maxWidth: 1120,
        width: '100%',
        alignSelf: 'center',
      }}
    >
      <View className="mb-5 flex-row flex-wrap items-center justify-between gap-3">
        <View>
          <View className="flex-row items-center gap-2">
            <FileSpreadsheet size={22} color={ui.colors.primary} />
            <Text className="font-poppins-bold text-2xl text-ssf-text">
              Sheets Export, Forms &amp; Downloads
            </Text>
          </View>
          <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">
            Export live Excel/CSV spreadsheets, print ready-to-go festival forms, or launch QR Certificates and ID Cards.
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <TouchableOpacity
            onPress={() => router.push('/(admin)/certificates' as any)}
            className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
          >
            <Award size={15} color={ui.colors.primary} />
            <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">QR Certificates</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/(admin)/id-cards' as any)}
            className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
          >
            <IdCard size={15} color={ui.colors.primary} />
            <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">ID Cards</Text>
          </TouchableOpacity>
        </View>
      </View>

      {notice && (
        <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-core-success-soft-emerald-200 bg-core-success-soft-emerald-50 p-3">
          <CheckCircle2 size={16} color="#047857" />
          <Text className="flex-1 font-poppins text-xs text-core-success-emerald-800">{notice}</Text>
        </View>
      )}

      {/* Sheets Export Section */}
      <Text className="mb-3 font-poppins-bold text-base text-ssf-text">One-Click Sheets Export (.xlsx &amp; .csv)</Text>
      <View className="mb-6 flex-row flex-wrap gap-3">
        {EXPORT_DATASETS.map((ds) => (
          <SsfCard key={ds.id} style={{ width: isWide ? '48.8%' : '100%' }} className="p-4">
            <Text className="font-poppins-bold text-sm text-ssf-text">{ds.title}</Text>
            <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">{ds.subtitle}</Text>
            <View className="mt-3 flex-row gap-2">
              <TouchableOpacity
                disabled={!!busyKey || !tenantId}
                onPress={() => void handleExport(ds.id, 'xlsx')}
                className="flex-row items-center rounded-xl bg-core-success-emerald-700 px-3.5 py-2"
              >
                <Download size={14} color="#FFFFFF" />
                <Text className="ml-1.5 font-poppins-bold text-xs text-white">
                  {busyKey === `${ds.id}-xlsx` ? 'Exporting…' : 'Excel (.xlsx)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={!!busyKey || !tenantId}
                onPress={() => void handleExport(ds.id, 'csv')}
                className="flex-row items-center rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
              >
                <FileText size={14} color={ui.colors.primary} />
                <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">
                  {busyKey === `${ds.id}-csv` ? 'Exporting…' : 'CSV (.csv)'}
                </Text>
              </TouchableOpacity>
            </View>
          </SsfCard>
        ))}
      </View>

      {/* Ready-to-Go Forms & Downloads Section */}
      <Text className="mb-3 font-poppins-bold text-base text-ssf-text">
        Ready-to-Go Festival Forms &amp; Downloads (A4 Printable)
      </Text>
      <View className="flex-row flex-wrap gap-3">
        {READY_FESTIVAL_FORMS.map((form) => (
          <SsfCard key={form.id} style={{ width: isWide ? '48.8%' : '100%' }} className="p-4">
            <View className="flex-row items-center justify-between">
              <Text className="font-poppins-bold text-sm text-ssf-text">{form.title}</Text>
              <View className="rounded-md bg-ssf-bg px-2 py-0.5">
                <Text className="font-poppins-bold text-[10px] text-ssf-text-muted">{form.category}</Text>
              </View>
            </View>
            <Text className="mt-1 font-poppins text-xs text-ssf-text-muted">{form.subtitle}</Text>
            <View className="mt-3">
              <TouchableOpacity
                disabled={!!busyKey}
                onPress={() => void handlePrintForm(form.id)}
                className="flex-row items-center self-start rounded-xl border border-ssf-border bg-core-surface-white px-3.5 py-2"
              >
                <Printer size={14} color={ui.colors.primary} />
                <Text className="ml-1.5 font-poppins-bold text-xs text-ssf-text">
                  {busyKey === form.id ? 'Preparing…' : 'Print / Save PDF'}
                </Text>
              </TouchableOpacity>
            </View>
          </SsfCard>
        ))}
      </View>
    </ScrollView>
  );
}
