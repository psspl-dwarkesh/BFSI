import type { CaseSummary } from './http';

export const stageLabels: Record<CaseSummary['stage'], string> = {
  draft: 'Draft', review_ready: 'Ready for review', in_review: 'In review',
  needs_evidence: 'Needs evidence',
  decision_ready: 'Awaiting decision', approved: 'Approved', declined: 'Declined',
};

export const nextSteps: Record<CaseSummary['stage'], string> = {
  draft: 'Intake completes the draft', review_ready: 'Analyst claims the case', in_review: 'Assigned analyst reviews the case',
  needs_evidence: 'Intake supplies the requested evidence',
  decision_ready: 'Independent approver reviews the recommendation', approved: 'Simulated approval recorded', declined: 'Simulated decline recorded',
};

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

export function displayAmount(amount: string | null) {
  return amount === null ? '—' : currency.format(Number(amount) / 100);
}

export function displayDate(value: string) {
  return `${date.format(new Date(value))} IST`;
}

export function decimalAmount(amount: string | null) {
  if (amount === null) return '';
  const padded = amount.padStart(3, '0');
  return `${padded.slice(0, -2)}.${padded.slice(-2)}`;
}
