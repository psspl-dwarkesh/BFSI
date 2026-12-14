import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { requirePortal } from '@/server/portal';
import { CLAIM_STATUSES, RENEWAL_STATUSES, type ClaimStatus, type Portal } from '@/server/core/types';
import { getDictionary, getLocale, getTheme, LOCALE_NAMES } from '@/i18n';
import {
  Alert,
  Amount,
  Badge,
  BarChart,
  Breadcrumbs,
  Button,
  ButtonLink,
  Card,
  CardHeader,
  Checkbox,
  ClaimStatusChip,
  ComplianceFooter,
  ConsentToggle,
  CoolingOffBadge,
  CountBadge,
  DataTable,
  DemoBar,
  Dialog,
  DocumentCard,
  Donut,
  EmptyState,
  Field,
  FormActions,
  FormError,
  FormHint,
  FunnelChart,
  HeatMap,
  Icon,
  ICON_NAMES,
  Input,
  KeyValueList,
  KillSwitchConfirm,
  LanguageSwitch,
  LineItemTable,
  LiveRefresh,
  MakerCheckerDiff,
  MaskedField,
  Meter,
  OfferCard,
  OfflineBanner,
  PageHeader,
  Pagination,
  PortalShell,
  PrintButton,
  ProgressSteps,
  PromiseClock,
  QueueKeyboard,
  QueueRow,
  QueueTable,
  RadioGroup,
  RenewalStatusChip,
  Select,
  SessionExpiryWarning,
  SettlementHeadline,
  Skeleton,
  SkeletonCard,
  SkeletonTable,
  Sparkline,
  StatTile,
  StatusChip,
  SubmitButton,
  Tabs,
  Textarea,
  ThemeToggle,
  Timeline,
  VerifiedBadge,
  slaTone,
  type LineItem,
  type RevealResult,
  type ShellNavSection,
  type TimelineItem,
} from '@/ui';
import './design-system.css';

export const metadata: Metadata = {
  title: 'Design system',
  description: 'Abhaya Insurance UI kit: tokens, components and patterns.',
  robots: { index: false, follow: false },
};

