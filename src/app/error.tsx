'use client';
// Any unexpected failure while rendering: nothing was half-saved (every change runs in one transaction).
import Link from 'next/link';
import { EmptyState } from '@/ui/EmptyState';
import { Button } from '@/ui/Button';
import './messages.css';

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main-content" className="ui-page-message">
      <EmptyState
        icon="alert-circle"
        title="This page could not load"
        headingLevel={2}
        body="Nothing you were doing was half-saved. Try again. If it keeps happening, come back in a few minutes."
        action={<span className="ui-page-message__actions"><Button variant="primary" onClick={reset}>Try again</Button><Link href="/" className="ui-btn ui-btn--secondary ui-btn--md">Go to the start</Link></span>}
      />
    </main>
  );
}
