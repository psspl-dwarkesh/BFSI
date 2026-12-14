// Editing configuration in the control console (A3 thresholds, A4 templates): turns a version's body into form fields
// and the submitted form back into a body for draftConfig / editDraft in admin.ts. Pure: no I/O, no server imports,
// so node:test can load it. The outer bounds are never editable here: they are the limits a change is checked against.

import type { MessageTemplate } from '../config.ts';

export type FieldUnit = 'rupees' | 'percent' | 'days' | 'number' | 'list';

export type ThresholdField = {
  /** `fastLaneMaxPaise`, or `stpCapPaise.cashless` for one level of nesting. */
  path: string;
  label: string;
  /** The heading of a nested group, such as "STP cap" for `stpCapPaise.*`. */
  group: string | null;
  unit: FieldUnit;
  /** As shown in the form: paise become rupees, lists are comma separated. */
  value: string;
};

/** Values nobody edits from the form: the outer bounds every change is checked against. */
const LOCKED = new Set(['outerBounds', 'version']);

const ACRONYMS: Array<[RegExp, string]> = [[/\bStp\b/g, 'STP'], [/\bstp\b/g, 'STP'], [/\bIdv\b/g, 'IDV'], [/\bidv\b/g, 'IDV']];

/** `fastLaneMaxPaise` → "Fast lane max", `own_damage` → "Own damage". */
export function fieldLabel(key: string): string {
  let s = key.replace(/Paise$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().trim();
  s = s.charAt(0).toUpperCase() + s.slice(1);
  for (const [re, to] of ACRONYMS) s = s.replace(re, to);
  return s;
}

function unitOf(key: string, value: unknown): FieldUnit | null {
  if (Array.isArray(value)) return value.every((v) => typeof v === 'number') ? 'list' : null;
  if (typeof value !== 'number') return null;
  if (/Paise$/.test(key)) return 'rupees';
  if (/Percent$/.test(key) || /PercentOf/.test(key)) return 'percent';
  if (/Days$/.test(key)) return 'days';
  return 'number';
}

function shown(unit: FieldUnit, value: unknown): string {
  if (unit === 'list') return (value as number[]).join(', ');
  if (unit === 'rupees') return String((value as number) / 100);
  return String(value);
}

/** The editable numbers in a threshold body: top-level numbers and lists, and numbers one level down. */
export function thresholdFields(body: Record<string, unknown>): ThresholdField[] {
  const fields: ThresholdField[] = [];
  for (const [key, value] of Object.entries(body ?? {})) {
    if (LOCKED.has(key)) continue;
    const unit = unitOf(key, value);
    if (unit) {
      fields.push({ path: key, label: fieldLabel(key), group: null, unit, value: shown(unit, value) });
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [child, v] of Object.entries(value as Record<string, unknown>)) {
        if (typeof v !== 'number') continue;
        // A child takes its unit from the parent: every entry of `stpCapPaise` is an amount in paise.
        const childUnit = /Paise$/.test(key) ? 'rupees' : unitOf(child, v);
        if (!childUnit) continue;
        fields.push({ path: `${key}.${child}`, label: fieldLabel(child), group: fieldLabel(key), unit: childUnit, value: shown(childUnit, v) });
      }
    }
  }
  return fields;
}

function parse(unit: FieldUnit, raw: string, label: string): number | number[] | string {
  // Indian grouping ("1,00,000"), a rupee sign or a percent sign typed with the number are fine.
  const text = raw.replace(/[₹,%\s]/g, '');
  if (unit === 'list') {
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return `${label}: enter at least one number`;
    const nums = parts.map(Number);
    if (nums.some((n) => !Number.isInteger(n) || n < 0)) return `${label}: use whole numbers, separated by commas`;
    return nums;
  }
  if (text === '') return `${label}: enter a value`;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return `${label}: enter a number of zero or more`;
  if (unit === 'rupees') {
    if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return `${label}: use at most two decimal places`;
    return Math.round(n * 100);
  }
  if (unit === 'days' && !Number.isInteger(n)) return `${label}: use a whole number of days`;
  if (unit === 'percent' && n > 100) return `${label}: a percentage cannot be above 100`;
  return n;
}

export type EditResult = { ok: true; body: Record<string, unknown>; changed: string[] } | { ok: false; error: string };

/**
 * Applies the submitted values (`f:<path>` → text) to a copy of `base`. Only paths that `thresholdFields(base)` offers
 * are read, so the form cannot add keys or touch the outer bounds. Returns which fields changed.
 */
export function applyThresholdEdits(base: Record<string, unknown>, input: Record<string, string | undefined>): EditResult {
  const body = structuredClone(base) as Record<string, unknown>;
  const changed: string[] = [];
  for (const field of thresholdFields(base)) {
    const raw = input[`f:${field.path}`];
    if (raw === undefined) continue;
    const value = parse(field.unit, raw, field.group ? `${field.group}, ${field.label}` : field.label);
    if (typeof value === 'string') return { ok: false, error: value };
    const [top, child] = field.path.split('.');
    const before = child ? (base[top] as Record<string, unknown>)[child] : base[top];
    if (JSON.stringify(before) === JSON.stringify(value)) continue;
    if (child) (body[top] as Record<string, unknown>)[child] = value;
    else body[top] = value;
    changed.push(field.path);
  }
  return { ok: true, body, changed };
}

export type TemplateText = { enSubject: string; enBody: string; hiSubject: string; hiBody: string };

/** A new template body with the English and Hindi text replaced; category, channels and compliance are kept. */
export function applyTemplateEdits(base: MessageTemplate, text: TemplateText): { ok: true; body: MessageTemplate; changed: boolean } | { ok: false; error: string } {
  const t = { enSubject: text.enSubject.trim(), enBody: text.enBody.trim(), hiSubject: text.hiSubject.trim(), hiBody: text.hiBody.trim() };
  if (!t.enBody || !t.hiBody) return { ok: false, error: 'Write the message in both English and Hindi' };
  if (t.enBody.length > 2000 || t.hiBody.length > 2000 || t.enSubject.length > 200 || t.hiSubject.length > 200) return { ok: false, error: 'The message is too long' };
  const body: MessageTemplate = { ...base, en: { subject: t.enSubject, body: t.enBody }, hi: { subject: t.hiSubject, body: t.hiBody } };
  const changed = JSON.stringify([base.en, base.hi]) !== JSON.stringify([body.en, body.hi]);
  return { ok: true, body, changed };
}
