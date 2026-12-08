import { now as clockNow } from '@/server/clock';
// C16 Disclosure health-check: declare conditions mid-term, see waiting-period clocks and moratorium status.
import { getLocale, formatDate, formatRelative } from '@/i18n';
import { read } from '@/server/command';
import { requirePortal } from '@/server/portal';
import { customerDisclosures } from '@/server/read/customer';
import { Card, CardBody, CardHeader, PageHeader, StatusChip, StatTile, EmptyState, Alert, Badge, Icon, type StatusTone } from '@/ui';
import { localTitle } from '@/app/c/_components/page-title';
import { DeclareForm } from './DeclareForm';

export const generateMetadata = () => localTitle('Disclosure health-check', 'स्वास्थ्य जानकारी अपडेट');
export const dynamic = 'force-dynamic';

const TONE: Record<string, StatusTone> = { accepted: 'good', accepted_with_waiting: 'warning', pending_review: 'info', referred: 'warning' };

export default async function DisclosuresPage() {
  const actor = await requirePortal('customer');
  const [locale, data] = await Promise.all([getLocale(), read((db) => customerDisclosures(db, actor))]);
  const hi = locale === 'hi';
  const now = (await clockNow()).getTime();
  const all = data.members.flatMap((m) => m.disclosures);
  const waiting = all.filter((d) => d.waitingUntil && Date.parse(d.waitingUntil) > now).length;
  const review = all.filter((d) => d.status === 'pending_review' || d.status === 'referred').length;

  return (
    <div className="pg">
      <PageHeader title={hi ? 'स्वास्थ्य जानकारी अपडेट' : 'Disclosure health-check'} subtitle={hi ? 'नई स्वास्थ्य स्थिति बताएँ ताकि क्लेम के समय कोई रुकावट न हो। प्रतीक्षा अवधि यहाँ दिखती है।' : 'Tell us about a new health condition so a claim is never held up later. Waiting-period clocks show here.'} />

      <Alert tone="info" icon="info">{hi ? 'सही और समय पर जानकारी देने से क्लेम तेज़ी से निपटते हैं। छिपाई गई जानकारी क्लेम अस्वीकृति का कारण बन सकती है।' : 'Accurate, timely disclosure keeps claims smooth. Undisclosed conditions are a common reason claims are declined.'}</Alert>

      {data.members.length ? (
        <>
        <section className="cp-kpis" aria-label={hi ? 'सारांश' : 'Summary'}>
          <StatTile icon="users" label={hi ? 'कवर किए गए सदस्य' : 'Members covered'} value={data.members.length} />
          <StatTile icon="clipboard" label={hi ? 'घोषणाएँ' : 'Declarations'} value={all.length} />
          <StatTile icon="clock" label={hi ? 'प्रतीक्षा अवधि जारी' : 'In a waiting period'} value={waiting} tone={waiting ? 'warning' : undefined} />
          <StatTile icon="eye" label={hi ? 'समीक्षा में' : 'Under review'} value={review} tone={review ? 'info' : undefined} />
        </section>
        <div className="cp-cols cp-cols--stack">
          <div className="pg-stack">
            {data.members.map((m) => (
              <Card key={m.id}>
                <CardHeader title={`${m.name} · ${relationLabel(m.relation, hi)}`} subtitle={`${m.plan} · ${m.policyNo}`} level={3} />
                <CardBody className="pg-stack">
                  {m.preExisting.length ? (
                    <div className="pg-cluster">
                      <span className="pg-small pg-muted">{hi ? 'दर्ज स्थितियाँ:' : 'On record:'}</span>
                      {m.preExisting.map((c) => <Badge key={c}>{c}</Badge>)}
                    </div>
                  ) : null}
                  {m.disclosures.length ? (
                    <ul className="pg-list pg-list--divided" role="list">
                      {m.disclosures.map((d, i) => {
                        const waiting = d.waitingUntil && Date.parse(d.waitingUntil) > now;
                        return (
                          <li key={i} className="pg-cluster pg-cluster--between">
                            <span className="pg-stack pg-stack--tight">
                              <strong>{d.condition}</strong>
                              <span className="pg-small pg-muted">{hi ? 'घोषित' : 'Declared'} {formatDate(d.declaredAt, locale)}{d.diagnosedOn ? ` · ${hi ? 'निदान' : 'diagnosed'} ${formatDate(d.diagnosedOn, locale)}` : ''}</span>
                            </span>
                            <span className="pg-stack pg-stack--tight" style={{ alignItems: 'flex-end' }}>
                              <StatusChip tone={TONE[d.status] ?? 'neutral'} size="sm">{statusLabel(d.status, hi)}</StatusChip>
                              {waiting ? <span className="pg-small pg-muted">{hi ? 'प्रतीक्षा अवधि' : 'Waiting until'} {formatDate(d.waitingUntil!, locale)} ({formatRelative(d.waitingUntil!, locale, now)})</span> : null}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="pg-small pg-muted">{hi ? 'इस सदस्य के लिए कोई घोषणा नहीं।' : 'No declarations for this member.'}</p>}
                </CardBody>
              </Card>
            ))}
          </div>
          <aside className="cp-side">
            <Card className="cp-sticky">
              <CardHeader title={hi ? 'नई स्थिति बताएँ' : 'Declare a condition'} icon="plus" level={3} />
              <CardBody><DeclareForm locale={locale} members={data.members.map((m) => ({ id: m.id, name: m.name, policyNo: m.policyNo }))} /></CardBody>
            </Card>
            <Card tone="muted">
              <CardHeader title={hi ? 'क्यों बताना ज़रूरी है' : 'Why this matters'} icon="info" level={3} />
              <CardBody>
                <ul className="cp-points" role="list">
                  {(hi
                    ? [['shield-check', 'क्लेम में रुकावट नहीं', 'पहले से बताई गई स्थिति पर क्लेम के समय सवाल कम उठते हैं।'], ['clock', 'प्रतीक्षा अवधि दिखती है', 'हर स्थिति की प्रतीक्षा अवधि यहाँ साफ़ दिखती है।'], ['user-check', 'हर सदस्य के लिए', 'परिवार के हर सदस्य की जानकारी अलग से दर्ज होती है।']]
                    : [['shield-check', 'Fewer surprises at claim time', 'Conditions you declared early raise fewer questions later.'], ['clock', 'Waiting periods are clear', 'Each condition shows its waiting period here.'], ['user-check', 'Per family member', 'Each member has their own record.']]
                  ).map(([icon, title, body]) => (
                    <li key={title}><Icon name={icon as 'clock'} size={18} className="cp-points__icon" /><span className="cp-points__body"><span className="cp-points__title">{title}</span><span className="pg-small pg-muted">{body}</span></span></li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </aside>
        </div>
        </>
      ) : <EmptyState title={hi ? 'कोई सक्रिय स्वास्थ्य पॉलिसी नहीं' : 'No active health policy'} body={hi ? 'यह सुविधा स्वास्थ्य पॉलिसी के सदस्यों के लिए है।' : 'This is for members on a health policy.'} icon="heart-pulse" />}
    </div>
  );
}

function relationLabel(r: string, hi: boolean) { return (hi ? { self: 'स्वयं', spouse: 'जीवनसाथी', son: 'पुत्र', daughter: 'पुत्री', father: 'पिता', mother: 'माता' } : {} as Record<string, string>)[r] ?? r; }
function statusLabel(s: string, hi: boolean) { return (hi ? { accepted: 'स्वीकृत', accepted_with_waiting: 'प्रतीक्षा अवधि के साथ', pending_review: 'समीक्षा लंबित', referred: 'संदर्भित' } : { accepted: 'Accepted', accepted_with_waiting: 'Accepted with waiting period', pending_review: 'Under review', referred: 'Referred' } as Record<string, string>)[s] ?? s; }
