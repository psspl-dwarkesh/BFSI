// Read-only table of entered bill lines with their total, and the source of each line for staff views.
import type { Locale } from '@/i18n/shared';
import { BILL_CATEGORIES, type EnteredBillLine } from '@/server/domain/claims/bill-lines';
import { Amount, Badge, DataTable, type DataTableColumn } from '@/ui';
import './bill-lines.css';

const SOURCE = {
  en: { hospital: 'Hospital', customer: 'Customer', processor: 'Processor' },
  hi: { hospital: 'अस्पताल', customer: 'आप', processor: 'हमारी टीम' },
} as const;

export function SavedBillLines({ lines, locale = 'en', showSource = false, caption }: { lines: EnteredBillLine[]; locale?: Locale; showSource?: boolean; caption: string }) {
  const hi = locale === 'hi';
  const label = (c: string) => {
    const cat = BILL_CATEGORIES.find((x) => x.value === c);
    return cat ? (hi ? cat.hi : cat.en) : c;
  };
  const columns: DataTableColumn<EnteredBillLine>[] = [
    { key: 'lineNo', header: '#', render: (l) => <span className="pg-num">{l.lineNo}</span> },
    { key: 'description', header: hi ? 'विवरण' : 'Description', rowHeader: true, render: (l) => l.description },
    { key: 'category', header: hi ? 'श्रेणी' : 'Category', hideBelow: 'sm', render: (l) => label(l.category) },
    { key: 'qty', header: hi ? 'दिन या मात्रा' : 'Days or quantity', align: 'end', hideBelow: 'md', render: (l) => <span className="pg-num">{l.days ?? l.quantity}</span> },
    ...(showSource ? [{ key: 'source', header: hi ? 'किसने भरा' : 'Entered by', render: (l: EnteredBillLine) => <Badge tone="outline">{SOURCE[locale][l.source]}</Badge> }] : []),
    { key: 'amount', header: hi ? 'राशि' : 'Amount', align: 'end', render: (l) => <Amount paise={l.amountPaise} locale={locale} /> },
  ];
  const total = lines.reduce((s, l) => s + l.amountPaise, 0);
  return (
    <div className="bl-saved">
      <DataTable caption={caption} captionHidden rowKey={(l) => String(l.lineNo)} rows={lines} columns={columns} />
      <p className="pg-cluster pg-cluster--between"><span className="pg-muted">{hi ? 'पंक्तियों का जोड़' : 'Lines total'}</span><Amount paise={total} locale={locale} strong /></p>
    </div>
  );
}
