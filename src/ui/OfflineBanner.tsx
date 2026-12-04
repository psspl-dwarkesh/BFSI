'use client';

import { useSyncExternalStore } from 'react';
import { getDictionary, type Locale } from '@/i18n/shared';
import { Icon } from './Icon';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export interface OfflineBannerProps {
  locale?: Locale;
  /** Override the body text (e.g. "3 actions are queued and will be sent when you are back online"). */
  message?: string;
}

/** Shows a polite banner while the browser is offline. Renders nothing when online. */
export function OfflineBanner({ locale = 'en', message }: OfflineBannerProps) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const dict = getDictionary(locale).network;
  return (
    <div className="ui-offline" role="status" aria-live="polite">
      {online ? null : (
        <div className="ui-alert ui-alert--warning ui-alert--banner">
          <Icon name="wifi-off" size={20} className="ui-alert__icon" />
          <div className="ui-alert__content">
            <p className="ui-alert__title">{dict.offlineTitle}</p>
            <div className="ui-alert__body">{message ?? dict.offlineBody}</div>
          </div>
        </div>
      )}
    </div>
  );
}
