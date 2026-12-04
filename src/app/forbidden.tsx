import Link from 'next/link';
import { EmptyState } from '@/ui';
import './messages.css';

export default function Forbidden() {
  return (
    <main id="main-content" className="ui-page-message">
      <h1 className="visually-hidden">Access not allowed</h1>
      <EmptyState
        icon="lock"
        headingLevel={2}
        title="This page is not part of your role"
        body="Your access follows your role, line and region. If you need this for your work, ask your manager to request the role in the control console. Someone else approves the request, and it is recorded."
        action={<Link href="/sign-in" className="ui-btn ui-btn--primary ui-btn--md">Back</Link>}
      />
    </main>
  );
}
