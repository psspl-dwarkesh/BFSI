import { caseRef, getCase, notFound, workspaceSlug } from '@/features/cases/http';

export async function GET(request: Request, context: { params: Promise<{ slug: string; caseRef: string }> }) {
  const { slug, caseRef: reference } = await context.params;
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) return notFound();
  return getCase(request, slug, reference);
}
