'use client';

// Itemised bill editor shared by the hospital discharge desk, the customer bill break-up and the processor's
// correction form. Rows are typed in rupees; the running total is checked against the bill total the parent form
// holds. The lines travel to the server action as one JSON field and are validated again there.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Locale } from '@/i18n/shared';
import { formatINR } from '@/server/core/money';
import { BILL_CATEGORIES, MAX_BILL_LINES, rupeesToPaise, type BillLineSource } from '@/server/domain/claims/bill-lines';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Input, Select } from '@/ui/Form';
import { StatusChip } from '@/ui/StatusChip';
import './bill-lines.css';

export type BillEditorLine = { category: string; description: string; days: number | null; quantity: number; amountPaise: number; source: BillLineSource };
export type BillEditorStatus = { totalPaise: number; complete: boolean; matches: boolean };

type Row = { key: string; category: string; description: string; qty: string; amount: string; origin: BillEditorLine | null };

const COPY = {
  en: {
    category: 'Category', description: 'What the charge is for', qty: 'Days or quantity', amount: 'Amount', remove: 'Remove', add: 'Add a line',
    line: 'Line', total: 'Lines total', target: 'Bill total', diff: 'Difference', matches: 'Lines match the bill total', short: 'Lines are short by', over: 'Lines are over by',
    noTarget: 'Enter the bill total to check the lines', incomplete: 'Fill in every line', choose: 'Choose', max: `Up to ${MAX_BILL_LINES} lines`,
    source: { hospital: 'Hospital', customer: 'Customer', processor: 'Processor' } as Record<BillLineSource, string>,
  },
  hi: {
    category: 'श्रेणी', description: 'यह शुल्क किस चीज़ का है', qty: 'दिन या मात्रा', amount: 'राशि', remove: 'हटाएँ', add: 'एक पंक्ति जोड़ें',
    line: 'पंक्ति', total: 'पंक्तियों का जोड़', target: 'बिल की कुल राशि', diff: 'अंतर', matches: 'पंक्तियाँ बिल की कुल राशि से मेल खाती हैं', short: 'पंक्तियाँ इतनी कम हैं', over: 'पंक्तियाँ इतनी ज़्यादा हैं',
    noTarget: 'पंक्तियाँ जाँचने के लिए बिल की कुल राशि भरें', incomplete: 'हर पंक्ति पूरी भरें', choose: 'चुनें', max: `अधिकतम ${MAX_BILL_LINES} पंक्तियाँ`,
    source: { hospital: 'अस्पताल', customer: 'ग्राहक', processor: 'प्रोसेसर' } as Record<BillLineSource, string>,
  },
} as const;

const PER_DAY = new Set<string>(BILL_CATEGORIES.filter((c) => c.perDay).map((c) => c.value));

/** How a saved line's days or quantity shows in the field, so an untouched line round-trips unchanged. */
function qtyText(l: BillEditorLine): string {
  if (l.days != null) return String(l.days);
  return PER_DAY.has(l.category) ? '' : String(l.quantity);
}

function toRow(l: BillEditorLine, i: number): Row {
  return { key: `i${i}`, category: l.category, description: l.description, qty: qtyText(l), amount: (l.amountPaise / 100).toFixed(2).replace(/\.00$/, ''), origin: l };
}

const blank = (key: string, category = ''): Row => ({ key, category, description: '', qty: '', amount: '', origin: null });

function rowPaise(r: Row): number | null {
  const p = rupeesToPaise(r.amount);
  return p && p > 0 ? p : null;
}

function rowComplete(r: Row): boolean {
  const qty = r.qty.trim() === '' ? 1 : Number(r.qty);
  return Boolean(r.category) && r.description.trim().length >= 2 && rowPaise(r) !== null && Number.isFinite(qty) && qty > 0;
}

function unchanged(r: Row): boolean {
  const o = r.origin;
  if (!o) return false;
  return o.category === r.category && o.description === r.description.trim() && qtyText(o) === r.qty.trim() && o.amountPaise === rowPaise(r);
}

