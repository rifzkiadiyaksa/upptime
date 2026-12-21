import { centralSession } from "@/lib/account-session";
import { csrf, requireMutation } from "@/lib/security";
import { query } from "@/lib/db";
import {
  services,
  publicSnapshot,
  serviceDetail,
  incidents,
  adminData,
  mutate,
  ingest,
} from "@/lib/status/store";
import { allowedAdmin } from "@/lib/status/core.mjs";
import { verifyMonitorToken } from "@/lib/status/oidc.mjs";
export const runtime = "nodejs";
export const maxDuration = 60;
const PUBLIC = "https://status.rifzki.my.id",
  SSO = "https://sso.rifzki.my.id";
function reply(value: unknown, status = 200, publicData = false) {
  return Response.json(value, {
    status,
    headers: {
      "cache-control": publicData
        ? "public, max-age=30, s-maxage=60, stale-while-revalidate=60"
        : "no-store",
      "access-control-allow-origin": PUBLIC,
      vary: "Origin",
      "x-content-type-options": "nosniff",
    },
  });
}
async function admin(request: Request) {
  if (
    new URL(request.url).hostname !== "sso.rifzki.my.id" &&
    process.env.NODE_ENV === "production"
  )
    return null;
  const s = await centralSession(request.headers);
  if (!s) return null;
  const [u] = await query<{ role: string; banned: boolean }>(
    'select role,banned from "user" where id=$1',
    [s.user.id],
  );
  return u && allowedAdmin({...s.user,...u}) ? s : null;
}
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params,
      route = path.join("/"),
      url = new URL(request.url);
    if (request.method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": PUBLIC,
          "access-control-allow-methods": "GET, OPTIONS",
          "cache-control": "public,max-age=600",
        },
      });
    if (request.method === "GET" && route === "public")
      return reply(await publicSnapshot(), 200, true);
    if (
      request.method === "GET" &&
      path[0] === "service" &&
      path.length === 2
    ) {
      if (!/^[a-f0-9-]{36}$/i.test(path[1]))
        return reply({ error: "Service not found." }, 404);
      const detail = await serviceDetail(path[1]);
      return detail
        ? reply(detail, 200, true)
        : reply({ error: "Service not found." }, 404);
    }
    if (request.method === "GET" && route === "incidents") {
      const page = Math.max(
        0,
        Math.min(1000, Number(url.searchParams.get("page")) || 0),
      );
      return reply(await incidents(Math.floor(page)), 200, true);
    }
    if (route === "registry" || route === "ingest") {
      let identity;
      try {
        identity = await verifyMonitorToken(
          request.headers.get("authorization")?.replace(/^Bearer /, "") || "",
        );
      } catch {
        return reply(
          { error: "Monitoring identity could not be verified." },
          401,
        );
      }
      if (request.method === "GET" && route === "registry")
        return reply({ services: (await services()).filter((s) => s.enabled) });
      if (request.method === "POST" && route === "ingest") {
        if (Number(request.headers.get("content-length") || 0) > 131072)
          return reply({ error: "Batch too large." }, 413);
        const raw = await request.text();
        if (raw.length > 131072)
          return reply({ error: "Batch too large." }, 413);
        return reply(await ingest(JSON.parse(raw), identity));
      }
      return reply({ error: "Method not allowed." }, 405);
    }
    const session = await admin(request);
    if (!session)
      return reply(
        {
          error: "Administrator access is required.",
          login:
            SSO +
            "/login?continue=" +
            encodeURIComponent(SSO + "/status-admin"),
        },
        401,
      );
    if (request.method === "GET" && route === "session")
      return reply({
        user: { name: session.user.name, email: session.user.email },
        csrf: csrf(session.session.token),
      });
    if (
      path[0] !== "admin" ||
      !["services", "incidents", "maintenance", "pipeline", "audit"].includes(
        path[1],
      )
    )
      return reply({ error: "Not found." }, 404);
    if (request.method === "GET")
      return reply(
        path[1] === "incidents"
          ? await incidents(
              Math.max(
                0,
                Math.min(
                  1000,
                  Math.floor(Number(url.searchParams.get("page")) || 0),
                ),
              ),
              undefined,
              true,
            )
          : await adminData(path[1]),
      );
    if (
      !["POST", "PATCH"].includes(request.method) ||
      !["services", "incidents", "maintenance"].includes(path[1])
    )
      return reply({ error: "Method not allowed." }, 405);
    if (
      request.headers.get("origin") !== SSO ||
      !request.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({ error: "Request origin rejected." }, 403);
    requireMutation(request, session.session.token);
    if (Number(request.headers.get("content-length") || 0) > 65536)
      return reply({ error: "Request too large." }, 413);
    const raw = await request.text();
    if (raw.length > 65536) return reply({ error: "Request too large." }, 413);
    return reply(
      await mutate(session.user.email, path[1], path[2], JSON.parse(raw)),
      request.method === "POST" ? 201 : 200,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    if (message === "CONFLICT")
      return reply(
        { error: "This record changed. Reload before saving." },
        409,
      );
    if (/identity|signature|verification|algorithm/.test(message))
      return reply(
        { error: "Monitoring identity could not be verified." },
        401,
      );
    if (/CSRF/.test(message)) return reply({ error: "Request rejected." }, 403);
    if (/unique constraint/.test(message))
      return reply(
        { error: "A service with that identifier already exists." },
        409,
      );
    if (
      /required|Invalid|invalid|Choose|valid|limit|replay|HTTP result|resolve after|no longer|Complete both/.test(
        message,
      )
    )
      return reply({ error: message }, 400);
    console.error(
      JSON.stringify({
        event: "status_api_error",
        type: error instanceof Error ? error.name : "unknown",
      }),
    );
    return reply(
      { error: "Status data is temporarily unavailable. Please retry." },
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const OPTIONS = handle;
