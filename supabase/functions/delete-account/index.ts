import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ISOLATE_WINDOW_MS = 60_000;
const ISOLATE_MAX_ATTEMPTS = 3;
const isolateHits = new Map<string, { count: number; resetAt: number }>();

function checkIsolateRateLimit(subject: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const entry = isolateHits.get(subject);
  if (!entry || entry.resetAt <= now) {
    isolateHits.set(subject, { count: 1, resetAt: now + ISOLATE_WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > ISOLATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfter: 0 };
}

function jsonResponse(body: Record<string, unknown>, status: number, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extraHeaders },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Server configuration incomplete" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Missing authorization header" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const isolateLimit = checkIsolateRateLimit(user.id);
  if (!isolateLimit.allowed) {
    return jsonResponse(
      { error: "Too many account deletion requests. Please wait before trying again." },
      429,
      { "Retry-After": String(isolateLimit.retryAfter) },
    );
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: rlRows, error: rlError } = await adminClient.rpc("check_rate_limit", {
    p_bucket: "edge:delete-account",
    p_subject: user.id,
    p_max_attempts: 3,
    p_window_seconds: 3600,
    p_block_seconds: 3600,
  });

  if (rlError) {
    return jsonResponse({ error: "Unable to verify deletion rate limit" }, 500);
  }

  if (Array.isArray(rlRows) && rlRows[0] && rlRows[0].allowed === false) {
    const retryAfter = Number(rlRows[0].retry_after_seconds ?? 60);
    return jsonResponse(
      { error: "Too many account deletion requests. Please try again later." },
      429,
      { "Retry-After": String(Math.max(1, retryAfter)) },
    );
  }

  // 1. Delete user-owned database rows first
  const { error: compErr } = await adminClient
    .from("completions")
    .delete()
    .eq("user_id", user.id);

  if (compErr) {
    return jsonResponse({ error: "Failed to delete completion history" }, 500);
  }

  const { error: gameErr } = await adminClient
    .from("game_state")
    .delete()
    .eq("user_id", user.id);

  if (gameErr) {
    return new Response(JSON.stringify({ error: "Failed to delete commitment history" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { error: entErr } = await adminClient
    .from("user_entitlements")
    .delete()
    .eq("user_id", user.id);

  if (entErr) {
    return jsonResponse({ error: "Failed to delete account entitlement record" }, 500);
  }

  const { error: profErr } = await adminClient
    .from("profiles")
    .delete()
    .eq("user_id", user.id);

  if (profErr) {
    return new Response(JSON.stringify({ error: "Failed to delete profile record" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // 2. Permanently delete auth.users record
  const { error: deleteUserErr } = await adminClient.auth.admin.deleteUser(user.id);
  if (deleteUserErr) {
    return new Response(JSON.stringify({ error: "Failed to delete authentication record" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ deleted: true, userId: user.id }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
