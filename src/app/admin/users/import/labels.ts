// Labels for import batch statuses, shared by the import list and the batch page.
import type { StatusTone } from '@/ui';
import type { ImportBatchStatus } from '@/server/read/people';

export const BATCH_STATUS: Record<ImportBatchStatus, { label: string; tone: StatusTone }> = {
  pending_approval: { label: 'Waiting for approval', tone: 'info' },
  approved: { label: 'Imported', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'neutral' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};
