import Link from 'next/link';

export default function WorkspaceNotFound() {
  return (
    <section>
      <h1>We couldn’t open this page</h1>
      <p>Check the link or open a workspace you have access to.</p>
      <Link href="/app" className="button">Open workspaces</Link>
    </section>
  );
}
