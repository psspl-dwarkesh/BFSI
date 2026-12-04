import type { ReactNode } from 'react';
import { formatTime, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';
import { StatusChip, type StatusTone } from './StatusChip';
import { cx } from './cx';

export type DocumentState = 'received' | 'readable' | 'verified' | 'unreadable' | 'superseded';
export type DocumentTrust = 'live_capture' | 'gallery';

const STATE_TONE: Record<DocumentState, StatusTone> = {
  received: 'info',
  readable: 'info',
  verified: 'good',
  unreadable: 'warning',
  superseded: 'neutral',
};

export interface DocumentCardProps {
  /** Human document type: "Discharge summary", "Final hospital bill". */
  docType: string;
  fileName?: string;
  version?: number;
  state: DocumentState;
  /** Full SHA-256 hex; shown shortened with the full value in the tooltip. */
  sha256?: string;
  /** ISO time the upload was received. Shown as "received 14:02". */
  receivedAt?: string;
  /** Where it came from: "Uploaded by you", "Hospital desk", "WhatsApp". */
  source?: string;
  /** live_capture is trusted more than gallery (tamper resistance). */
  trust?: DocumentTrust;
  /** Buttons / links: view, replace, download. */
  actions?: ReactNode;
  /** Extra line, e.g. why it was unreadable. */
  note?: ReactNode;
  locale?: Locale;
  className?: string;
}

export function shortHash(hash: string): string {
  return hash.length > 14 ? `${hash.slice(0, 8)}…${hash.slice(-4)}` : hash;
}

/** One uploaded document with its per-document state and a receipt: hash + "received 14:02" (§21.3). */
export function DocumentCard({ docType, fileName, version, state, sha256, receivedAt, source, trust, actions, note, locale = 'en', className }: DocumentCardProps) {
  const dict = getDictionary(locale);
  return (
    <article className={cx('ui-doc', `ui-doc--${state}`, className)}>
      <div className="ui-doc__icon" aria-hidden="true">
        <Icon name={state === 'verified' ? 'shield-check' : 'file-text'} size={22} />
      </div>
      <div className="ui-doc__main">
        <div className="ui-doc__head">
          <h3 className="ui-doc__title">
            {docType}
            {version ? <span className="ui-doc__version">{interpolate(dict.document.version, { n: version })}</span> : null}
          </h3>
          <StatusChip tone={STATE_TONE[state]} size="sm">{dict.documentState[state]}</StatusChip>
        </div>
        {fileName ? <p className="ui-doc__file">{fileName}</p> : null}
        <ul className="ui-doc__meta">
          {receivedAt ? (
            <li>
              <Icon name="clock" size={14} />
              <time dateTime={isoString(receivedAt)}>{interpolate(dict.document.receivedAt, { time: formatTime(receivedAt, locale) })}</time>
            </li>
          ) : null}
          {source ? (
            <li>
              <Icon name="inbox" size={14} />
              {interpolate(dict.document.source, { source })}
            </li>
          ) : null}
          {trust ? (
            <li className={cx('ui-doc__trust', `ui-doc__trust--${trust}`)}>
              <Icon name={trust === 'live_capture' ? 'camera' : 'image'} size={14} />
              {dict.documentTrust[trust]}
            </li>
          ) : null}
          {sha256 ? (
            <li title={`${dict.document.fingerprintHint} SHA-256: ${sha256}`}>
              <Icon name="key" size={14} />
              <span className="visually-hidden">{dict.document.fingerprint}: </span>
              <code className="ui-doc__hash">{shortHash(sha256)}</code>
            </li>
          ) : null}
        </ul>
        {note ? <p className="ui-doc__note">{note}</p> : null}
        {actions ? <div className="ui-doc__actions">{actions}</div> : null}
      </div>
    </article>
  );
}
