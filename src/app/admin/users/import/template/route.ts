// The policyholder import template: GET /admin/users/import/template?format=xlsx|csv. Column names and three
// example rows (made-up people, example.com emails, policy numbers the import refuses as examples). Built on each
// request from the same column list the import reads, so the template and the checks never drift apart.

import { getActor } from '@/server/session';
import { IMPORT_COLUMNS, templateRows } from '@/server/import/policyholders';
import { writeXlsx } from '@/server/import/xlsx';
import { writeCsv } from '@/server/import/spreadsheet';

export const dynamic = 'force-dynamic';

const ALLOWED = new Set(['user_admin', 'security_admin', 'compliance_auditor']);

export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor) return Response.redirect(new URL(`/sign-in?portal=admin&next=${encodeURIComponent('/admin/users/import')}`, request.url), 303);
  if (actor.userKind !== 'admin' || !actor.roles.some((r) => ALLOWED.has(r))) return new Response('Not found', { status: 404 });

  const format = new URL(request.url).searchParams.get('format') === 'csv' ? 'csv' : 'xlsx';
  const rows = templateRows();
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (format === 'csv') {
    return new Response(writeCsv(rows), {
      headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="policyholder-import-template.csv"' },
    });
  }
  const book = writeXlsx(rows, { sheetName: 'Policyholders', columnWidths: IMPORT_COLUMNS.map((c) => c.width) });
  return new Response(new Uint8Array(book), {
    headers: {
      ...headers,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="policyholder-import-template.xlsx"',
    },
  });
}
