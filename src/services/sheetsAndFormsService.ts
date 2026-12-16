import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import { printHtmlDocument } from './credentialPrintService';
import {
  buildReadyFestivalFormHtml,
  READY_FESTIVAL_FORMS,
  type ReadyFormDefinition,
  type ReadyFormId,
} from '@/core/utils/credentialHtmlTemplates';

export {
  buildReadyFestivalFormHtml,
  READY_FESTIVAL_FORMS,
  type ReadyFormDefinition,
  type ReadyFormId,
};

export function exportRowsToSpreadsheet(params: {
  filenameBase: string;
  sheetName: string;
  rows: Record<string, unknown>[];
  format: 'xlsx' | 'csv';
}): { count: number; filename: string } {
  const safeRows = params.rows.length > 0 ? params.rows : [{ info: 'No records available' }];
  const ws = XLSX.utils.json_to_sheet(safeRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31));
  const filename = `${params.filenameBase}.${params.format}`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const out =
      params.format === 'csv'
        ? XLSX.utils.sheet_to_csv(ws)
        : XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob =
      params.format === 'csv'
        ? new Blob([out], { type: 'text/csv;charset=utf-8;' })
        : new Blob([out], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { count: params.rows.length, filename };
}

export async function printReadyFestivalForm(formId: ReadyFormId, festivalName: string): Promise<void> {
  const html = buildReadyFestivalFormHtml(formId, festivalName);
  await printHtmlDocument(html);
}
