import { notFound } from 'next/navigation';
import { formatDateTime, getLocale } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerDocuments, customerUploadChecklist } from '@/server/read/customer';
import { Alert, Card, CardBody, CardHeader, DocumentCard, EmptyState, PageHeader } from '@/ui';
import { UploadForm } from './UploadForm';

export default async function DocumentsPage({ params }: { params: Promise<{ claimNo: string }> }) {
  const [{ claimNo }, actor, locale] = await Promise.all([params, requirePortal('customer'), getLocale()]);
  const record = await read((db, at) => customerDocuments(db, actor, claimNo, at.toISOString()));
  if (!record) notFound();
  const checklist = await read((db) => customerUploadChecklist(db, record.claim.line, record.claim.type));
  const canUpload = !['closed', 'withdrawn', 'rejected', 'paid'].includes(record.claim.status);
  const hi = locale === 'hi';
  const title = hi ? 'क्लेम के दस्तावेज़' : 'Claim documents';
  return (
    <div className="pg">
      <PageHeader title={title} breadcrumbs={[{ label: claimNo, href: `/c/claims/${claimNo}` }, { label: title }]} />
      {canUpload ? (
        <Card>
          <CardHeader title={hi ? 'दस्तावेज़ अपलोड करें' : 'Upload a document'} icon="plus" />
          <CardBody>
            <UploadForm claimNo={claimNo} checklist={checklist} locale={locale} />
          </CardBody>
        </Card>
      ) : null}
      {record.queries.filter((q) => q.addressedTo === 'customer' && q.status === 'open').map((query) => (
        <Alert key={query.id} tone="warning" title={hi ? 'आपसे माँगे गए दस्तावेज़' : 'Requested from you'}>
          {query.deadlineAt ? <p>{hi ? 'इस समय तक भेजें' : 'Send by'} {formatDateTime(query.deadlineAt, locale)}</p> : null}
          <ul>{query.items.map((item, i) => <li key={i}>{item.label}{item.why ? ` · ${item.why}` : ''}</li>)}</ul>
        </Alert>
      ))}
      {record.documents.length ? (
        <ul className="pg-list" role="list">
          {record.documents.map((document) => (
            <li key={document.id}>
              <DocumentCard docType={document.docType} fileName={document.fileName} version={document.version} receivedAt={document.uploadedAt}
                state={document.state === 'verified' || document.state === 'readable' ? document.state : document.state === 'received' ? 'received' : 'unreadable'}
                trust={document.trust === 'gallery' || document.trust === 'live_capture' ? document.trust : undefined} locale={locale} />
            </li>
          ))}
        </ul>
      ) : <Card><CardBody><EmptyState title={hi ? 'कोई दस्तावेज़ प्राप्त नहीं हुआ' : 'No documents received'} compact /></CardBody></Card>}
    </div>
  );
}
