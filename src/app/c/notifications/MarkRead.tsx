'use client';

import { useEffect } from 'react';
import { markNotificationsRead } from './actions';

/** Runs once when the page is seen. The unread highlight stays for this visit so the customer can still spot what is new. */
export function MarkRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread > 0) void markNotificationsRead();
  }, [unread]);
  return null;
}
