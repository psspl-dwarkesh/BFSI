import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { listWorkspaces } from './read';

export async function requireWorkspaceSession(path: string) {
  const session = await getSession();
  if (session.status === 'signed-out') redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (session.status === 'unavailable') throw new Error('Workspace connection unavailable');
  return session.db;
}

export async function requireWorkspace(slug: string, path: string) {
  const db = await requireWorkspaceSession(path);
  const memberships = await listWorkspaces(db);
  if (!memberships) throw new Error('Workspace connection unavailable');
  const membership = memberships.find((item) => item.slug === slug);
  if (!membership) notFound();
  return { db, membership };
}