export function BillLinesEditor({ name = 'linesJson', initial, targetPaise, locale = 'en', showSource = false, onStatus }: {
  name?: string;
  initial?: BillEditorLine[];
  /** The bill total the lines must add up to; null until the parent knows it. */
  targetPaise: number | null;
  locale?: Locale;
  /** Show where each line came from (staff view). Edited lines show as the processor's. */
  showSource?: boolean;
  onStatus?: (status: BillEditorStatus) => void;
}) {
  const t = COPY[locale];
  const uid = useId();
  const added = useRef(0);
  const [rows, setRows] = useState<Row[]>(() => (initial?.length ? initial.map(toRow) : [blank('i0', 'room'), blank('i1')]));
  const totalPaise = rows.reduce((s, r) => s + (rowPaise(r) ?? 0), 0);
  const complete = rows.length > 0 && rows.every(rowComplete);
  const diff = targetPaise === null ? null : totalPaise - targetPaise;
  const matches = diff === 0 && complete;

  useEffect(() => { onStatus?.({ totalPaise, complete, matches }); }, [totalPaise, complete, matches, onStatus]);

  const payload = useMemo(() => JSON.stringify(rows.map((r) => {
    const qty = r.qty.trim() === '' ? null : Number(r.qty);
    return { category: r.category, description: r.description.trim(), days: PER_DAY.has(r.category) ? qty : null, quantity: qty ?? 1, amount: r.amount.trim() };
  })), [rows]);

  const update = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: string) => setRows((all) => (all.length > 1 ? all.filter((r) => r.key !== key) : all));
  const add = () => {
    added.current += 1;
    const key = `n${added.current}`;
    setRows((all) => (all.length < MAX_BILL_LINES ? [...all, blank(key)] : all));
  };
  const fmt = (p: number) => formatINR(p, { locale, paise: p % 100 !== 0 });

  return (
    <div className="bl-editor">
      <input type="hidden" name={name} value={payload} />
      <ol className="bl-rows" role="list">
        {rows.map((r, i) => {
          const n = i + 1;
          const source: BillLineSource | null = showSource ? (r.origin && unchanged(r) ? r.origin.source : 'processor') : null;
          return (
            <li key={r.key} className="bl-row">
              <fieldset className="bl-row__set">
                <legend className="bl-row__legend">
                  <span>{t.line} {n}</span>
                  {source ? <Badge tone="outline">{t.source[source]}</Badge> : null}
                </legend>
                <div className="bl-row__fields">
                  <Select id={`${uid}-c-${r.key}`} label={t.category} value={r.category} required placeholder={t.choose}
                    onChange={(e) => update(r.key, { category: e.target.value })}
                    options={BILL_CATEGORIES.map((c) => ({ value: c.value, label: locale === 'hi' ? c.hi : c.en }))} fieldClassName="bl-f bl-f--cat" />
                  <Input id={`${uid}-d-${r.key}`} label={t.description} value={r.description} required minLength={2} maxLength={160}
                    onChange={(e) => update(r.key, { description: e.target.value })} fieldClassName="bl-f bl-f--desc" />
                  <Input id={`${uid}-q-${r.key}`} label={t.qty} value={r.qty} inputMode="numeric" type="number" min={1} max={PER_DAY.has(r.category) ? 365 : 10000} step="1"
                    onChange={(e) => update(r.key, { qty: e.target.value })} fieldClassName="bl-f bl-f--qty" />
                  <Input id={`${uid}-a-${r.key}`} label={t.amount} value={r.amount} required inputMode="decimal" prefix="₹" autoComplete="off"
                    pattern="[0-9,]+(\.[0-9]{1,2})?" onChange={(e) => update(r.key, { amount: e.target.value })} fieldClassName="bl-f bl-f--amt" />
                  <div className="bl-f bl-f--act">
                    <Button type="button" variant="ghost" size="sm" icon="trash" onClick={() => remove(r.key)} disabled={rows.length === 1} aria-label={`${t.remove} ${t.line.toLowerCase()} ${n}`}>
                      {t.remove}
                    </Button>
                  </div>
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className="pg-cluster pg-cluster--between">
        <Button type="button" variant="secondary" size="sm" icon="plus" onClick={add} disabled={rows.length >= MAX_BILL_LINES}>{t.add}</Button>
        {rows.length >= MAX_BILL_LINES ? <span className="pg-small pg-muted">{t.max}</span> : null}
      </div>
      <div className="bl-total" role="status" aria-live="polite">
        <dl className="bl-total__figures">
          <div><dt>{t.total}</dt><dd className="pg-num">{fmt(totalPaise)}</dd></div>
          <div><dt>{t.target}</dt><dd className="pg-num">{targetPaise === null ? '-' : fmt(targetPaise)}</dd></div>
          {diff !== null && diff !== 0 ? <div><dt>{t.diff}</dt><dd className="pg-num">{fmt(Math.abs(diff))}</dd></div> : null}
        </dl>
        {targetPaise === null ? <StatusChip tone="neutral" size="sm">{t.noTarget}</StatusChip>
          : !complete ? <StatusChip tone="warning" size="sm">{t.incomplete}</StatusChip>
          : matches ? <StatusChip tone="good" size="sm">{t.matches}</StatusChip>
          : <StatusChip tone="warning" size="sm">{diff! < 0 ? t.short : t.over} {fmt(Math.abs(diff!))}</StatusChip>}
      </div>
    </div>
  );
}
