import { createClient } from '@supabase/supabase-js';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { Database } from './types';
import { logNetworkError, logSupabaseError, PERF_THRESHOLDS_MS } from '@/lib/devDiagnostics';

const SUPABASE_URL = "https://xbrzrxfntixkiykfczjf.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhicnpyeGZudGl4a2l5a2ZjempmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MzgxODQsImV4cCI6MjA4OTQxNDE4NH0.pnPti3O2u14daEWAen3Y2LvZHXeFYMFg7bWLJmXr-ZA";

function normalizeHeaders(headersInit?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headersInit) return result;
  if (headersInit instanceof Headers) {
    headersInit.forEach((value, key) => {
      result[key] = value;
    });
  } else if (Array.isArray(headersInit)) {
    for (const [key, value] of headersInit) {
      result[key] = value;
    }
  } else {
    for (const [key, value] of Object.entries(headersInit)) {
      if (value !== undefined) result[key] = String(value);
    }
  }
  return result;
}

function buildSafeResponseHeaders(rawHeaders?: Record<string, string>): Headers {
  const headers = new Headers();
  if (!rawHeaders || typeof rawHeaders !== 'object') return headers;
  const skip = new Set(['content-encoding', 'transfer-encoding', 'content-length']);
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (!key || value == null) continue;
    if (skip.has(key.toLowerCase())) continue;
    try {
      headers.append(key, Array.isArray(value) ? value.join(', ') : String(value));
    } catch {
      // Skip malformed header entries returned by native HttpURLConnection
    }
  }
  return headers;
}

/**
 * Resilient fetch for Supabase calls:
 * 1. Uses standard fetch() first.
 * 2. On Android/iOS native WebViews, if WebView fetch fails (e.g. QUIC/DNS/socket reset),
 *    falls back to CapacitorHttp native networking (HttpURLConnection).
 * 3. On web, retries once after 350ms on transient network failures.
 */
const resilientFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (err) {
    if (Capacitor.isNativePlatform()) {
      const isRequest = typeof Request !== 'undefined' && input instanceof Request;
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? (isRequest ? input.method : 'GET')).toUpperCase();
      const headers = normalizeHeaders(init?.headers ?? (isRequest ? input.headers : undefined));

      let data: unknown = undefined;
      if (method !== 'GET' && method !== 'HEAD') {
        data = init?.body;
        if (data === undefined && isRequest) {
          try {
            const text = await input.clone().text();
            if (text) data = text;
          } catch {
            // Leave body undefined if Request body cannot be cloned/read
          }
        }
        if (typeof data === 'string') {
          const contentType = headers['content-type'] || headers['Content-Type'] || '';
          if (contentType.includes('application/json')) {
            try {
              data = JSON.parse(data);
            } catch {
              // Keep raw string
            }
          }
        }
      }

      const nativeRes = await CapacitorHttp.request({
        url,
        method,
        headers,
        data,
        connectTimeout: 12000,
        readTimeout: 15000,
      });

      const status =
        typeof nativeRes.status === 'number' && nativeRes.status >= 200 && nativeRes.status <= 599
          ? nativeRes.status
          : 502;
      const isNullBodyStatus = status === 204 || status === 205 || status === 304;
      const responseBody = isNullBodyStatus
        ? null
        : typeof nativeRes.data === 'string'
          ? nativeRes.data
          : nativeRes.data == null
            ? ''
            : JSON.stringify(nativeRes.data);

      return new Response(responseBody, {
        status,
        headers: buildSafeResponseHeaders(nativeRes.headers),
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 350));
    return await fetch(input, init);
  }
};

/**
 * Dev-only network diagnostics: logs ONLY failed requests (thrown network
 * errors, or HTTP status >= 400) and requests slower than the network
 * threshold. Successful, fast requests produce zero output — this is not
 * a request logger, it's a failure/slowness detector. In production this
 * function doesn't exist in the bundle at all (see below).
 */
const devDiagnosticFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const start = performance.now();

  let response: Response;
  try {
    response = await resilientFetch(input, init);
  } catch (err) {
    const durationMs = performance.now() - start;
    logNetworkError({ url, method, durationMs, body: err instanceof Error ? err.message : err });
    throw err;
  }

  const durationMs = performance.now() - start;

  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.clone().text();
    } catch {
      body = '(could not read response body)';
    }
    logNetworkError({ url, method, status: response.status, body, durationMs });
  } else if (durationMs > PERF_THRESHOLDS_MS.network) {
    logNetworkError({ url, method, status: response.status, body: '(request succeeded but was slow)', durationMs });
  }

  return response;
};

// Purge corrupted Supabase auth storage entries before client init so malformed
// JSON or empty tokens never trigger an initialization failure loop.
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const authStorageKey = 'sb-xbrzrxfntixkiykfczjf-auth-token';
    const rawSession = window.localStorage.getItem(authStorageKey);
    if (rawSession !== null) {
      const parsed = JSON.parse(rawSession) as Record<string, unknown> | null;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.access_token !== 'string' ||
        !parsed.access_token ||
        typeof parsed.refresh_token !== 'string' ||
        !parsed.refresh_token
      ) {
        window.localStorage.removeItem(authStorageKey);
      }
    }
  } catch {
    try {
      window.localStorage.removeItem('sb-xbrzrxfntixkiykfczjf-auth-token');
    } catch {
      // Ignore storage removal errors
    }
  }
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  },
  global: {
    fetch: import.meta.env?.DEV ? devDiagnosticFetch : resilientFetch,
  },
});

/**
 * Dev-only Supabase operation diagnostics: wraps supabase.from(table) so
 * that any query which errors, or takes longer than the Supabase query
 * threshold, is logged via logSupabaseError(). Successful, fast queries
 * produce zero output. This wraps whichever chained method the caller
 * eventually awaits (.select().eq().maybeSingle(), etc.) regardless of
 * chain length, without altering what data/errors are returned to the
 * real caller.
 *
 * This entire block is skipped in production — supabase.from is left as
 * the original, unwrapped method, so there is no proxy overhead at all.
 */
if (import.meta.env.DEV) {
  const originalFrom = supabase.from.bind(supabase);

  function wrapBuilder<T extends object>(builder: T, operationLabel: string): T {
    return new Proxy(builder, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);

        if (prop === 'then' && typeof value === 'function') {
          const start = performance.now();
          return function (this: unknown, onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
            return (value as (...a: unknown[]) => Promise<unknown>).call(
              target,
              (result: { error?: unknown }) => {
                const durationMs = performance.now() - start;
                if (result && result.error) {
                  logSupabaseError({ operation: operationLabel, error: result.error, durationMs });
                } else if (durationMs > PERF_THRESHOLDS_MS.supabase) {
                  logSupabaseError({ operation: operationLabel, error: '(query succeeded but was slow)', durationMs });
                }
                return onFulfilled ? onFulfilled(result) : result;
              },
              (err: unknown) => {
                const durationMs = performance.now() - start;
                logSupabaseError({ operation: operationLabel, error: err, durationMs });
                if (onRejected) return onRejected(err);
                throw err;
              }
            );
          };
        }

        if (typeof value === 'function') {
          return function (this: unknown, ...args: unknown[]) {
            const result = (value as (...a: unknown[]) => unknown).apply(target, args);
            if (result && typeof result === 'object' && typeof (result as { then?: unknown }).then === 'function') {
              return wrapBuilder(result as object, operationLabel);
            }
            return result;
          };
        }

        return value;
      },
    }) as T;
  }

  // Dev-only diagnostic override of the public method signature
  supabase.from = (table: string) => {
    const builder = originalFrom(table as never);
    return wrapBuilder(builder, `${table}.query`);
  };
}
