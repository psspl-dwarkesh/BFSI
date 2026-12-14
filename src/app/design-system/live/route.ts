// Cursor for <LiveRefresh> on /design-system: changes every 15 seconds. Like the page, not served in production.
export function GET() {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  return Response.json(
    { cursor: String(Math.floor(Date.now() / 15_000)) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
