export const dynamic = "force-dynamic";

function healthResponse(includeBody: boolean) {
  return new Response(includeBody ? "ok\n" : null, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export function GET() {
  return healthResponse(true);
}

export function HEAD() {
  return healthResponse(false);
}
