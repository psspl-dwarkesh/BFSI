'use client';

// C8: a customer questions one deducted line. Collapsed to a button until opened, so the settlement sheet stays
// readable. On submit the line goes to an independent reviewer; the page then shows it as under review.
import { useState } from 'react';
import { useActionState } from 'react';
import { Alert, Button, StatusChip, Textarea } from '@/ui';
import { disputeLineAction, type DisputeState } from './actions';

type Status = 'none' | 'open' | 'upheld' | 'overturned' | 'partly_overturned';

export function DisputeLineForm({ claimNo, lineId, status, locale }: { claimNo: string; lineId: string; status: Status; locale: 'en' | 'hi' }) {
  const hi = locale === 'hi';
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<DisputeState | null, FormData>(disputeLineAction, null);

  if (status === 'open' || state?.ok) {
    return <StatusChip tone="info" icon="clock" size="sm">{hi ? 'समीक्षा में' : 'Under review'}</StatusChip>;
  }
  if (status === 'overturned' || status === 'partly_overturned') {
    return <StatusChip tone="good" icon="check" size="sm">{hi ? 'आपके पक्ष में बदला' : 'Revised in your favour'}</StatusChip>;
  }
  if (status === 'upheld') {
    return <StatusChip tone="neutral" size="sm">{hi ? 'समीक्षा पूरी' : 'Reviewed'}</StatusChip>;
  }

  if (!open) {
    return <Button type="button" variant="ghost" size="sm" icon="help" onClick={() => setOpen(true)}>{hi ? 'इस मद पर सवाल' : 'Question this line'}</Button>;
  }

  return (
    <form action={action} className="pg-stack pg-stack--tight">
      <input type="hidden" name="claimNo" value={claimNo} />
      <input type="hidden" name="lineId" value={lineId} />
      <Textarea name="reason" label={hi ? 'यह कटौती क्यों गलत लगती है?' : 'Why does this deduction look wrong?'} rows={3} maxLength={2000} required
        placeholder={hi ? 'जैसे: यह दवा डॉक्टर ने लिखी थी और बिल में शामिल है।' : 'e.g. This medicine was prescribed and is on the bill.'} />
      {state?.error ? <Alert tone="critical" role="alert">{state.error}</Alert> : null}
      <div className="pg-cluster">
        <Button type="submit" variant="primary" size="sm" icon="arrow-right" disabled={pending}>{hi ? 'समीक्षा के लिए भेजें' : 'Send for review'}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>{hi ? 'रहने दें' : 'Cancel'}</Button>
      </div>
    </form>
  );
}
