import { useId } from 'react';
import { formatDateTime, getDictionary, interpolate, isoString, type Locale } from '@/i18n/shared';
import { cx } from './cx';

export interface ConsentToggleProps {
  /** Purpose key (e.g. 'renewal_reminders'). Labelled from the shared dictionary when known. */
  purpose: string;
  /** Override the purpose label. */
  purposeLabel?: string;
  description?: string;
  /** Channel key ('sms' | 'whatsapp' | 'email' | 'voice' | 'app' | …). */
  channel: string;
  channelLabel?: string;
  granted: boolean;
  /** ISO time of the last change; null if never changed. */
  changedAt?: string | null;
  /**
   * Server Action receiving FormData with: purpose, channel, granted ('true' | 'false' — the NEW state),
   * plus any hiddenFields. Record the change in the consent ledger and revalidate.
   */
  action: (formData: FormData) => void | Promise<void>;
  hiddenFields?: Record<string, string>;
  disabled?: boolean;
  locale?: Locale;
  className?: string;
}

/** Consent ledger row: purpose, channel, on/off switch that posts to a Server Action, last-changed timestamp. */
export function ConsentToggle({
  purpose,
  purposeLabel,
  description,
  channel,
  channelLabel,
  granted,
  changedAt,
  action,
  hiddenFields,
  disabled,
  locale = 'en',
  className,
}: ConsentToggleProps) {
  const dict = getDictionary(locale);
  const id = useId();
  const labelId = `${id}-label`;
  const metaId = `${id}-meta`;
  const label = purposeLabel ?? (dict.consentPurpose as Record<string, string>)[purpose] ?? purpose;
  const chan = channelLabel ?? (dict.channel as Record<string, string>)[channel] ?? channel;
  return (
    <form action={action} className={cx('ui-consent', granted && 'ui-consent--on', className)}>
      <input type="hidden" name="purpose" value={purpose} />
      <input type="hidden" name="channel" value={channel} />
      {hiddenFields ? Object.entries(hiddenFields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <div className="ui-consent__text">
        <p id={labelId} className="ui-consent__purpose">{label}</p>
        {description ? <p className="ui-consent__desc">{description}</p> : null}
        <p id={metaId} className="ui-consent__meta">
          <span>{interpolate(dict.consent.via, { channel: chan })}</span>
          <span aria-hidden="true"> · </span>
          {changedAt ? (
            <time dateTime={isoString(changedAt)}>{interpolate(dict.consent.lastChanged, { date: formatDateTime(changedAt, locale) })}</time>
          ) : (
            <span>{dict.consent.never}</span>
          )}
        </p>
      </div>
      <button
        type="submit"
        name="granted"
        value={granted ? 'false' : 'true'}
        role="switch"
        aria-checked={granted}
        aria-labelledby={labelId}
        aria-describedby={metaId}
        disabled={disabled}
        className="ui-switch"
      >
        <span className="ui-switch__track" aria-hidden="true">
          <span className="ui-switch__thumb" />
        </span>
        <span className="ui-switch__state">{granted ? dict.consent.on : dict.consent.off}</span>
      </button>
    </form>
  );
}
