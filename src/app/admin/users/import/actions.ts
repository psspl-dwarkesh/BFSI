'use server';
// A1 Import policyholders: upload and check a file (staged for a second person), approve, reject or withdraw a
// batch, and reveal one row's contact details with a logged reason. Every rule is enforced again in the domain.

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { command, read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { isoDate } from '@/server/clock';
import {
  approvePolicyholderImport, checkRowsWithCore, rejectPolicyholderImport, revealImportRow, stagePolicyholderImport, withdrawPolicyholderImport,
  IMPORT_ROLES,
} from '@/server/domain/people';
import { readSpreadsheet, SpreadsheetError } from '@/server/import/spreadsheet';
import { IMPORT_LIMITS, checkRow, checkWithinFile, mapHeader, type ProductRef } from '@/server/import/policyholders';
import type { RevealResult } from '@/ui';

export type UploadState = { error: string; details?: string[] } | null;

const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

export async function uploadPolicyholderFile(_previous: UploadState, form: FormData): Promise<UploadState> {
  await requirePageRole('admin', ...IMPORT_ROLES);
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose the filled-in template to upload.' };
  if (file.size > IMPORT_LIMITS.maxBytes) return { error: `The file is ${kb(file.size)}. Files can be up to ${kb(IMPORT_LIMITS.maxBytes)}. Split it into smaller files.` };
  const name = (file.name || 'policyholders').replace(/[^\w .()-]/g, '_').slice(0, 200);
  if (/\.xls$/i.test(name)) return { error: 'This is an older Excel file (.xls). In Excel choose Save As, then Excel Workbook (.xlsx) or CSV, and upload that.' };

  const bytes = new Uint8Array(await file.arrayBuffer());
  let sheet: ReturnType<typeof readSpreadsheet>;
  try {
    sheet = readSpreadsheet(bytes, { maxRows: IMPORT_LIMITS.maxRows });
  } catch (error) {
    if (error instanceof SpreadsheetError) return { error: error.message };
    throw error;
  }
  const [head, ...body] = sheet.rows;
  if (!head) return { error: 'The file is empty. Use the template and add one row per policy.' };
  const header = mapHeader(head.cells);
  if (header.missing.length) {
    return { error: 'Some columns the import needs are missing. Start from the template.', details: header.missing.map((c) => `Missing column: ${c.header}`) };
  }
  if (header.repeated.length) return { error: `A column appears twice: ${header.repeated.join(', ')}. Keep one of each.` };
  if (!body.length) return { error: 'The file has the column names but no policyholders. Add one row per policy.' };
  if (body.length > IMPORT_LIMITS.maxRows) return { error: `The file has ${body.length} rows. Upload up to ${IMPORT_LIMITS.maxRows} at a time.` };

  const { today, products } = await read(async (db, at) => ({
    today: isoDate(at),
    products: await db.query<ProductRef>('select code, line, name from insure.products order by code'),
  }));
  const checked = body.map((r) => checkRow(r.rowNo, r.cells, header, { today, products }));
  checkWithinFile(checked);
  // Ask the core policy system before the transaction opens, so its answer time never holds a database connection.
  const core = await checkRowsWithCore(checked, today);

  const result = await command('people.import_stage', (ctx) => stagePolicyholderImport(ctx, {
    fileName: name, format: sheet.format, bytes, rows: core.rows, coreSource: core.source, coreSystem: core.system, ignoredColumns: header.unknown,
  }));
  if (!result.ok) return { error: result.error };
  revalidatePath('/admin/users/import');
  revalidatePath('/admin/users');
  redirect(`/admin/users/import/${result.data.batchNo}`);
}

const decideFields = z.object({
  batchNo: z.string().regex(/^IMP-\d+$/),
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});

export async function decidePolicyholderImport(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', ...IMPORT_ROLES);
  const parsed = decideFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'Choose approve or reject.';
  const { batchNo, decision, note } = parsed.data;
  const result = decision === 'approve'
    ? await command('people.import_approve', (ctx) => approvePolicyholderImport(ctx, batchNo, note ?? ''))
    : await command('people.import_reject', (ctx) => rejectPolicyholderImport(ctx, batchNo, note ?? ''));
  if (!result.ok) return result.error;
  revalidatePath(`/admin/users/import/${batchNo}`);
  revalidatePath('/admin/users/import');
  revalidatePath('/admin/users');
  return null;
}

const withdrawFields = z.object({ batchNo: z.string().regex(/^IMP-\d+$/), note: z.string().trim().max(500).optional() });

export async function withdrawPolicyholderImportAction(_previous: string | null, form: FormData): Promise<string | null> {
  await requirePageRole('admin', ...IMPORT_ROLES);
  const parsed = withdrawFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return 'That batch could not be found.';
  const result = await command('people.import_withdraw', (ctx) => withdrawPolicyholderImport(ctx, parsed.data.batchNo, parsed.data.note ?? ''));
  if (!result.ok) return result.error;
  revalidatePath(`/admin/users/import/${parsed.data.batchNo}`);
  revalidatePath('/admin/users/import');
  return null;
}

/** Shows one staged row's mobile, email and date of birth. The reason is logged before anything is returned. */
export async function revealImportRowAction(batchNo: string, rowNo: number, reason: string): Promise<RevealResult> {
  await requirePageRole('admin', ...IMPORT_ROLES);
  if (!/^IMP-\d+$/.test(batchNo) || !Number.isInteger(rowNo) || rowNo < 1) return { error: 'That row could not be found.' };
  const result = await command('people.import_reveal', (ctx) => revealImportRow(ctx, batchNo, rowNo, reason));
  if (!result.ok) return { error: result.error };
  const d = result.data;
  return { value: `${d.mobile} · ${d.email} · born ${d.dob}` };
}
