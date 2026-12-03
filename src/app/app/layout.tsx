export const dynamic = 'force-dynamic';
export const metadata = { title: 'Workspace | Casefile', robots: { index: false, follow: false } };

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#workspace-main">Skip to workspace</a>
      <main id="workspace-main" tabIndex={-1}>{children}</main>
    </>
  );
}
