import React from 'react';
import { BulkImportCenter } from '@/components/import/BulkImportCenter';

export default function ImportParticipants() {
  return <BulkImportCenter initialDataset="participants" backHref="/(admin)/participants" />;
}
