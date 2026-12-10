// Customer 360 search: find a customer by name, customer number, email or the mobile digits you already have.
// Read only, for staff who serve customers. Contact details stay masked. The full list respects no claim scope
// because a contact-centre agent must be able to find any policyholder, but only summary data is shown here.
import type { Metadata } from 'next';
import Link from 'next/link';
import { read } from '@/server/command';
import { requirePageRole } from '@/server/portal';
import { opsCustomerSearch } from '@/server/read/ops-customers';
import { Badge, Button, Card, CardBody, DataTable, EmptyState, Input, PageHeader, type DataTableColumn } from '@/ui';

export const metadata: Metadata = { title: 'Customer 360' };
export const dynamic = 'force-dynamic';

export default async function OpsCustomersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requirePageRole('ops', 'contact_centre', 'claims_manager', 'retention_specialist', 'grievance_officer', 'renewal_ops');
  const sp = await searchParams;
  const query = (Array.isArray(sp.q) ? sp.q[0] : sp.q ?? '').trim();
  const results = query.length >= 2 ? await read((db) => opsCustomerSearch(db, query)) : [];

  const columns: DataTableColumn<(typeof results)[number]>[] = [
    { key: 'name', header: 'Customer', rowHeader: true, render: (r) => <Link href={`/ops/customers/${encodeURIComponent(r.partyNo)}`}>{r.name}</Link> },
    { key: 'partyNo', header: 'Customer no.', render: (r) => <span className="pg-num">{r.partyNo}</span> },
    { key: 'city', header: 'City', hideBelow: 'sm', render: (r) => r.city ?? '—' },
    { key: 'mobile', header: 'Mobile', hideBelow: 'md', render: (r) => <span className="pg-num pg-muted">{r.mobileMasked}</span> },
    { key: 'policies', header: 'Policies', align: 'end', render: (r) => <span className="pg-num">{r.policies}</span> },
    { key: 'openClaims', header: 'Open claims', align: 'end', render: (r) => (r.openClaims ? <Badge tone="outline">{r.openClaims}</Badge> : <span className="pg-muted">0</span>) },
  ];

  return (
    <div className="pg">
      <PageHeader title="Customer 360" subtitle="Find a customer and see their policies, claims, renewals and complaints on one screen." />
      <Card>
        <CardBody>
          <form method="get" className="pg-cluster" role="search" aria-label="Find a customer">
            <Input name="q" label="Name, customer number, email or mobile" labelHidden defaultValue={query} placeholder="Name, customer number, email or mobile" autoComplete="off" maxLength={80} />
            <Button type="submit" variant="primary" icon="search">Search</Button>
          </form>
        </CardBody>
      </Card>

      {query.length >= 2 ? (
        <Card>
          <CardBody>
            <DataTable caption="Search results" captionHidden rowKey={(r) => r.partyNo} rows={results}
              empty={<EmptyState title="No customer found" body="Try the customer number, full name, or the mobile number." icon="users" compact />} columns={columns} />
          </CardBody>
        </Card>
      ) : (
        <EmptyState title="Search for a customer" body="Type at least two characters of a name, customer number, email or mobile." icon="search" />
      )}
    </div>
  );
}
