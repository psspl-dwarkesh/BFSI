// C15 Policy changes: the customer asks to fix a detail, add a member or vehicle, cancel or reinstate a policy, and
// tracks each request. Changes go to a person; nothing on the policy moves until staff complete the request.
import { getLocale } from '@/i18n';
import { formatDate } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerPolicies, customerServiceRequests } from '@/server/read/customer';
import { Alert, Card, CardBody, CardHeader, EmptyState, PageHeader, StatusChip } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { PolicyChangeForm } from './PolicyChangeForm';

export const generateMetadata = () => localTitle('Policy changes', 'पॉलिसी में बदलाव');
export const dynamic = 'force-dynamic';

const KIND_LABELS: Record<string, [string, string]> = {
  correction: ['Correction', 'सुधार'], endorsement: ['Add-on or endorsement', 'ऐड-ऑन या एंडोर्समेंट'],
  cancellation: ['Cancellation', 'रद्दीकरण'], reinstatement: ['Reinstatement', 'पुनः चालू'],
  contact_change: ['Contact change', 'संपर्क बदलाव'], nominee_change: ['Nominee change', 'नॉमिनी बदलाव'],
  port_in: ['Port in', 'पोर्ट इन'], port_out: ['Port out', 'पोर्ट आउट'],
};
const STATUS_LABELS: Record<string, [string, string]> = {
  open: ['Received', 'प्राप्त'], in_progress: ['In progress', 'प्रगति पर'], completed: ['Done', 'पूरा'],
  rejected: ['Could not be done', 'नहीं हो सका'], withdrawn: ['Withdrawn', 'वापस लिया'],
};
const STATUS_TONE: Record<string, 'good' | 'warning' | 'neutral' | 'critical'> = {
  open: 'warning', in_progress: 'warning', completed: 'good', rejected: 'critical', withdrawn: 'neutral',
};

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ kind?: string; policy?: string }> }) {
  const query = await searchParams;
  const actor = await requirePortal('customer');
  const hi = (await getLocale()) === 'hi';
  const { policies, requests } = await read(async (db) => ({
    policies: await customerPolicies(db, actor),
    requests: await customerServiceRequests(db, actor),
  }));
  const options = policies.map((p) => ({ policyNo: p.policyNo, label: `${p.policyNo} · ${p.plan}` }));

  return (
    <div className="pg">
      <PageHeader title={hi ? 'पॉलिसी में बदलाव' : 'Policy changes'} subtitle={hi ? 'कोई जानकारी ठीक कराएँ, सदस्य या वाहन जोड़ें, या पॉलिसी रद्द या दोबारा चालू कराएँ। हर अनुरोध पर एक व्यक्ति काम करता है।' : 'Fix a detail, add a member or vehicle, or cancel or reinstate a policy. A person handles every request.'} />
      <Alert tone="info" compact icon="shield">{hi ? 'पॉलिसी में कोई बदलाव तब तक नहीं होता जब तक हमारी टीम उसे पूरा न कर दे।' : 'Nothing on the policy changes until our team completes the request.'}</Alert>
      <div className="cp-cols cp-cols--wide-side cp-cols--stack">
        <Card>
          <CardHeader title={hi ? 'नया अनुरोध' : 'Raise a request'} icon="plus" level={2} />
          <CardBody>
            <PolicyChangeForm policies={options} locale={hi ? 'hi' : 'en'}
              initialKind={['correction', 'nominee', 'endorsement', 'cancellation', 'reinstatement'].includes(query.kind ?? '') ? query.kind : undefined}
              initialPolicy={options.some((o) => o.policyNo === query.policy) ? query.policy : undefined} />
          </CardBody>
        </Card>
        <aside className="cp-side">
          <Card>
            <CardHeader title={hi ? 'आपके अनुरोध' : 'Your requests'} icon="list" level={2} />
            <CardBody>
              {requests.length ? (
                <ul className="pg-list pg-list--divided" role="list">
                  {requests.map((r) => (
                    <li key={r.requestNo} className="pg-stack pg-stack--tight">
                      <div className="pg-cluster pg-cluster--between">
                        <span><strong className="pg-num">{r.requestNo}</strong> <span className="pg-muted">· {(KIND_LABELS[r.kind] ?? [r.kind, r.kind])[hi ? 1 : 0]}</span></span>
                        <StatusChip tone={STATUS_TONE[r.status] ?? 'neutral'} size="sm">{(STATUS_LABELS[r.status] ?? [r.status, r.status])[hi ? 1 : 0]}</StatusChip>
                      </div>
                      {r.summary ? <p className="pg-small">{r.summary}</p> : null}
                      <p className="pg-small pg-muted">{r.policyNo ? `${r.policyNo} · ` : ''}{formatDate(r.raisedAt)}</p>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title={hi ? 'अभी कोई अनुरोध नहीं' : 'No requests yet'} body={hi ? 'यहाँ आपके भेजे गए बदलाव के अनुरोध दिखेंगे।' : 'Change requests you send will show here.'} icon="list" compact />}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}
