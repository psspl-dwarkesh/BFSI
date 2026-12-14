// Small server-rendered widgets shared by the control console pages.
import './admin-pages.css';
import { formatDate, formatDateTime } from '@/i18n';
import { configStateTone } from '@/server/read/admin';
import { StatusChip } from '@/ui';

export type DayPoint = { day: string; count: number };

/** One column per day. The figure carries a text summary for screen readers. */
export function DayBars({ data, label, unit }: { data: DayPoint[]; label: string; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  const summary = `${label}: ${total} ${unit} over ${data.length} days`;
  return (
    <figure className="ad-bars-wrap" style={{ margin: 0 }}>
      <p className="ad-bars__sum">{summary}</p>
      <div className="ad-bars" role="img" aria-label={`${summary}. ${data.map((d) => `${formatDate(d.day)} ${d.count}`).join(', ')}`}>
        {data.map((d) => (
          <div className="ad-bars__col" key={d.day} title={`${formatDate(d.day)}: ${d.count}`}>
            <span
              className={d.count ? 'ad-bars__bar' : 'ad-bars__bar ad-bars__bar--empty'}
              style={{ height: d.count ? `${Math.max(4, Math.round((d.count / max) * 100))}%` : '0.125rem' }}
            />
          </div>
        ))}
      </div>
      {data.length ? (
        <div className="ad-bars__axis" aria-hidden="true">
          <span>{formatDate(data[0].day)}</span>
          <span>{formatDate(data[data.length - 1].day)}</span>
        </div>
      ) : null}
    </figure>
  );
}

/** Ranked label and count rows with a proportion bar. */
export function RankList({ rows, label }: { rows: Array<{ label: string; count: number }>; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="ad-rank" aria-label={label}>
      {rows.map((r) => (
        <li className="ad-rank__row" key={r.label}>
          <span className="ad-rank__label">{r.label.replace(/_/g, ' ')}</span>
          <span className="ad-rank__count">{r.count}</span>
          <span className="ad-rank__track" aria-hidden="true">
            <span className="ad-rank__fill" style={{ width: `${Math.max(3, Math.round((r.count / max) * 100))}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export type ChangeRow = { id: string; title: string; version: number; state: string; reason: string; authorName: string | null; at: string; kind?: string };

/** Recent configuration changes: title, version, lifecycle state, reason, author and time. */
export function ChangeFeed({ rows, label }: { rows: ChangeRow[]; label: string }) {
  return (
    <ul className="ad-feed" aria-label={label}>
      {rows.map((r) => (
        <li key={r.id}>
          <div className="ad-feed__main">
            <span className="ad-feed__title">{r.title} <span className="pg-num pg-muted">v{r.version}</span></span>
            <span className="ad-feed__meta">{r.reason}</span>
            <span className="ad-feed__meta">{r.authorName ? `${r.authorName} · ` : ''}{formatDateTime(r.at)}</span>
          </div>
          <StatusChip tone={configStateTone(r.state)} size="sm">{r.state}</StatusChip>
        </li>
      ))}
    </ul>
  );
}

const CONFIG_NAMES: Record<string, string> = {
  'rule_set/plan_catalogue': 'Plan catalogue',
  'rule_set/claim_assignment': 'Claim assignment rules',
  'rule_set/renewal_addons': 'Renewal add-ons',
  'threshold/claims': 'Claim thresholds',
  'threshold/renewals': 'Renewal thresholds',
};

/**
 * The plain name of a configuration item, for titles and change feeds: "Claim thresholds", not "threshold / claims".
 * A template key such as `account.bank_changed` reads "Account · bank changed".
 */
export function configTitle(kind: string, key: string): string {
  const named = CONFIG_NAMES[`${kind}/${key}`];
  if (named) return named;
  if (kind === 'template') return key.split('.').map((part, i) => (i ? part.replace(/_/g, ' ') : sentence(part))).join(' · ');
  return sentence(key);
}

/** Turn a label like `rule_set` into `Rule set`. */
export function sentence(s: string): string {
  const t = s.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
