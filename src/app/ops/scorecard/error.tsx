'use client';
// A failed scorecard read: the figures are read-only, so nothing was changed. Offer a retry in place.
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';

export default function ScorecardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="pg">
      <EmptyState
        icon="alert-circle"
        title="The value scorecard could not load"
        headingLevel={2}
        body="Nothing was changed. Try again. If it keeps happening, pick a shorter period or come back in a few minutes."
        action={<Button variant="primary" onClick={reset}>Try again</Button>}
      />
    </div>
  );
}
