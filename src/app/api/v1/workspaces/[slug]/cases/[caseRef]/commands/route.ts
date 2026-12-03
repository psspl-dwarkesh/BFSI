import { caseRef, notFound, workspaceSlug, writeCase } from '@/features/cases/http';

export async function POST(request: Request, context: { params: Promise<{ slug: string; caseRef: string }> }) {
  const { slug, caseRef: reference } = await context.params;
  if (!workspaceSlug.safeParse(slug).success || !caseRef.safeParse(reference).success) return notFound();
  return writeCase(request, slug, reference);
}
