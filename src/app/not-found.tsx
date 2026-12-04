import Link from 'next/link';
import { EmptyState } from '@/ui';
import './messages.css';

export default function NotFound() {
  return (
    <main id="main-content" className="ui-page-message">
      <h1 className="visually-hidden">Page not found</h1>
      <EmptyState
        icon="search"
        headingLevel={2}
        title="We could not find that page"
        body="The link may be old, or the record may belong to someone else. Claim and policy pages open only for the people allowed to see them."
        action={<Link href="/" className="ui-btn ui-btn--primary ui-btn--md">Go to the start</Link>}
      />
    </main>
  );
}
