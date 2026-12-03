import { listCases, notFound, workspaceSlug, writeCase } from '@/features/cases/http';

type Context = { params: Promise<{ slug: string }> };

export async function GET(request: Request, context: Context) {
  const { slug } = await context.params;
  return workspaceSlug.safeParse(slug).success ? listCases(request, slug) : notFound();
}

export async function POST(request: Request, context: Context) {
  const { slug } = await context.params;
  return workspaceSlug.safeParse(slug).success ? writeCase(request, slug, null) : notFound();
}