const PORTALS: readonly Portal[] = ['customer', 'partner', 'ops', 'admin'];
const CONSENT_PURPOSES = ['renewal_reminders', 'service_updates', 'marketing', 'health_data'] as const;
type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
const CONSENT_CHANNEL: Record<ConsentPurpose, string> = {
  renewal_reminders: 'whatsapp',
  service_updates: 'sms',
  marketing: 'email',
  health_data: 'portal',
};
const COOKIE_OPTS = { path: '/', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax' as const };
const HOUR = 3_600_000;
const MIN = 60_000;
const DAY = 24 * HOUR;

/** Request time for sample data; kept outside components so render stays pure. */
function requestNow(): number {
  return Date.now();
}

// ------------------------------------------------------------------
// Demo Server Actions (state lives in ds_* cookies so the page shows real round trips)
// ------------------------------------------------------------------

async function revealAccount(reason: string): Promise<RevealResult> {
  'use server';
  if (typeof reason !== 'string' || reason.trim().length < 5) return { error: 'Please give a reason of at least 5 characters.' };
  await new Promise((r) => setTimeout(r, 400));
  return { value: '5010 0234 5599 30' };
}

async function setConsent(formData: FormData): Promise<void> {
  'use server';
  const purpose = String(formData.get('purpose') ?? '');
  if (!(CONSENT_PURPOSES as readonly string[]).includes(purpose)) return;
  const granted = formData.get('granted') === 'true';
  const store = await cookies();
  store.set(`ds_consent_${purpose}`, `${granted ? '1' : '0'}|${new Date().toISOString()}`, COOKIE_OPTS);
}

async function toggleStp(formData: FormData): Promise<void> {
  'use server';
  const target = formData.get('target');
  const confirmation = String(formData.get('confirmation') ?? '').trim();
  const store = await cookies();
  if (target === 'pause' && confirmation === 'PAUSE STP') store.set('ds_stp_paused', new Date().toISOString(), COOKIE_OPTS);
  if (target === 'resume' && confirmation === 'RESUME STP') store.delete('ds_stp_paused');
}

async function approveDemo(formData: FormData): Promise<void> {
  'use server';
  const id = String(formData.get('id') ?? '');
  if (!/^CLM-[A-Z]-\d{4}-\d{6}$/.test(id)) return;
  const store = await cookies();
  const current = (store.get('ds_approved')?.value ?? '').split(',').filter(Boolean);
  if (!current.includes(id)) current.push(id);
  store.set('ds_approved', current.slice(-20).join(','), COOKIE_OPTS);
}

async function resetDemo(): Promise<void> {
  'use server';
  const store = await cookies();
  for (const c of store.getAll()) if (c.name.startsWith('ds_')) store.delete(c.name);
}

async function demoSubmit(formData: FormData): Promise<void> {
  'use server';
  void formData;
  await new Promise((r) => setTimeout(r, 900));
}

async function noopAction(formData: FormData): Promise<void> {
  'use server';
  void formData;
  await new Promise((r) => setTimeout(r, 400));
}

async function extendSession(): Promise<{ expiresAt: string }> {
  'use server';
  return { expiresAt: new Date(Date.now() + 10 * MIN).toISOString() };
}

// ------------------------------------------------------------------
// Small page-local layout helpers
// ------------------------------------------------------------------

function Section({ id, title, description, children }: { id: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="section ds-section">
      <header className="stack gap-1">
        <h2 id={`${id}-title`}>{title}</h2>
        {description ? <p className="text-secondary measure">{description}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Specimen({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="ds-specimen" data-wide={wide ? '' : undefined}>
      <p className="ds-specimen__label">{label}</p>
      <div className="ds-specimen__body">{children}</div>
    </div>
  );
}

function Swatch({ token, use }: { token: string; use: string }) {
  return (
    <li className="ds-swatch">
      <span className="ds-swatch__chip" style={{ background: `var(${token})` }} aria-hidden="true" />
      <span className="stack gap-0">
        <code className="text-sm">{token}</code>
        <span className="text-xs text-secondary">{use}</span>
      </span>
    </li>
  );
}

// ------------------------------------------------------------------
// Page
// ------------------------------------------------------------------

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DesignSystemPage({ searchParams }: { searchParams: SearchParams }) {
  // A developer catalogue of the UI kit, not a product page: signed-in admins only, and never in production.
  if (process.env.NODE_ENV === 'production') notFound();
  await requirePortal('admin');
  const sp = await searchParams;
  const portalParam = typeof sp.portal === 'string' ? sp.portal : 'customer';
  const portal: Portal = (PORTALS as readonly string[]).includes(portalParam) ? (portalParam as Portal) : 'customer';
  const offsetMinutes = Math.max(-1440, Math.min(10080, Number.parseInt(typeof sp.offset === 'string' ? sp.offset : '0', 10) || 0));
  const offsetMs = offsetMinutes * MIN;
  const [locale, theme, store] = await Promise.all([getLocale(), getTheme(), cookies()]);
  const dict = getDictionary(locale);
  const now = requestNow();
  const clockNow = now + offsetMs;
  const at = (ms: number) => new Date(now + ms).toISOString();
  const qs = (p: Portal, off = offsetMinutes) => `/design-system?portal=${p}${off ? `&offset=${off}` : ''}`;

  const stpPausedAt = store.get('ds_stp_paused')?.value ?? null;
  const approved = new Set((store.get('ds_approved')?.value ?? '').split(',').filter(Boolean));
  const consent = Object.fromEntries(
    CONSENT_PURPOSES.map((p) => {
      const raw = store.get(`ds_consent_${p}`)?.value;
      const [flag, changed] = raw ? raw.split('|') : [p === 'marketing' ? '0' : '1', null];
      return [p, { granted: flag === '1', changedAt: changed ?? (p === 'health_data' ? at(-40 * DAY) : null) }];
    }),
  ) as Record<ConsentPurpose, { granted: boolean; changedAt: string | null }>;

  const users: Record<Portal, { name: string; roleLabel: string; persona?: string }> = {
    customer: { name: 'Meera Iyer', roleLabel: 'Policyholder' },
    partner: { name: 'Ravi Menon', roleLabel: 'Hospital insurance desk', persona: 'Sunrise Hospital' },
    ops: { name: 'Asha Rao', roleLabel: 'Claims processor' },
    admin: { name: 'Vikram Shah', roleLabel: 'Rules configurator' },
  };

  const sections: ShellNavSection[] = [
    {
      label: 'Design system',
      links: [
        { href: qs(portal), label: 'Overview', icon: 'layers' },
        { href: '#accents', label: 'Four front doors', icon: 'grid' },
      ],
    },
    {
      label: 'Foundations',
      links: [
        { href: '#colour', label: 'Colour', icon: 'sun' },
        { href: '#type', label: 'Type and spacing', icon: 'list' },
        { href: '#icons', label: 'Icons', icon: 'sparkle', badge: ICON_NAMES.length },
      ],
    },
    {
      label: 'Components',
      links: [
        { href: '#actions', label: 'Actions', icon: 'toggle' },
        { href: '#status', label: 'Status and trust', icon: 'shield-check' },
        { href: '#money', label: 'Money', icon: 'rupee' },
        { href: '#clocks', label: 'Clocks and timeline', icon: 'clock' },
        { href: '#documents', label: 'Documents', icon: 'file-text' },
        { href: '#queue', label: 'Queue', icon: 'inbox', badge: 6 },
        { href: '#data', label: 'Data display', icon: 'clipboard' },
        { href: '#charts', label: 'Charts', icon: 'chart' },
        { href: '#forms', label: 'Forms', icon: 'edit' },
        { href: '#feedback', label: 'Feedback', icon: 'bell' },
      ],
    },
  ];

  // ---------------- Sample data ----------------
  const lines: LineItem[] = [
    { id: 'l1', description: 'Room rent, single private AC (4 days)', category: 'Hospital bill', claimedPaise: 32_000_00, payablePaise: 24_000_00, reason: "Room rent above your plan's limit of ₹6,000 a day", clause: { label: 'Sec 4.2 Room rent cap', href: '#money' }, action: <ButtonLink href="#forms" variant="link" size="sm">{dict.actions.dispute}</ButtonLink> },
    { id: 'l2', description: 'Surgeon and anaesthetist fees', category: 'Hospital bill', claimedPaise: 45_000_00, payablePaise: 45_000_00 },
    { id: 'l3', description: 'Medicines and consumables', category: 'Pharmacy', claimedPaise: 18_600_00, payablePaise: 16_350_00, reason: 'Gloves, masks and other non-medical items are not covered', clause: { label: 'Annexure II, List I', href: '#money' }, action: <ButtonLink href="#forms" variant="link" size="sm">{dict.actions.dispute}</ButtonLink> },
    { id: 'l4', description: 'Diagnostics (MRI knee, blood tests)', category: 'Diagnostics', claimedPaise: 12_000_00, payablePaise: 12_000_00 },
    { id: 'l5', description: 'Pre-hospitalisation consultation', category: 'Pre-hospitalisation', claimedPaise: 3_000_00, payablePaise: 3_000_00 },
    { id: 'l6', description: 'Registration and admission charges', category: 'Hospital bill', claimedPaise: 1_500_00, payablePaise: 0, reason: 'Administrative charges are not payable under any plan', clause: { label: 'Annexure II, item 18', href: '#money' }, action: <ButtonLink href="#forms" variant="link" size="sm">{dict.actions.dispute}</ButtonLink> },
    { id: 'l7', description: 'Road ambulance', category: 'Transport', claimedPaise: 4_500_00, payablePaise: 2_000_00, reason: 'Ambulance cover is up to ₹2,000 per hospitalisation', clause: { label: 'Sec 3.7 Road ambulance', href: '#money' }, action: <ButtonLink href="#forms" variant="link" size="sm">{dict.actions.dispute}</ButtonLink> },
  ];
  const claimed = lines.reduce((s, l) => s + l.claimedPaise, 0);
  const payable = lines.reduce((s, l) => s + l.payablePaise, 0);

  const timeline: TimelineItem[] = [
    { id: 't1', state: 'done', at: at(-2 * DAY), title: 'Claim registered', actorLabel: 'by you, in the app' },
    { id: 't2', state: 'done', at: at(-2 * DAY + 70 * MIN), title: 'All 4 documents received and readable', actorLabel: 'by rule DOC-3 (automatic check)' },
    { id: 't3', state: 'done', at: at(-26 * HOUR), title: 'Moved to assessment', actorLabel: 'by rule STP-7' },
    {
      id: 't4',
      state: 'current',
      at: at(-3 * HOUR),
      title: 'Medical review',
      actorLabel: 'by Dr. Kavita Menon (Medical officer)',
      detail: 'Checking the discharge summary against the procedure billed. Nothing is needed from you right now.',
    },
    { id: 't5', state: 'upcoming', at: at(5 * HOUR), title: 'Decision and settlement sheet' },
    { id: 't6', state: 'upcoming', at: at(DAY + 2 * HOUR), title: 'Money in your bank account' },
  ];

  const queue = [
    { id: 'CLM-M-2026-001877', who: 'Arjun Nair', line: 'Motor · own damage', status: 'documents_pending' as ClaimStatus, amount: 64_200_00, start: -2 * DAY, due: -20 * MIN, label: 'Survey report due' },
    { id: 'CLM-H-2026-004298', who: 'Gurpreet Singh', line: 'Health · pre-authorisation', status: 'registered' as ClaimStatus, amount: 2_35_000_00, start: -50 * MIN, due: 10 * MIN, label: 'Pre-auth response (1 hour)' },
    { id: 'CLM-H-2026-004211', who: 'Meera Iyer', line: 'Health · cashless', status: 'under_assessment' as ClaimStatus, amount: claimed, start: -6 * HOUR, due: 40 * MIN, label: 'Final approval (3 hours)' },
    { id: 'CLM-H-2026-004305', who: 'Fatima Sheikh', line: 'Health · reimbursement', status: 'under_validation' as ClaimStatus, amount: 21_000_00, start: -4 * HOUR, due: 26 * HOUR, label: 'Assessment decision' },
    { id: 'CLM-M-2026-001903', who: 'Lakshmi Pillai', line: 'Motor · theft', status: 'under_investigation' as ClaimStatus, amount: 4_85_000_00, start: -9 * DAY, due: 6 * DAY, label: 'Investigation closure' },
    { id: 'CLM-H-2026-004177', who: 'Rohan Das', line: 'Health · reimbursement', status: 'documents_pending' as ClaimStatus, amount: 38_750_00, start: -3 * DAY, due: 2 * DAY, paused: -5 * HOUR, label: 'Assessment decision' },
  ];

  const kv = [
    { label: 'Policy number', value: <span className="mono">ABH-HL-24-118204</span> },
    { label: 'Plan', value: 'Family Floater Silver' },
    { label: 'Sum insured', value: <Amount paise={10_00_000_00} locale={locale} /> },
    { label: 'No-claim bonus', value: <Amount paise={1_00_000_00} locale={locale} />, hint: '10% added for one claim-free year' },
    { label: 'Insured members', value: 'Meera Iyer (self), Arvind Iyer (spouse), Diya Iyer (daughter, 9)' },
    { label: 'Payout account', value: <VerifiedBadge subject="SBI ••9930" date={at(-12 * DAY)} locale={locale} /> },
  ];

  const payments = [
    { id: 'p1', date: at(-6 * DAY), ref: 'UTR SBIN226112834', what: 'Claim CLM-H-2026-003870 settlement', amount: 18_400_00, status: 'paid' as const },
    { id: 'p2', date: at(-303 * DAY), ref: 'PAY-77812', what: 'Renewal premium, Family Floater', amount: 24_318_00, status: 'paid' as const },
    { id: 'p3', date: at(-326 * DAY), ref: 'PAY-75100', what: 'Renewal attempt (UPI declined by bank)', amount: 24_318_00, status: 'payment_failed' as const },
  ];

  const toneTitle: Record<Portal, string> = {
    customer: dict.portal.customer,
    partner: dict.portal.partner,
    ops: dict.portal.ops,
    admin: dict.portal.admin,
  };

  return (
    <PortalShell
      portal={portal}
      locale={locale}
      brand={{ name: 'Abhaya Insurance', tagline: 'Design system', href: qs(portal) }}
      user={users[portal]}
      sections={sections}
      tabBar={portal === 'customer' ? undefined : false}
      banner={
        <DemoBar locale={locale} clockOffsetMs={offsetMs} personaSlot={<span>Viewing as {users[portal].name}</span>}>
          <form action={resetDemo}>
            <button type="submit" className="ds-demobar-reset">Reset page state</button>
          </form>
        </DemoBar>
      }
      topbarSlot={
        <>
          <LiveRefresh endpoint="/design-system/live" intervalMs={4000} locale={locale} />
          <ButtonLink href="#feedback" variant="ghost" size="sm" icon="bell" aria-label={`${dict.shell.notifications}: 3`} />
        </>
      }
      userSlot={
        <>
          <ThemeToggle initial={theme} locale={locale} />
          <LanguageSwitch current={locale} />
        </>
      }
      footer={portal === 'customer' ? <ComplianceFooter locale={locale} /> : undefined}
    >
      <OfflineBanner locale={locale} />
      <div className="page-body">
        <PageHeader
          breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Design system' }]}
          eyebrow="Abhaya Insurance · UI kit"
          title="Design system"
          subtitle="One token set and one component library for four front doors."
          meta={[
            <span key="p"><Icon name="layers" size={14} /> {toneTitle[portal]}</span>,
            <span key="t"><Icon name={theme === 'dark' ? 'moon' : 'sun'} size={14} /> {theme === 'dark' ? dict.shell.darkTheme : dict.shell.lightTheme}</span>,
            <span key="l"><Icon name="globe" size={14} /> {LOCALE_NAMES[locale]}</span>,
          ]}
          actions={
            <>
              <ThemeToggle initial={theme} locale={locale} showLabel />
              <PrintButton label={dict.actions.print} />
            </>
          }
        />

        <div className="stack gap-3">
          <Tabs
            label="Portal accent"
            current={portal}
            items={PORTALS.map((p) => ({ id: p, href: qs(p), label: toneTitle[p], icon: p === 'customer' ? 'user' : p === 'partner' ? 'building' : p === 'ops' ? 'briefcase' : 'sliders' }))}
          />
          <div className="cluster gap-2 text-sm">
            <span className="text-secondary">Clock offset:</span>
            {[0, 30, 6 * 60, 24 * 60].map((m) => (
              <ButtonLink key={m} href={qs(portal, m)} size="sm" variant={m === offsetMinutes ? 'primary' : 'secondary'} aria-current={m === offsetMinutes ? 'true' : undefined}>
                {m === 0 ? 'Real time' : m < 60 ? `+${m} min` : `+${m / 60} h`}
              </ButtonLink>
            ))}
          </div>
          {stpPausedAt ? (
            <Alert tone="warning" title="Straight-through processing is paused" role="status">
              Paused at {new Date(stpPausedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}. New claims go to manual review until someone resumes it.
            </Alert>
          ) : null}
        </div>

        {/* ---------------- Four front doors ---------------- */}
        <Section
          id="accents"
          title="Four front doors, one system"
          description="Each portal keeps the navy brand and adds one accent, so staff juggling windows never mistake which surface they are in. Operations and admin are compact (36px rows). Customer and partner are comfortable (48px)."
        >
          <div className="grid" style={{ ['--grid-min' as string]: '13.75rem' }}>
            {PORTALS.map((p) => (
              <div key={p} data-portal={p} className="ds-portal-card">
                <Card as="article">
                  <CardHeader title={toneTitle[p]} subtitle={p === 'ops' || p === 'admin' ? 'Compact density' : 'Comfortable density'} level={3} icon={p === 'customer' ? 'user' : p === 'partner' ? 'building' : p === 'ops' ? 'briefcase' : 'sliders'} />
                  <div className="cluster gap-2">
                    <Button variant="primary" size="sm">Continue</Button>
                    <Button variant="secondary" size="sm">Save draft</Button>
                    <Badge tone="accent">Accent</Badge>
                  </div>
                  <ul className="ds-mini-nav">
                    <li><span className="ui-nav__link" aria-current="page"><Icon name="inbox" size={18} /><span className="ui-nav__label">My queue</span><span className="ui-nav__badge">12</span></span></li>
                    <li><span className="ui-nav__link"><Icon name="file-text" size={18} /><span className="ui-nav__label">Claims</span></span></li>
                  </ul>
                  <Meter label="Profile complete" value={p === 'customer' ? 80 : p === 'partner' ? 64 : p === 'ops' ? 92 : 45} locale={locale} bands={[{ upTo: 100, label: 'Progress' }]} />
                  <div className="cluster gap-2">
                    <StatusChip tone="good" size="sm">Within SLA</StatusChip>
                    <StatusChip tone="warning" size="sm">At risk</StatusChip>
                  </div>
                </Card>
              </div>
            ))}
          </div>
        </Section>

        {/* ---------------- Colour ---------------- */}
        <Section id="colour" title="Colour is meaning" description="Status colours are reserved for state. Red only for breaches and failures. Deductions are explained, not alarming, so they use their own brown, never red.">
          <div className="grid gap-5" style={{ ['--grid-min' as string]: '16.25rem' }}>
            <Card>
              <CardHeader title="Brand and surfaces" level={3} />
              <ul className="ds-swatches">
                <Swatch token="--brand-primary" use="Headers, primary buttons, links" />
                <Swatch token="--accent" use={`Accent of this surface (${toneTitle[portal]})`} />
                <Swatch token="--surface-page" use="Page background" />
                <Swatch token="--surface-card" use="Cards and tables" />
                <Swatch token="--surface-muted" use="Table headers, quiet panels" />
                <Swatch token="--text-primary" use="Body text" />
                <Swatch token="--text-secondary" use="Captions, timestamps" />
                <Swatch token="--border-default" use="1px dividers and inputs" />
              </ul>
            </Card>
            <Card>
              <CardHeader title="State, money and trust" level={3} />
              <ul className="ds-swatches">
                <Swatch token="--status-good" use="Paid, approved, within SLA" />
                <Swatch token="--status-warning" use="Under 25% of the clock left, pending" />
                <Swatch token="--status-critical" use="Breach, failed payment, rejection" />
                <Swatch token="--status-info" use="Neutral updates" />
                <Swatch token="--money-positive" use="Amount payable" />
                <Swatch token="--money-deduction" use="Deducted lines (never red)" />
                <Swatch token="--security-verified" use="Verified payee, device, document" />
              </ul>
            </Card>
            <Card>
              <CardHeader title="Data visualisation" level={3} subtitle="Validated for colour-vision deficiency in light and dark." />
              <ul className="ds-swatches">
                <Swatch token="--viz-1" use="Single series, slot 1" />
                <Swatch token="--viz-2" use="Slot 2" />
                <Swatch token="--viz-3" use="Slot 3" />
                <Swatch token="--viz-4" use="Slot 4" />
                <Swatch token="--viz-5" use="Slot 5" />
                <Swatch token="--viz-6" use="Slot 6" />
              </ul>
              <div className="ds-ramp" aria-label="Sequential ramp, low to high" role="img">
                {[0, 1, 2, 3, 4, 5].map((b) => (
                  <span key={b} style={{ background: `var(--viz-seq-${b})` }} />
                ))}
              </div>
            </Card>
          </div>
        </Section>

        {/* ---------------- Type & spacing ---------------- */}
        <Section id="type" title="Type, spacing and shape" description="Inter with Noto Sans Devanagari. Scale 12/14/16/20/24/32. Tabular figures wherever numbers align. 8-point spacing, 8px radius, 1px borders instead of shadows.">
          <div className="split">
            <Card>
              <div className="stack gap-3">
                {[
                  ['--text-2xl', '32 · Page title'],
                  ['--text-xl', '24 · Section title'],
                  ['--text-lg', '20 · Card title (comfortable)'],
                  ['--text-md', '16 · Body and controls'],
                  ['--text-sm', '14 · Secondary text, tables (compact)'],
                  ['--text-xs', '12 · Captions, table headers'],
                ].map(([token, label]) => (
                  <p key={token} style={{ fontSize: `var(${token})`, lineHeight: 1.25 }}>
                    {label}
                  </p>
                ))}
                <hr />
                <p lang="hi" style={{ fontSize: 'var(--text-lg)' }}>आपका क्लेम मंज़ूर हो गया है। ₹1,02,350 तीन कार्यदिवस में आपके खाते में पहुँचेंगे।</p>
                <p className="text-sm text-secondary">
                  Amounts align in columns: <span className="amount">₹1,00,000</span> · <span className="amount">₹18,400</span> · <span className="amount">₹2,35,000</span>
                </p>
              </div>
            </Card>
            <Card>
              <CardHeader title="Spacing scale" level={3} />
              <ul className="ds-spacing">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <li key={n}>
                    <code className="text-xs">--space-{n}</code>
                    <span style={{ width: `var(--space-${n})` }} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Section>

        {/* ---------------- Icons ---------------- */}
        <Section id="icons" title={`Icons (${ICON_NAMES.length})`} description="Inline SVG on a 24px grid, 1.75 stroke, currentColor. Decorative by default. Pass label when the icon stands alone.">
          <ul className="ds-icons">
            {ICON_NAMES.map((name) => (
              <li key={name}>
                <Icon name={name} size={24} />
                <code>{name}</code>
              </li>
            ))}
          </ul>
        </Section>

        {/* ---------------- Actions ---------------- */}
        <Section id="actions" title="Actions" description="One primary action per view. Danger is reserved for kill switches and destructive confirms. Every target is at least 24px. Standard controls are 44px (36px in compact portals).">
          <Card>
            <div className="stack gap-5">
              <Specimen label="Variants">
                <div className="cluster">
                  <Button variant="primary">Submit claim</Button>
                  <Button variant="secondary">Save draft</Button>
                  <Button variant="ghost">Cancel</Button>
                  <Button variant="link">View policy wording</Button>
                  <Button variant="danger" icon="power">Pause STP</Button>
                  <Button variant="primary" disabled>Disabled</Button>
                </div>
              </Specimen>
              <Specimen label="Sizes and icons">
                <div className="cluster">
                  <Button size="sm" icon="upload">Upload</Button>
                  <Button size="md" icon="camera">Take photo</Button>
                  <Button size="lg" variant="primary" iconEnd="arrow-right">Renew now</Button>
                  <Button icon="search" aria-label="Search" />
                  <Button size="sm" variant="ghost" icon="more" aria-label="More actions" />
                  <ButtonLink href="#money" variant="secondary" icon="file-text">Settlement sheet</ButtonLink>
                  <ButtonLink href="https://www.irdai.gov.in" external variant="link">IRDAI website</ButtonLink>
                </div>
              </Specimen>
              <Specimen label="Dialog, print and kill switch">
                <div className="cluster">
                  <Dialog
                    triggerLabel="Why was this deducted?"
                    triggerIcon="help"
                    title="Room rent above your plan's limit"
                    description="Your plan pays up to ₹6,000 a day for the room. You stayed 4 days in a ₹8,000 room."
                    closeLabel={dict.actions.close}
                    footer={<Button variant="primary">Got it</Button>}
                  >
                    <KeyValueList
                      dense
                      items={[
                        { label: 'Room charged', value: <Amount paise={32_000_00} locale={locale} /> },
                        { label: 'Plan limit (4 × ₹6,000)', value: <Amount paise={24_000_00} locale={locale} variant="payable" /> },
                        { label: 'Deducted', value: <Amount paise={8_000_00} locale={locale} variant="deduction" sign="minus" /> },
                        { label: 'Clause', value: 'Sec 4.2 Room rent cap' },
                      ]}
                    />
                  </Dialog>
                  <PrintButton label={dict.actions.print} />
                  {stpPausedAt ? (
                    <KillSwitchConfirm
                      triggerLabel="Resume STP"
                      title="Resume straight-through processing"
                      description="Eligible claims will again be approved automatically within the current thresholds."
                      confirmPhrase="RESUME STP"
                      action={toggleStp}
                      hiddenFields={{ target: 'resume' }}
                      triggerVariant="secondary"
                      locale={locale}
                    />
                  ) : (
                    <KillSwitchConfirm
                      triggerLabel="Pause STP"
                      title="Pause straight-through processing"
                      description="Every new claim will wait for a human assessor. Expect queues to grow by about 300 items an hour."
                      confirmPhrase="PAUSE STP"
                      action={toggleStp}
                      hiddenFields={{ target: 'pause' }}
                      locale={locale}
                    />
                  )}
                </div>
              </Specimen>
            </div>
          </Card>
        </Section>

        {/* ---------------- Status & trust ---------------- */}
        <Section id="status" title="Status and trust" description="Chips always pair colour with words and an icon. Customers never see the word investigation: they see 'Additional verification in progress'.">
          <div className="stack gap-5">
            <Card flush>
              <DataTable
                caption="Every claim status, as each audience sees it"
                rows={[...CLAIM_STATUSES]}
                rowKey={(s) => s}
                columns={[
                  { key: 'k', header: 'Status key', rowHeader: true, render: (s) => <code className="text-xs">{s}</code> },
                  { key: 'c', header: 'Customer sees', render: (s) => <ClaimStatusChip status={s} audience="customer" locale={locale} size="sm" /> },
                  { key: 's', header: 'Staff see', render: (s) => <ClaimStatusChip status={s} audience="staff" locale={locale} size="sm" /> },
                ]}
                dense
              />
            </Card>
            <div className="grid" style={{ ['--grid-min' as string]: '17.5rem' }}>
              <Card>
                <CardHeader title="Tones" level={3} />
                <div className="cluster gap-2">
                  <StatusChip tone="good">Paid</StatusChip>
                  <StatusChip tone="warning">Documents pending</StatusChip>
                  <StatusChip tone="critical">Payment failed</StatusChip>
                  <StatusChip tone="info">Under assessment</StatusChip>
                  <StatusChip tone="neutral">Withdrawn</StatusChip>
                  <StatusChip tone="good" dot size="sm">Online</StatusChip>
                </div>
                <div className="cluster gap-2">
                  <Badge>Health</Badge>
                  <Badge tone="accent">New</Badge>
                  <Badge tone="brand">Gold plan</Badge>
                  <Badge tone="outline" icon="car">Motor</Badge>
                  <span className="cluster gap-1 text-sm">Messages <CountBadge count={3} label="3 unread messages" /></span>
                </div>
              </Card>
              <Card>
                <CardHeader title="Renewal statuses" level={3} />
                <div className="cluster gap-2">
                  {RENEWAL_STATUSES.map((s) => (
                    <RenewalStatusChip key={s} status={s} locale={locale} size="sm" />
                  ))}
                </div>
              </Card>
              <Card>
                <CardHeader title="Trust patterns" level={3} />
                <div className="stack gap-3">
                  <VerifiedBadge subject="Bank account SBI ••9930" date={at(-12 * DAY)} locale={locale} />
                  <CoolingOffBadge changedAt={at(-2 * DAY)} until={at(5 * DAY)} now={now} locale={locale} />
                  <MaskedField label="Bank account" maskedValue="XXXX XXXX 9930" onReveal={revealAccount} locale={locale} />
                  <MaskedField label="Aadhaar" maskedValue="XXXX XXXX 4821" onReveal={revealAccount} locale={locale} canReveal={false} />
                </div>
              </Card>
            </div>
          </div>
          <div className="stack gap-3">
            <Alert tone="info" title="We have everything we need">Your claim is with Dr. Kavita Menon for medical review. Expect a decision by 6 pm today.</Alert>
            <Alert tone="warning" title="One document is unreadable" actions={<ButtonLink href="#documents" size="sm" variant="secondary">{dict.actions.uploadDocument}</ButtonLink>}>
              The pharmacy bill photo is blurred. Upload it again and the clock restarts from where it paused.
            </Alert>
            <Alert tone="critical" title="Payment did not go through">Your bank returned the transfer (account closed). Add another verified account and we will pay within one working day.</Alert>
            <Alert tone="success" title="Renewed">Policy ABH-HL-24-118204 is active until 4 Feb 2028. Your e-card is in Documents.</Alert>
          </div>
        </Section>

        {/* ---------------- Money ---------------- */}
        <Section id="money" title="Money, always itemised" description="₹ with Indian grouping, tabular figures, never truncated. Payable in green, deductions in brown with a reason and a clause on every line.">
          <Card>
            <div className="cluster gap-5">
              <Specimen label="Default"><Amount paise={1_00_000_00} locale={locale} /></Specimen>
              <Specimen label="Payable"><Amount paise={payable} locale={locale} variant="payable" strong /></Specimen>
              <Specimen label="Deduction"><Amount paise={claimed - payable} locale={locale} variant="deduction" sign="minus" /></Specimen>
              <Specimen label="Muted"><Amount paise={24_318_00} locale={locale} variant="muted" /></Specimen>
              <Specimen label="With paise"><Amount paise={18_400_50} locale={locale} /></Specimen>
              <Specimen label="Large"><Amount paise={4_82_15_300_00} locale={locale} size="xl" /></Specimen>
              <Specimen label="Hindi numerals"><Amount paise={1_02_350_00} locale="hi" /></Specimen>
            </div>
          </Card>
          <Card>
            <SettlementHeadline payablePaise={payable} claimedPaise={claimed} locale={locale} />
            <LineItemTable items={lines} caption="Hospital bill, line by line (CLM-H-2026-004211)" locale={locale} />
          </Card>
          <div className="grid-2">
            <OfferCard
              title="Stay with us: 5% loyalty discount"
              value={<>Save <Amount paise={1_216_00} locale={locale} /> on renewal</>}
              description="Applies to your Family Floater renewal due on 4 Feb 2027."
              guardrail="Within the retention budget approved for 2026-27. One offer per policy year."
              why="You have been with us for 4 years and your last claim took longer than we promised. Our rules allow this discount in that situation. It is not linked to any sales target."
              actions={<ButtonLink href="#forms" variant="primary" size="sm">Apply to my renewal</ButtonLink>}
              locale={locale}
            />
            <Card>
              <CardHeader title="How we may contact you" subtitle="Changes are saved straight away and recorded in your consent ledger." level={3} />
              <div>
                {CONSENT_PURPOSES.map((p) => (
                  <ConsentToggle
                    key={p}
                    purpose={p}
                    channel={CONSENT_CHANNEL[p]}
                    granted={consent[p].granted}
                    changedAt={consent[p].changedAt}
                    action={setConsent}
                    locale={locale}
                  />
                ))}
              </div>
            </Card>
          </div>
        </Section>

        {/* ---------------- Clocks & timeline ---------------- */}
        <Section id="clocks" title="Promise clocks and the audit timeline" description="Clocks tick every second and turn amber under 25% remaining, red only once breached. Use the clock offset buttons above to move forward in time.">
          <div className="grid" style={{ ['--grid-min' as string]: '15.625rem' }}>
            <Card><PromiseClock label="Decision on your claim" startedAt={at(-1 * HOUR)} dueAt={at(5 * HOUR)} serverNowOffsetMs={offsetMs} locale={locale} /></Card>
            <Card><PromiseClock label="Pre-auth response" startedAt={at(-50 * MIN)} dueAt={at(10 * MIN)} serverNowOffsetMs={offsetMs} locale={locale} /></Card>
            <Card><PromiseClock label="Survey report" startedAt={at(-2 * DAY)} dueAt={at(-12 * MIN)} serverNowOffsetMs={offsetMs} locale={locale} /></Card>
            <Card><PromiseClock label="Assessment decision" startedAt={at(-3 * DAY)} dueAt={at(2 * DAY)} pausedAt={at(-5 * HOUR)} pausedReason="waiting for your discharge summary" serverNowOffsetMs={offsetMs} locale={locale} /></Card>
          </div>
          <Card>
            <div className="cluster gap-5">
              <PromiseClock compact label="Final approval" startedAt={at(-2 * HOUR)} dueAt={at(1 * HOUR)} serverNowOffsetMs={offsetMs} locale={locale} />
              <PromiseClock compact label="Final approval" startedAt={at(-2 * HOUR)} dueAt={at(15 * MIN)} serverNowOffsetMs={offsetMs} locale={locale} />
              <PromiseClock compact label="Final approval" startedAt={at(-4 * HOUR)} dueAt={at(-1 * HOUR)} serverNowOffsetMs={offsetMs} locale={locale} />
              <PromiseClock compact label="Final approval" startedAt={at(-4 * HOUR)} dueAt={at(4 * HOUR)} pausedAt={at(-1 * HOUR)} serverNowOffsetMs={offsetMs} locale={locale} />
            </div>
          </Card>
          <div className="split">
            <Card>
              <CardHeader title="Claim CLM-H-2026-004211" subtitle="Every step shows when it happened and who did it." level={3} />
              <Timeline items={timeline} locale={locale} label="Claim progress" />
            </Card>
            <div className="stack gap-4">
              <MakerCheckerDiff
                title="Payout account change"
                rows={[
                  { field: 'Account holder', before: 'Meera Iyer', after: 'Meera Iyer' },
                  { field: 'Bank', before: 'HDFC Bank', after: 'State Bank of India' },
                  { field: 'Account number', before: 'XXXX XXXX 4821', after: 'XXXX XXXX 9930' },
                  { field: 'IFSC', before: 'HDFC0001234', after: 'SBIN0004567' },
                  { field: 'Name match', before: 'Matched', after: 'Matched (98%)' },
                ]}
                maker={{ name: 'Rahul Verma', roleLabel: 'Contact centre', at: at(-40 * MIN) }}
                actions={
                  <form action={noopAction} className="cluster gap-2">
                    <SubmitButton size="sm" pendingLabel="Approving…">Approve change</SubmitButton>
                    <Button size="sm" variant="secondary">Send back</Button>
                  </form>
                }
                locale={locale}
              />
              <MakerCheckerDiff
                title="Fast-track cap (STP)"
                rows={[
                  { field: 'Health reimbursement cap', before: '₹25,000', after: '₹30,000' },
                  { field: 'Effective from', before: '1 Oct 2026', after: '1 Jan 2027' },
                ]}
                maker={{ name: 'Vikram Shah', roleLabel: 'Rules configurator', at: at(-2 * DAY) }}
                checker={{ name: 'Nandini Rao', roleLabel: 'Threshold owner', at: at(-1 * DAY) }}
                changedOnly
                locale={locale}
              />
            </div>
          </div>
        </Section>

        {/* ---------------- Documents ---------------- */}
        <Section id="documents" title="Documents" description="Upload once, provably: each file shows its state, a fingerprint and when it arrived.">
          <div className="grid" style={{ ['--grid-min' as string]: '18.75rem' }}>
            <DocumentCard docType="Discharge summary" fileName="discharge_summary_sunrise.pdf" version={1} state="verified" sha256="9f2c4be1a7d03e55c1b8e6f0a4d29c7b3e1f5a8d6c2b9e4f7a0d3c6b9e2f5a81" receivedAt={at(-2 * DAY + 62 * MIN)} source="Hospital desk" trust="live_capture" locale={locale} actions={<ButtonLink href="#documents" size="sm" variant="secondary" icon="eye">{dict.actions.view}</ButtonLink>} />
            <DocumentCard docType="Final hospital bill" fileName="final_bill.pdf" version={2} state="readable" sha256="3b7e0c9a5d1f4e8b2c6a0d9e3f7b1c5a8e2d6f0b4c9a3e7d1f5b8c2a6e0d4f93" receivedAt={at(-2 * DAY + 65 * MIN)} source="Uploaded by you" trust="gallery" locale={locale} />
            <DocumentCard docType="Pharmacy bill" fileName="IMG_2041.jpg" version={1} state="unreadable" receivedAt={at(-2 * DAY + 66 * MIN)} source="WhatsApp" trust="gallery" note="The photo is blurred around the totals. Take it again in good light." locale={locale} actions={<ButtonLink href="#forms" size="sm" variant="primary" icon="camera">Upload again</ButtonLink>} />
            <DocumentCard docType="Final hospital bill" fileName="final_bill_draft.pdf" version={1} state="superseded" sha256="c1a5e9d3f7b0c4a8e2d6f1b5c9a3e7d0f4b8c2a6e1d5f9b3c7a0e4d8f2b6c0a9" receivedAt={at(-2 * DAY + 10 * MIN)} source="Uploaded by you" locale={locale} />
            <DocumentCard docType="Cancelled cheque" state="received" receivedAt={at(-20 * MIN)} source="Uploaded by you" trust="live_capture" locale={locale} />
          </div>
        </Section>

        {/* ---------------- Queue ---------------- */}
        <Section id="queue" title="Work queue" description="Ranked by deadline risk. The left rail shows SLA state, and the row text says it too. Keyboard: j and k move, Enter opens, a approves.">
          <QueueKeyboard enableApprove locale={locale}>
            <QueueTable
              caption="My queue: 6 claims, most urgent first"
              headers={[
                'Claim',
                { label: 'Line', hideBelow: 'md' },
                'Status',
                { label: 'Claimed', align: 'end' },
                'SLA',
                { label: 'Actions', hidden: true },
              ]}
            >
              {queue.map((row) => {
                const tone = slaTone({ startedAt: at(row.start), dueAt: at(row.due), pausedAt: row.paused !== undefined ? at(row.paused) : null, now: clockNow });
                const isApproved = approved.has(row.id);
                return (
                  <QueueRow key={row.id} href={`#queue`} title={row.id} subtitle={row.who} tone={tone} locale={locale}>
                    <td className="ui-hide-below-md">{row.line}</td>
                    <td>{isApproved ? <StatusChip tone="good" size="sm">Approved</StatusChip> : <ClaimStatusChip status={row.status} audience="staff" locale={locale} size="sm" />}</td>
                    <td className="ui-align-end"><Amount paise={row.amount} locale={locale} /></td>
                    <td>
                      <PromiseClock compact label={row.label} startedAt={at(row.start)} dueAt={at(row.due)} pausedAt={row.paused !== undefined ? at(row.paused) : null} serverNowOffsetMs={offsetMs} locale={locale} />
                    </td>
                    <td className="ui-align-end">
                      <form action={approveDemo}>
                        <input type="hidden" name="id" value={row.id} />
                        <SubmitButton size="sm" variant="secondary" data-approve disabled={isApproved || row.status === 'under_investigation'} pendingLabel="Approving…">
                          {dict.actions.approve}
                        </SubmitButton>
                      </form>
                    </td>
                  </QueueRow>
                );
              })}
            </QueueTable>
          </QueueKeyboard>
          <Pagination page={1} pageCount={4} basePath="/design-system" query={{ portal }} locale={locale} />
        </Section>

        {/* ---------------- Data display ---------------- */}
        <Section id="data" title="Data display" description="Every role's first screen answers: what must I do now, what is about to breach, and how am I doing.">
          <div className="grid" style={{ ['--grid-min' as string]: '13.75rem' }}>
            <StatTile label="About to breach (next 2 hours)" value="14" tone="warning" icon="clock" delta={{ value: '+3', direction: 'up', good: false, label: 'vs yesterday' }} href="#queue" />
            <StatTile label="Breached today" value="3" tone="critical" icon="alert" delta={{ value: '−2', direction: 'down', good: true, label: 'vs yesterday' }} />
            <StatTile label="Straight-through rate" value="38%" icon="zap" delta={{ value: '+4 pts', direction: 'up', good: true, label: 'vs last week' }} trend={[29, 31, 30, 33, 32, 34, 33, 35, 36, 35, 37, 38]} trendLabel="Straight-through rate, last 12 weeks: rising from 29% to 38%" />
            <StatTile label="Paid this month" value={<Amount paise={4_82_15_300_00} locale={locale} />} icon="rupee" hint="1,284 claims · average 2.1 days to pay" />
          </div>
          <div className="split">
            <Card>
              <CardHeader title="Policy ABH-HL-24-118204" subtitle="Key facts" level={3} actions={<ButtonLink href="#data" size="sm" variant="secondary" icon="download">E-card</ButtonLink>} />
              <KeyValueList items={kv} />
            </Card>
            <div className="stack gap-4">
              <Card>
                <CardHeader title="Fraud score" level={3} />
                <Meter
                  label="CLM-M-2026-001903"
                  value={72}
                  locale={locale}
                  bands={[
                    { upTo: 39, label: 'Low', tone: 'info' },
                    { upTo: 69, label: 'Medium', tone: 'warning' },
                    { upTo: 100, label: 'High', tone: 'warning' },
                  ]}
                  hint="Top reasons: vehicle bought 40 days before theft; FIR filed 3 days late."
                />
                <Meter label="Extraction confidence: bill total" value={96} locale={locale} bands={[{ upTo: 79, label: 'Check manually', tone: 'warning' }, { upTo: 100, label: 'Confident', tone: 'good' }]} />
              </Card>
              <Card>
                <CardHeader title="Start a claim" level={3} />
                <ProgressSteps
                  label="Claim steps"
                  current={2}
                  locale={locale}
                  steps={[{ label: 'Policy' }, { label: 'What happened' }, { label: 'Photos' }, { label: 'Bank' }, { label: 'Review' }]}
                />
                <Breadcrumbs items={[{ label: 'Home', href: '#data' }, { label: 'Claims', href: '#data' }, { label: 'New claim' }]} />
              </Card>
            </div>
          </div>
          <DataTable
            caption="Payments and refunds"
            rows={payments}
            rowKey={(r) => r.id}
            columns={[
              { key: 'date', header: 'Date', render: (r) => new Date(r.date).toLocaleDateString(locale === 'hi' ? 'hi-IN-u-nu-deva' : 'en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) },
              { key: 'ref', header: 'Reference', render: (r) => <code className="text-xs">{r.ref}</code>, hideBelow: 'sm' },
              { key: 'what', header: 'Description', rowHeader: true },
              { key: 'amount', header: 'Amount', align: 'end', render: (r) => <Amount paise={r.amount} locale={locale} /> },
              { key: 'status', header: 'Status', render: (r) => <ClaimStatusChip status={r.status} audience="customer" locale={locale} size="sm" /> },
            ]}
          />
        </Section>

        {/* ---------------- Charts ---------------- */}
        <Section id="charts" title="Charts" description="SVG, no libraries. One hue per series, thin marks, direct labels, a hover tooltip and a table view on every chart.">
          <div className="grid-2">
            <Card>
              <BarChart
                title="Claims waiting, by stage"
                description="Assessment is today's bottleneck."
                highlight="Assessment"
                categoryLabel="Stage"
                valueLabel="Claims waiting"
                data={[
                  { label: 'Registration', value: 18 },
                  { label: 'Validation', value: 42 },
                  { label: 'Assessment', value: 67 },
                  { label: 'Medical review', value: 23 },
                  { label: 'Investigation', value: 9 },
                  { label: 'Payment', value: 31 },
                ]}
                locale={locale}
              />
            </Card>
            <Card>
              <FunnelChart
                title="Renewal funnel, December"
                description="Policies due this month, by furthest step reached."
                stages={[
                  { label: 'Reminder sent', value: 12_480 },
                  { label: 'Quote viewed', value: 8_912 },
                  { label: 'Started renewal', value: 5_604 },
                  { label: 'Paid', value: 4_377 },
                  { label: 'Policy issued', value: 4_351 },
                ]}
                locale={locale}
              />
            </Card>
            <Card>
              <Donut
                title="Open claims by line"
                description="983 open claims."
                centerLabel="open claims"
                segments={[
                  { label: 'Health · cashless', value: 412 },
                  { label: 'Health · reimbursement', value: 286 },
                  { label: 'Motor · own damage', value: 198 },
                  { label: 'Motor · third party', value: 64 },
                  { label: 'Motor · theft', value: 23 },
                ]}
                locale={locale}
              />
            </Card>
            <Card>
              <div className="cluster gap-5">
                <Specimen label="Sparkline: claims closed per week">
                  <Sparkline data={[41, 44, 39, 47, 50, 48, 52, 55, 51, 56, 57, 58]} label="Claims closed per week, last 12 weeks: rising from 41 to 58" />
                </Specimen>
                <Specimen label="Sparkline: average days to pay">
                  <Sparkline data={[3.4, 3.1, 3.3, 2.9, 2.8, 2.7, 2.6, 2.5, 2.4, 2.3, 2.2, 2.1]} label="Average days to pay, last 12 weeks: falling from 3.4 to 2.1" />
                </Specimen>
              </div>
            </Card>
          </div>
          <Card>
            <HeatMap
              title="SLA breaches this week"
              description="By team and stage. Darker means more breaches."
              rowHeader="Team"
              unit="breaches"
              legendLabel="Breaches"
              rows={['Health North', 'Health South', 'Motor West', 'Motor East', 'Pre-auth desk']}
              columns={['Registration', 'Validation', 'Assessment', 'Medical', 'Payment']}
              values={[
                [0, 2, 9, 4, 1],
                [1, 1, 5, 7, 0],
                [0, 3, 12, 0, 2],
                [2, 0, 6, 0, 1],
                [0, 0, 3, 11, 0],
              ]}
              locale={locale}
            />
          </Card>
        </Section>

        {/* ---------------- Forms ---------------- */}
        <Section id="forms" title="Forms" description="Labels above fields, hints before errors, errors in plain words next to the field and summarised at the top. Inputs stay 16px on phones so nothing zooms.">
          <Card>
            <form action={demoSubmit} className="stack gap-5" noValidate>
              <FormError
                title="Please fix 2 things before you continue"
                errors={[
                  { href: '#f-mobile', message: 'Enter a 10-digit mobile number' },
                  { href: '#f-amount', message: 'Enter the amount in rupees, for example 18,400' },
                ]}
              />
              <div className="grid-2">
                <Input name="mobile" label="Mobile number" prefix="+91" inputMode="numeric" autoComplete="tel-national" hint="We send a one-time code. We never ask for it on a call." error="Enter a 10-digit mobile number" defaultValue="98450 123" />
                <Input name="amount" label="Amount you paid" prefix="₹" inputMode="decimal" hint="As printed on the final hospital bill." error="Enter the amount in rupees, for example 18,400" defaultValue="18,4OO" />
                <Select
                  name="reason"
                  label="Why are you disputing this line?"
                  placeholder="Choose a reason"
                  options={[
                    { value: 'room', label: 'My room was within the limit' },
                    { value: 'consumables', label: 'These items were medically needed' },
                    { value: 'other', label: 'Something else' },
                  ]}
                />
                <Input name="claimRef" label="Claim number" defaultValue="CLM-H-2026-004211" readOnly hint="Filled in from your claim." />
              </div>
              <Textarea name="details" label="Tell us more" optional hint="Plain words are fine. A named person reads every dispute." />
              <RadioGroup
                name="payout"
                legend="Where should we send the money?"
                cards
                defaultValue="bank"
                options={[
                  { value: 'bank', label: 'State Bank of India ••9930', hint: 'Verified 12 days ago' },
                  { value: 'upi', label: 'UPI meera@oksbi', hint: 'Name match pending' },
                  { value: 'cheque', label: 'Cheque by post', hint: 'Not available for this claim', disabled: true },
                ]}
              />
              <RadioGroup
                name="callTime"
                legend="Best time to call you"
                inline
                defaultValue="evening"
                options={[
                  { value: 'morning', label: 'Morning' },
                  { value: 'afternoon', label: 'Afternoon' },
                  { value: 'evening', label: 'Evening' },
                ]}
              />
              <Field id="f-custom" label="Custom control in a Field" hint="Field wraps any control and wires the hint id.">
                <input id="f-custom" name="custom" className="ui-input" aria-describedby="f-custom-hint" placeholder="Any control" />
              </Field>
              <Checkbox name="declare" label="I confirm these documents are genuine" hint="False claims can lead to your policy being cancelled." />
              <FormHint>Your dispute goes to a senior processor who did not make the original decision.</FormHint>
              <FormActions>
                <SubmitButton icon="send" pendingLabel={dict.states.sending}>Send dispute</SubmitButton>
                <ButtonLink href="#money" variant="ghost">{dict.actions.cancel}</ButtonLink>
              </FormActions>
            </form>
          </Card>
        </Section>

        {/* ---------------- Feedback ---------------- */}
        <Section id="feedback" title="Empty, loading and system states" description="Empty states explain the happy path. Skeletons hold the exact space of what is loading, so nothing jumps.">
          <div className="grid-2">
            <EmptyState
              icon="file-text"
              title={dict.empty.claimsTitle}
              body={dict.empty.claimsBody}
              steps={['Tell us what happened', 'Upload bills once', 'Track the promise clock']}
              action={<ButtonLink href="#forms" variant="primary" icon="plus">{dict.actions.startClaim}</ButtonLink>}
            />
            <div className="stack gap-4">
              <EmptyState compact icon="check-circle" title={dict.empty.queueTitle} body={dict.empty.queueBody} />
              <Card>
                <div className="stack gap-2" aria-hidden="true">
                  <Skeleton width="40%" height={20} />
                  <Skeleton lines={3} />
                  <div className="cluster gap-2">
                    <Skeleton shape="circle" width={32} height={32} />
                    <Skeleton shape="pill" width={120} height={28} />
                  </div>
                </div>
              </Card>
            </div>
            <SkeletonCard label={dict.states.loading} />
            <SkeletonTable rows={4} columns={4} label={dict.states.loading} />
          </div>
          <Card>
            <CardHeader title="System states" level={3} />
            <ul className="stack gap-2 text-sm">
              <li><strong>Live refresh</strong>: the indicator in the top bar polls <code>/design-system/live</code> every 4 seconds and refreshes the page when the cursor changes (every 15 seconds here). It pauses while the tab is hidden.</li>
              <li><strong>Offline banner</strong>: turn off your network to see it at the top of this page.</li>
              <li><strong>Session expiry</strong>: the session on this page ends 3 minutes after it loads, so the warning at the bottom appears after about 1 minute. Choose &ldquo;Stay signed in&rdquo; to extend it by 10 minutes. Nothing on the page is lost.</li>
            </ul>
          </Card>
        </Section>
      </div>
      <SessionExpiryWarning expiresAt={at(3 * MIN)} onExtend={extendSession} signInHref="/design-system" locale={locale} />
    </PortalShell>
  );
}
