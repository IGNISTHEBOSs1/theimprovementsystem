/**
 * Dual-stack (IPv4 + IPv6) reverse proxy for Supabase.
 *
 * Supabase free-tier project hosts (*.supabase.co) only publish IPv4 A records.
 * On IPv6-only networks (such as routers with broken IPv4 routing and no NAT64),
 * clients cannot reach *.supabase.co directly. Cloudflare Workers serve both
 * IPv6 AAAA and IPv4 A records on the edge and forward traffic to Supabase over
 * Cloudflare's dual-stack backbone.
 *
 * Deploy with:
 *   cd cloudflare/supabase-proxy
 *   npx wrangler login
 *   npx wrangler deploy
 *
 * Then set VITE_SUPABASE_PROXY_URL to your deployed https://<worker>.workers.dev
 * (or custom domain) URL when building the app.
 */

interface Env {
  SUPABASE_UPSTREAM: string;
}

const ALLOWED_PATH_PREFIXES = [
  "/auth/v1/",
  "/rest/v1/",
  "/functions/v1/",
  "/storage/v1/",
  "/realtime/v1/",
];

const DEFAULT_ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, prefer, range, x-supabase-api-version, x-upsert, cache-control";

function buildCorsHeaders(request: Request): Headers {
  const origin = request.headers.get("Origin");
  const requestedHeaders = request.headers.get("Access-Control-Request-Headers");
  const headers = new Headers();

  headers.set("Access-Control-Allow-Origin", origin || "*");
  if (origin) {
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", requestedHeaders || DEFAULT_ALLOW_HEADERS);
  headers.set(
    "Access-Control-Expose-Headers",
    "content-range, range-unit, x-total-count, x-supabase-api-version",
  );
  headers.set("Access-Control-Max-Age", "86400");
  return headers;
}

function isAllowedPath(pathname: string): boolean {
  if (pathname === "/health") return true;
  return ALLOWED_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incomingUrl = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: buildCorsHeaders(request),
      });
    }

    if (incomingUrl.pathname === "/health") {
      const headers = buildCorsHeaders(request);
      headers.set("Content-Type", "application/json");
      return new Response(JSON.stringify({ ok: true, proxy: "kinetic-supabase-proxy" }), {
        status: 200,
        headers,
      });
    }

    if (!isAllowedPath(incomingUrl.pathname)) {
      return new Response("Not Found", {
        status: 404,
        headers: buildCorsHeaders(request),
      });
    }

    const upstreamBase = new URL(env.SUPABASE_UPSTREAM);
    const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, upstreamBase);

    const upstreamHeaders = new Headers(request.headers);
    upstreamHeaders.set("Host", upstreamBase.host);
    // Strip Cloudflare ingress headers so upstream sees a clean proxy hop.
    upstreamHeaders.delete("cf-connecting-ip");
    upstreamHeaders.delete("cf-ipcountry");
    upstreamHeaders.delete("cf-ray");
    upstreamHeaders.delete("cf-visitor");
    upstreamHeaders.delete("cf-worker");

    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const upstreamRequest = new Request(targetUrl.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
    });

    const upstreamResponse = await fetch(upstreamRequest);

    // WebSocket upgrades (Realtime) must be returned untouched.
    if (upstreamResponse.status === 101) {
      return upstreamResponse;
    }

    const responseHeaders = new Headers(upstreamResponse.headers);
    const corsHeaders = buildCorsHeaders(request);
    corsHeaders.forEach((value, key) => {
      responseHeaders.set(key, value);
    });

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  },
};
