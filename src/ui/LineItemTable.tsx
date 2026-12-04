import { useId, type ReactNode } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Amount } from './Amount';
import { TableScroll } from './DataTable';
import { cx } from './cx';

export interface LineItem {
  id: string;
  /** What the line is: "Room rent (3 days)", "Front bumper — replace". */
  description: ReactNode;
  /** Optional category under the description: "Hospital bill", "Parts". */
  category?: ReactNode;
  claimedPaise: number;
  payablePaise: number;
  /** Defaults to claimed − payable. */
  deductedPaise?: number;
  /** Plain-language reason for any deduction: "Room rent above your plan's limit of ₹5,000 a day". */
  reason?: ReactNode;
  /** Policy clause that allows the deduction. */
  clause?: { label: string; href?: string };
  /** Per-row action, e.g. a "Dispute this line" button. */
  action?: ReactNode;
}

export interface DeductionRowProps extends LineItem {
  locale?: Locale;
  /** Render the action column (keeps column count aligned when some rows have no action). */
  showActions?: boolean;
}

/** One adjudicated line: claimed, payable, deducted (in --money-deduction, never red), reason and clause. */
export function DeductionRow({ description, category, claimedPaise, payablePaise, deductedPaise, reason, clause, action, locale = 'en', showActions }: DeductionRowProps) {
  const dict = getDictionary(locale).money;
  const deducted = deductedPaise ?? Math.max(0, claimedPaise - payablePaise);
  const hasDeduction = deducted > 0;
  return (
    <tr className={cx('ui-line', hasDeduction && 'ui-line--deducted')}>
      <th scope="row" className="ui-line__item" data-label={dict.item}>
        <span className="ui-line__desc">{description}</span>
        {category ? <span className="ui-line__cat">{category}</span> : null}
      </th>
      <td className="ui-align-end" data-label={dict.claimed}>
        <Amount paise={claimedPaise} locale={locale} />
      </td>
      <td className="ui-align-end" data-label={dict.payable}>
        <Amount paise={payablePaise} locale={locale} variant="payable" />
      </td>
      <td className="ui-align-end ui-line__deducted" data-label={dict.deducted}>
        {hasDeduction ? <Amount paise={deducted} locale={locale} variant="deduction" sign="minus" /> : <span className="ui-line__none">—</span>}
      </td>
      <td className="ui-line__reason" data-label={dict.reason}>
        {hasDeduction ? (reason ?? '—') : <span className="ui-line__none">{dict.noDeduction}</span>}
      </td>
      <td className="ui-line__clause" data-label={dict.clause}>
        {clause ? clause.href ? <a href={clause.href}>{clause.label}</a> : <span>{clause.label}</span> : <span className="ui-line__none">—</span>}
      </td>
      {showActions ? (
        <td className="ui-line__action" data-label={dict.lineActions}>
          {action ?? null}
        </td>
      ) : null}
    </tr>
  );
}

export interface LineItemTableProps {
  items: LineItem[];
  /** What the table is: "Hospital bill — line by line". */
  caption: ReactNode;
  captionHidden?: boolean;
  locale?: Locale;
  /** Show the totals footer. Default true. */
  totals?: boolean;
  /** Force the action column on/off. Default: on when any item has an action. */
  showActions?: boolean;
  /** Stack rows as cards on narrow screens (default true). */
  stackOnMobile?: boolean;
  className?: string;
}

/** Line-item adjudication grid: claimed / payable / deducted / reason / clause, with totals. */
export function LineItemTable({ items, caption, captionHidden, locale = 'en', totals = true, showActions, stackOnMobile = true, className }: LineItemTableProps) {
  const dict = getDictionary(locale).money;
  const captionId = `li${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const withActions = showActions ?? items.some((i) => i.action);
  const claimed = items.reduce((s, i) => s + i.claimedPaise, 0);
  const payable = items.reduce((s, i) => s + i.payablePaise, 0);
  const deducted = items.reduce((s, i) => s + (i.deductedPaise ?? Math.max(0, i.claimedPaise - i.payablePaise)), 0);
  return (
    <TableScroll labelledBy={captionId} className={className}>
      <table className={cx('ui-table', 'ui-lines', stackOnMobile && 'ui-lines--stack')}>
        <caption id={captionId} className={captionHidden ? 'visually-hidden' : 'ui-table__caption'}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{dict.item}</th>
            <th scope="col" className="ui-align-end">{dict.claimed}</th>
            <th scope="col" className="ui-align-end">{dict.payable}</th>
            <th scope="col" className="ui-align-end">{dict.deducted}</th>
            <th scope="col">{dict.reason}</th>
            <th scope="col">{dict.clause}</th>
            {withActions ? <th scope="col"><span className="visually-hidden">{dict.lineActions}</span></th> : null}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <DeductionRow key={item.id} {...item} locale={locale} showActions={withActions} />
          ))}
        </tbody>
        {totals ? (
          <tfoot>
            <tr className="ui-lines__total">
              <th scope="row" data-label={dict.total}>{dict.total}</th>
              <td className="ui-align-end" data-label={dict.claimed}><Amount paise={claimed} locale={locale} strong /></td>
              <td className="ui-align-end" data-label={dict.payable}><Amount paise={payable} locale={locale} variant="payable" strong /></td>
              <td className="ui-align-end" data-label={dict.deducted}>
                {deducted > 0 ? <Amount paise={deducted} locale={locale} variant="deduction" sign="minus" strong /> : '—'}
              </td>
              <td className="ui-lines__total-spacer" colSpan={withActions ? 3 : 2} aria-hidden="true" />
            </tr>
          </tfoot>
        ) : null}
      </table>
    </TableScroll>
  );
}

export interface SettlementHeadlineProps {
  payablePaise: number;
  claimedPaise: number;
  /** paid: "We paid … of …" · approved: "We approved … of …". */
  variant?: 'paid' | 'approved';
  locale?: Locale;
  className?: string;
}

/** The brand promise in one line: "We paid ₹18,400 of ₹21,000. Here is why." */
export function SettlementHeadline({ payablePaise, claimedPaise, variant = 'paid', locale = 'en', className }: SettlementHeadlineProps) {
  const dict = getDictionary(locale).money;
  const template = variant === 'paid' ? dict.settlementHeadline : dict.approvedHeadline;
  // Split the template around the placeholders so the amounts render as styled <Amount> elements.
  const parts = template.split(/(\{payable\}|\{claimed\})/);
  return (
    <p className={cx('ui-settlement-headline', className)}>
      {parts.map((part, i) =>
        part === '{payable}' ? (
          <Amount key={i} paise={payablePaise} locale={locale} variant="payable" strong />
        ) : part === '{claimed}' ? (
          <Amount key={i} paise={claimedPaise} locale={locale} strong />
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}
