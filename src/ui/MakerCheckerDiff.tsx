import { useId, type ReactNode } from 'react';
import { formatDateTime, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { StatusChip } from './StatusChip';
import { TableScroll } from './DataTable';
import { cx } from './cx';

export interface DiffRow {
  field: string;
  before: ReactNode;
  after: ReactNode;
  /** Defaults to a string comparison of before/after. */
  changed?: boolean;
}

export interface MakerCheckerPerson {
  name: string;
  roleLabel?: string;
  /** ISO time of the proposal / approval. */
  at: string;
}

export interface MakerCheckerDiffProps {
  title?: ReactNode;
  rows: DiffRow[];
  maker: MakerCheckerPerson;
  /** Set once a second person has signed off. */
  checker?: MakerCheckerPerson | null;
  /** Override the four-eyes requirement line. */
  requirement?: string;
  /** Hide unchanged rows. Default false (show context). */
  changedOnly?: boolean;
  /** Approve / reject controls, rendered only for an eligible checker. */
  actions?: ReactNode;
  locale?: Locale;
  className?: string;
}

function asText(v: ReactNode): string | null {
  return typeof v === 'string' || typeof v === 'number' ? String(v) : null;
}

/** Before/after panel for payee, threshold and rule changes with visible four-eyes enforcement (O5, A3). */
export function MakerCheckerDiff({ title, rows, maker, checker, requirement, changedOnly, actions, locale = 'en', className }: MakerCheckerDiffProps) {
  const dict = getDictionary(locale).makerChecker;
  const captionId = `mc${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const visible = rows
    .map((r) => {
      const a = asText(r.before);
      const b = asText(r.after);
      return { ...r, isChanged: r.changed ?? (a !== null && b !== null ? a !== b : true) };
    })
    .filter((r) => !changedOnly || r.isChanged);
  const who = (p: MakerCheckerPerson) => (p.roleLabel ? `${p.name} (${p.roleLabel})` : p.name);
  return (
    <section className={cx('ui-diff', className)} aria-labelledby={captionId}>
      <header className="ui-diff__header">
        <h3 id={captionId} className="ui-diff__title">{title ?? dict.changed}</h3>
        {checker ? (
          <StatusChip tone="good" size="sm">{interpolate(dict.approvedBy, { name: checker.name })}</StatusChip>
        ) : (
          <StatusChip tone="warning" size="sm">{dict.awaitingApproval}</StatusChip>
        )}
      </header>
      <TableScroll labelledBy={captionId}>
        <table className="ui-table ui-diff__table">
          <thead>
            <tr>
              <th scope="col">{dict.field}</th>
              <th scope="col">{dict.before}</th>
              <th scope="col">{dict.after}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.field} className={r.isChanged ? 'ui-diff__row--changed' : undefined}>
                <th scope="row">
                  {r.field}
                  {r.isChanged ? <span className="ui-diff__flag">{dict.changed}</span> : <span className="visually-hidden">{` (${dict.unchanged})`}</span>}
                </th>
                <td>{r.isChanged ? <del className="ui-diff__before">{r.before}</del> : r.before}</td>
                <td>{r.isChanged ? <ins className="ui-diff__after">{r.after}</ins> : r.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <footer className="ui-diff__footer">
        <p className="ui-diff__person">
          <Icon name="user" size={16} />
          <span>
            {interpolate(dict.proposedBy, { name: who(maker) })}
            {', '}
            <time dateTime={isoString(maker.at)}>{formatDateTime(maker.at, locale, 'short')}</time>
          </span>
        </p>
        {checker ? (
          <p className="ui-diff__person">
            <Icon name="user-check" size={16} />
            <span>
              {interpolate(dict.approvedBy, { name: who(checker) })}
              {', '}
              <time dateTime={isoString(checker.at)}>{formatDateTime(checker.at, locale, 'short')}</time>
            </span>
          </p>
        ) : (
          <p className="ui-diff__requirement">
            <Icon name="users" size={16} />
            {requirement ?? dict.differentApprover}
          </p>
        )}
        {actions ? <div className="ui-diff__actions">{actions}</div> : null}
      </footer>
    </section>
  );
}
