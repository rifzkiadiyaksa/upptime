import { publicHistory } from "@/lib/status/history";
export const runtime = "nodejs";
export const maxDuration = 30;
const headers = {
  "cache-control": "public, max-age=30, s-maxage=60, stale-while-revalidate=60",
  "access-control-allow-origin": "https://status.rifzki.my.id",
  "x-content-type-options": "nosniff",
  vary: "Origin",
};
export async function GET(request: Request) {
  const range = new URL(request.url).searchParams.get("range") || "30d";
  if (!["24h", "7d", "14d", "30d", "60d", "90d"].includes(range))
    return Response.json(
      { error: "Invalid availability period." },
      { status: 400, headers: { ...headers, "cache-control": "no-store" } },
    );
  try {
    return Response.json(await publicHistory(range), { headers });
  } catch {
    return Response.json(
      { error: "Availability history could not be loaded." },
      { status: 503, headers: { ...headers, "cache-control": "no-store" } },
    );
  }
}
export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { ...headers, "access-control-allow-methods": "GET, OPTIONS" },
  });
}
