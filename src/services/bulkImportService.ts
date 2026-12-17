import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { apiClient } from '../core/config/apiClient';
import {
  BULK_DATASET_SPECS,
  buildTemplateCsv,
  buildTemplateWorkbook,
  parseCsvText,
  parseSpreadsheetBuffer,
  type BulkImportDataset,
  type BulkImportSummary,
  type BulkValidatedRow,
  type BulkValidationContext,
  type ParsedTableResult,
} from './bulkImportCore';

export * from './bulkImportCore';

export async function parseUploadedWebFile(file: File): Promise<ParsedTableResult> {
  const lowerName = (file.name || '').toLowerCase();
  const isCsvLike =
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    file.type === 'text/csv' ||
    file.type === 'text/plain';

  if (isCsvLike && typeof file.text === 'function') {
    const text = await file.text();
    const cleaned = text.replace(/^\uFEFF/, '');
    return parseCsvText(cleaned);
  }

  const buffer = await file.arrayBuffer();
  return parseSpreadsheetBuffer(buffer);
}

export async function fetchGoogleSheetTable(sheetUrl: string): Promise<ParsedTableResult> {
  const { data, error } = await apiClient.functions.invoke('fetch-google-sheet', {
    body: { url: sheetUrl.trim() },
  });

  if (error) {
    throw new Error(error.message || 'Could not load Google Sheet.');
  }
  if (!data?.success || !data?.csv) {
    throw new Error(data?.message || 'Google Sheet did not return valid CSV data.');
  }
  return parseCsvText(String(data.csv));
}

export async function downloadBulkTemplate(
  dataset: BulkImportDataset,
  format: 'xlsx' | 'csv',
): Promise<void> {
  const spec = BULK_DATASET_SPECS[dataset];
  const filename = `${spec.templateBaseName}.${format}`;

  if (format === 'csv') {
    const csv = buildTemplateCsv(dataset);
    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }
    const docDir = (FileSystem as any).documentDirectory || '';
    const fileUri = docDir + filename;
    await FileSystem.writeAsStringAsync(fileUri, csv);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri);
    }
    return;
  }

  const wb = buildTemplateWorkbook(dataset);
  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });

  if (Platform.OS === 'web') {
    const uri = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${base64}`;
    const a = document.createElement('a');
    a.href = uri;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const docDir = (FileSystem as any).documentDirectory || '';
  const fileUri = docDir + filename;
  const encType = (FileSystem as any).EncodingType?.Base64 || 'base64';
  await FileSystem.writeAsStringAsync(fileUri, base64, { encoding: encType });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri);
  }
}

export async function fetchBulkValidationContext(
  dataset: BulkImportDataset,
  tenantId: string,
  festivalId: string,
  defaultOrganisationId?: string | null,
): Promise<BulkValidationContext> {
  const ctx: BulkValidationContext = {
    tenantId,
    festivalId,
    defaultOrganisationId,
  };

  if (dataset === 'participants') {
    const [orgsRes, partsRes] = await Promise.all([
      apiClient.rpc('get_visible_organisations', { p_tenant_id: tenantId }),
      apiClient
        .from('participants')
        .select('name, dob, chest_number')
        .eq('tenant_id', tenantId)
        .eq('festival_id', festivalId),
    ]);
    const visibleOrgs = Array.isArray(orgsRes.data)
      ? orgsRes.data.filter((org: any) => !org?.archived_at)
      : [];
    ctx.organisations = visibleOrgs as any[];
    ctx.existingParticipants = (partsRes.data || []) as any[];
  } else if (dataset === 'items') {
    const itemsRes = await apiClient
      .from('items')
      .select('id, item_code, item_name_en, item_name_ml')
      .eq('tenant_id', tenantId)
      .eq('festival_id', festivalId);
    ctx.existingItems = (itemsRes.data || []) as any[];
  } else if (dataset === 'venues') {
    const venuesRes = await apiClient
      .from('venues')
      .select('id, name')
      .eq('tenant_id', tenantId);
    ctx.existingVenues = (venuesRes.data || []) as any[];
  } else if (dataset === 'schedules') {
    const [itemsRes, venuesRes, schedRes] = await Promise.all([
      apiClient
        .from('items')
        .select('id, item_code, item_name_en, item_name_ml')
        .eq('tenant_id', tenantId)
        .eq('festival_id', festivalId),
      apiClient.from('venues').select('id, name').eq('tenant_id', tenantId),
      apiClient
        .from('schedules')
        .select('venue_id, start_time, end_time')
        .eq('tenant_id', tenantId)
        .eq('festival_id', festivalId),
    ]);
    ctx.existingItems = (itemsRes.data || []) as any[];
    ctx.existingVenues = (venuesRes.data || []) as any[];
    ctx.existingSchedules = (schedRes.data || []) as any[];
  }

  return ctx;
}

export async function commitBulkImport(
  dataset: BulkImportDataset,
  validatedRows: BulkValidatedRow[],
  tenantId: string,
  festivalId: string,
  actorUserId?: string | null,
): Promise<BulkImportSummary> {
  const ready = validatedRows.filter((r) => r.errors.length === 0 && r.payload);
  const failed = validatedRows
    .filter((r) => r.errors.length > 0 || !r.payload)
    .map((r) => ({
      rowNumber: r.rowNumber,
      label: r.displayPrimary,
      reasons: r.errors.length > 0 ? r.errors : ['Row could not be prepared'],
    }));

  let imported = 0;
  const CHUNK_SIZE = 30;

  for (let i = 0; i < ready.length; i += CHUNK_SIZE) {
    const batchRows = ready.slice(i, i + CHUNK_SIZE);
    const chunk = batchRows.map((r) => r.payload!);
    const { data, error } = await apiClient.from(dataset).insert(chunk).select('id');
    if (!error) {
      imported += Array.isArray(data) ? data.length : chunk.length;
      continue;
    }

    // Fallback to row-by-row insert so valid rows still commit and exact failing rows are reported
    for (const row of batchRows) {
      const singleRes = await apiClient.from(dataset).insert(row.payload!).select('id');
      if (singleRes.error) {
        failed.push({
          rowNumber: row.rowNumber,
          label: row.displayPrimary,
          reasons: [singleRes.error.message || `Failed to save ${dataset} record`],
        });
      } else {
        imported += 1;
      }
    }
  }

  if (imported === 0 && ready.length > 0 && failed.length > 0) {
    const firstReason = failed[failed.length - 1]?.reasons?.[0] || `Could not save ${dataset} records.`;
    throw new Error(firstReason);
  }

  try {
    await apiClient.from('import_sessions').insert({
      tenant_id: tenantId,
      festival_id: festivalId,
      import_type: dataset,
      status: failed.length > 0 ? 'completed_with_warnings' : 'completed',
      total_rows: validatedRows.length,
      processed_rows: imported,
      error_summary: JSON.stringify(failed.slice(0, 50)),
      created_by: actorUserId || null,
    });
  } catch {
    // Do not fail completed import if audit insert is unavailable
  }

  return {
    dataset,
    imported,
    skipped: failed.length,
    errors: failed,
  };
}
