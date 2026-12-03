'use client';

export default function SiteError({ reset }: { reset: () => void }) {
  return <main className="account-page"><h1>Page temporarily unavailable</h1>
    <p>Please try again shortly.</p><button className="button" onClick={reset}>Retry</button></main>;
}
