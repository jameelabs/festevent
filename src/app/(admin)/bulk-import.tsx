import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BulkImportCenter } from '@/components/import/BulkImportCenter';
import type { BulkImportDataset } from '@/services/bulkImportService';

const VALID_DATASETS: BulkImportDataset[] = ['participants', 'items', 'venues', 'schedules'];

export default function BulkImportScreen() {
  const params = useLocalSearchParams<{ dataset?: string }>();
  const requested = typeof params.dataset === 'string' ? (params.dataset as BulkImportDataset) : 'participants';
  const initialDataset: BulkImportDataset = VALID_DATASETS.includes(requested) ? requested : 'participants';

  return <BulkImportCenter initialDataset={initialDataset} backHref="/(admin)" />;
}
