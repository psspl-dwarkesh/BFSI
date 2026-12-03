import Link from 'next/link';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { SignInForm } from './sign-in-form';

export const metadata = { title: 'Sign in | Casefile', robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main className="account-page">
      <Link className="brand-link" href="/">Casefile</Link>
      <section className="account-panel" aria-labelledby="account-heading">
        <h1 id="account-heading">Sign in to Casefile</h1>
        <p>Use the account provided by your workspace administrator.</p>
        {getSupabaseConfig() ? <SignInForm next={typeof next === 'string' ? next : '/app'} />
          : <p className="form-error" role="status">Workspace sign-in is currently unavailable.</p>}
      </section>
    </main>
  );
}
