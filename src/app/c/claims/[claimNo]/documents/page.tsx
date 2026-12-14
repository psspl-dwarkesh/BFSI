import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerDocuments, customerUploadChecklist } from '@/server/read/customer';
import { Alert, Card, CardBody, CardHeader, DocumentCard, EmptyState, PageHeader, StatTile } from '@/ui';
import { customerReadingNote } from '@/lib/document-reading';
import { localTitle } from '@/app/c/_components/page-title';
import { UploadForm } from './UploadForm';

export const generateMetadata = async ({ params }: { params: Promise<{ claimNo: string }> }) =>
  localTitle('Claim documents', 'क्लेम के दस्तावेज़', (await params).claimNo);

export default async function DocumentsPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const record = await read((db, at) => customerDocuments(db, actor, claimNo, at.toISOString()));
  if (!record) notFound();
  const checklist = await read((db) => customerUploadChecklist(db, record.claim.line, record.claim.type));
  const canUpload = !['closed', 'withdrawn', 'rejected', 'paid'].includes(record.claim.status);
  const hi = locale === 'hi';
  const title = hi ? 'क्लेम के दस्तावेज़' : 'Claim documents';
  const openQueries = record.queries.filter((q) => q.addressedTo === 'customer' && q.status === 'open');
  const readable = record.documents.filter((d) => d.state === 'verified' || d.state === 'readable').length;
  // Before anyone raises a query, the required documents still missing are the ones the claim waits for.
  const usable = new Set(record.documents.filter((d) => d.state !== 'unreadable' && d.state !== 'rejected_infected').map((d) => d.checklistCode));
  const asked = new Set(openQueries.flatMap((q) => q.items.map((i) => i.code)));
  const waitingForDocs = record.claim.type !== 'cashless' && ['registered', 'documents_pending', 'reopened'].includes(record.claim.status);
  const required = waitingForDocs ? checklist.filter((c) => c.mandatory && !usable.has(c.code) && !asked.has(c.code)) : [];
  const stillNeeded = required.length + openQueries.reduce((n, q) => n + q.items.length, 0);
  return (
    <div className="pg">
      <PageHeader title={title} subtitle={hi ? 'भेजे गए दस्तावेज़ और जो हमें अभी चाहिए।' : 'What you have sent and what we still need.'} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]} />
      <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
        <StatTile icon="paperclip" label={hi ? 'प्राप्त दस्तावेज़' : 'Received'} value={record.documents.length} />
        <StatTile icon="check-circle" label={hi ? 'पढ़ने योग्य या सत्यापित' : 'Readable or verified'} value={readable} />
        <StatTile icon="clipboard" label={hi ? 'हमें अभी चाहिए' : 'Still needed'} value={stillNeeded} tone={stillNeeded ? 'warning' : undefined} />
      </section>
      {required.length ? (
        <Alert tone="info" title={hi ? 'क्लेम आगे बढ़ाने के लिए ये भेजें' : 'Send these so we can assess your claim'}>
          <ul>{required.map((item) => <li key={item.code}>{item.label}{item.why ? ` · ${item.why}` : ''}</li>)}</ul>
        </Alert>
      ) : null}
      {openQueries.map((query) => (
        <Alert key={query.id} tone="warning" title={hi ? 'आपसे माँगे गए दस्तावेज़' : 'Requested from you'}>
          {query.deadlineAt ? <p>{hi ? 'इस समय तक भेजें' : 'Send by'} {formatDateTime(query.deadlineAt, locale)}</p> : null}
          <ul>{query.items.map((item, i) => {
            // Hindi when the item carries it; items from before Hindi was stored stay in English.
            const inHindi = hi && Boolean(item.labelHi);
            const label = inHindi ? item.labelHi : item.label;
            const why = inHindi ? (item.whyHi || item.why) : item.why;
            return <li key={i}>{label}{why ? ` · ${why}` : ''}</li>;
          })}</ul>
        </Alert>
      ))}
      <div className={canUpload ? 'cp-cols cp-cols--wide-side' : 'pg'}>
        <section aria-label={hi ? 'प्राप्त दस्तावेज़' : 'Received documents'}>
          {record.documents.length ? (
            <ul className="pg-list" role="list">
              {record.documents.map((document) => (
                <li key={document.id}>
                  <DocumentCard docType={document.docType} fileName={document.fileName} version={document.version} receivedAt={document.uploadedAt}
                    state={document.state === 'verified' || document.state === 'readable' ? document.state : document.state === 'received' ? 'received' : 'unreadable'}
                    trust={document.trust === 'gallery' || document.trust === 'live_capture' ? document.trust : undefined} locale={locale}
                    note={customerReadingNote(document.extraction, document.state, locale)} />
                </li>
              ))}
            </ul>
          ) : <Card><CardBody><EmptyState title={hi ? 'कोई दस्तावेज़ प्राप्त नहीं हुआ' : 'No documents received'} compact /></CardBody></Card>}
        </section>
        {canUpload ? (
          <Card className="cp-sticky">
            <CardHeader title={hi ? 'दस्तावेज़ अपलोड करें' : 'Upload a document'} icon="plus" level={3} />
            <CardBody>
              <UploadForm claimNo={claimNo} checklist={checklist} locale={locale} />
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
