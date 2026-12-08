'use client';

import { useActionState } from 'react';
import { Alert } from '@/ui/Alert';
import { Input } from '@/ui/Form';
import { StatusChip } from '@/ui/StatusChip';
import { SubmitButton } from '@/ui/SubmitButton';
import { formatReadValue, wasFound, type StoredExtraction } from '@/lib/document-reading';
import { confirmDocumentFieldAction } from './actions';

type Doc = { id: string; docType: string; fileName: string; version: number; extraction: StoredExtraction | null };

const METHOD_LABEL: Record<string, string> = {
  image_ocr: 'Photo read by OCR', pdf_text: 'PDF text layer', pdf_ocr: 'Scanned PDF read by OCR', plain_text: 'Text file', none: 'Could not be read',
};

function confidenceTone(c: number, threshold: number) {
  return c >= threshold ? 'good' : c >= 0.6 ? 'warning' : 'critical';
}

function ConfirmField({ claimNo, documentId, fieldKey, label, value }: { claimNo: string; documentId: string; fieldKey: string; label: string; value: string }) {
  const [error, action] = useActionState(confirmDocumentFieldAction, null);
  return (
    <form action={action} className="ops-read__confirm">
      <input type="hidden" name="claimNo" value={claimNo} />
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="fieldKey" value={fieldKey} />
      <Input name="value" label={`${label} as shown on the document`} labelHidden defaultValue={value} required maxLength={200} placeholder="Type it as shown" />
      <SubmitButton size="sm" variant="secondary" pendingLabel="Saving…">{value ? 'Confirm' : 'Save'}</SubmitButton>
      {error ? <Alert tone="critical" role="alert" compact>{error}</Alert> : null}
    </form>
  );
}

/** What the document reader found on each file, with the checks against the claim. Low-confidence fields can be confirmed. */
export function DocumentReadings({ claimNo, documents, canConfirm, threshold }: { claimNo: string; documents: Doc[]; canConfirm: boolean; threshold: number }) {
  const read = documents.filter((d) => d.extraction && (d.extraction.fields?.length || d.extraction.checks?.length || d.extraction.method));
  if (!read.length) return null;
  return (
    <div className="ops-read">
      <p className="pg-section-title">What the documents say</p>
      {read.map((d) => {
        const x = d.extraction!;
        const fields = x.fields ?? [];
        const differs = (x.checks ?? []).filter((c) => c.result === 'differs');
        const open = differs.some((c) => !c.reviewedBy) || fields.some((f) => f.confidence < threshold);
        const foundCount = fields.filter(wasFound).length;
        return (
          <details key={d.id} className="ops-read__doc" open={open}>
            <summary className="ops-read__summary">
              <span className="ops-read__title">{d.docType} <span className="pg-muted pg-small">v{d.version} · {d.fileName}</span></span>
              <span className="pg-cluster">
                <StatusChip tone="neutral" size="sm">{foundCount} of {fields.length} fields</StatusChip>
                {differs.length ? <StatusChip tone={differs.every((c) => c.reviewedBy) ? 'neutral' : 'warning'} size="sm">{differs.length} differ{differs.length === 1 ? 's' : ''}</StatusChip> : null}
              </span>
            </summary>
            <div className="pg-stack pg-stack--tight">
              <p className="pg-small pg-muted">
                {METHOD_LABEL[x.method ?? ''] ?? 'Read'}{x.engine ? ` · ${x.engine}` : ''}{typeof x.quality?.meanConfidence === 'number' ? ` · text confidence ${x.quality.meanConfidence.toFixed(2)}` : ''}{typeof x.ms === 'number' ? ` · ${(x.ms / 1000).toFixed(1)} s` : ''}
              </p>
              {differs.map((c) => (
                <Alert key={c.key} tone={c.reviewedBy ? 'info' : 'warning'} compact title={c.reviewedBy ? 'Reviewed' : 'Differs from the claim'}>{c.note}</Alert>
              ))}
              {fields.length ? (
                <table className="ops-read__table">
                  <caption className="visually-hidden">Fields read from {d.docType}</caption>
                  <thead><tr><th scope="col">Field</th><th scope="col">Read</th><th scope="col">Confidence</th>{canConfirm ? <th scope="col"><span className="visually-hidden">Confirm</span></th> : null}</tr></thead>
                  <tbody>
                    {fields.map((f) => {
                      const found = wasFound(f);
                      const shown = formatReadValue(f);
                      return (
                        <tr key={f.key}>
                          <th scope="row">{f.label}{f.required ? '' : <span className="pg-muted pg-small"> (optional)</span>}</th>
                          <td>{found ? <span className="ops-read__value">{shown}</span> : <span className="pg-muted">Not found on the document</span>}
                            {f.corrected ? <span className="pg-small pg-muted"> · corrected by staff</span> : f.confirmedBy ? <span className="pg-small pg-muted"> · confirmed by staff</span> : null}</td>
                          <td><StatusChip tone={confidenceTone(f.confidence, threshold)} size="sm">{f.confidence.toFixed(2)}</StatusChip></td>
                          {canConfirm ? (
                            <td>{f.confidence < threshold ? <ConfirmField claimNo={claimNo} documentId={d.id} fieldKey={f.key} label={f.label} value={f.value} /> : null}</td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <p className="pg-small pg-muted">No fields to read on this document type.</p>}
              {x.text ? (
                <details className="ops-read__text">
                  <summary className="pg-small">Full text read</summary>
                  <pre>{x.text}</pre>
                </details>
              ) : null}
            </div>
          </details>
        );
      })}
    </div>
  );
}
