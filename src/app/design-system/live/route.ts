// Demo cursor for <LiveRefresh> on /design-system: changes every 15 seconds.
export function GET() {
  return Response.json(
    { cursor: String(Math.floor(Date.now() / 15_000)) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
