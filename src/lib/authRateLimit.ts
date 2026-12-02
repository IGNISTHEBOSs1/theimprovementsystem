import { supabase } from "@/integrations/supabase/client";

export type AuthRateLimitAction = "signin" | "signup" | "reset";

export const MIN_HUMAN_INTERACTION_MS = 1200;

interface RateLimitPolicy {
  bucket: "auth:signin" | "auth:signup" | "auth:reset";
  maxAttempts: number;
  windowSeconds: number;
  blockSeconds: number;
}

export const AUTH_RATE_LIMIT_POLICIES: Record<AuthRateLimitAction, RateLimitPolicy> = {
  signin: {
    bucket: "auth:signin",
    maxAttempts: 5,
    windowSeconds: 300,
    blockSeconds: 30,
  },
  signup: {
    bucket: "auth:signup",
    maxAttempts: 3,
    windowSeconds: 600,
    blockSeconds: 60,
  },
  reset: {
    bucket: "auth:reset",
    maxAttempts: 3,
    windowSeconds: 900,
    blockSeconds: 60,
  },
};

interface StoredLimitState {
  attempts: number;
  windowStartedAt: number;
  blockedUntil: number | null;
  lockoutStreak: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STORAGE_PREFIX = "kinetic_auth_rl_";
const memoryFallbackStorage = new Map<string, string>();

function getDefaultStorage(): StorageLike {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return {
    getItem: (key) => memoryFallbackStorage.get(key) ?? null,
    setItem: (key, value) => {
      memoryFallbackStorage.set(key, value);
    },
    removeItem: (key) => {
      memoryFallbackStorage.delete(key);
    },
  };
}

function readState(action: AuthRateLimitAction, storage: StorageLike): StoredLimitState | null {
  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${action}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLimitState>;
    if (
      typeof parsed.attempts !== "number" ||
      typeof parsed.windowStartedAt !== "number"
    ) {
      return null;
    }
    return {
      attempts: parsed.attempts,
      windowStartedAt: parsed.windowStartedAt,
      blockedUntil: typeof parsed.blockedUntil === "number" ? parsed.blockedUntil : null,
      lockoutStreak: typeof parsed.lockoutStreak === "number" ? parsed.lockoutStreak : 0,
    };
  } catch {
    return null;
  }
}

function writeState(action: AuthRateLimitAction, state: StoredLimitState, storage: StorageLike): void {
  try {
    storage.setItem(`${STORAGE_PREFIX}${action}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getClientAuthLockoutSeconds(
  action: AuthRateLimitAction,
  nowMs = Date.now(),
  storage: StorageLike = getDefaultStorage(),
): number {
  const state = readState(action, storage);
  if (!state?.blockedUntil || state.blockedUntil <= nowMs) return 0;
  return Math.max(1, Math.ceil((state.blockedUntil - nowMs) / 1000));
}

export function consumeClientAuthAttempt(
  action: AuthRateLimitAction,
  nowMs = Date.now(),
  storage: StorageLike = getDefaultStorage(),
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const policy = AUTH_RATE_LIMIT_POLICIES[action];
  const windowMs = policy.windowSeconds * 1000;
  const current = readState(action, storage);

  if (current?.blockedUntil && current.blockedUntil > nowMs) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.blockedUntil - nowMs) / 1000)),
    };
  }

  let attempts = 1;
  let windowStartedAt = nowMs;
  let lockoutStreak = current?.lockoutStreak ?? 0;

  if (current && current.windowStartedAt + windowMs > nowMs && !current.blockedUntil) {
    attempts = current.attempts + 1;
    windowStartedAt = current.windowStartedAt;
  } else if (!current || current.windowStartedAt + windowMs <= nowMs) {
    lockoutStreak = 0;
  }

  if (attempts > policy.maxAttempts) {
    const nextStreak = Math.min(lockoutStreak + 1, 5);
    const blockSeconds = Math.min(policy.blockSeconds * 2 ** (nextStreak - 1), 900);
    const blockedUntil = nowMs + blockSeconds * 1000;
    writeState(
      action,
      { attempts, windowStartedAt, blockedUntil, lockoutStreak: nextStreak },
      storage,
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: blockSeconds,
    };
  }

  writeState(
    action,
    { attempts, windowStartedAt, blockedUntil: null, lockoutStreak },
    storage,
  );
  return {
    allowed: true,
    remaining: Math.max(0, policy.maxAttempts - attempts),
    retryAfterSeconds: 0,
  };
}

export function recordExternalRateLimit(
  action: AuthRateLimitAction,
  retryAfterSeconds = 60,
  nowMs = Date.now(),
  storage: StorageLike = getDefaultStorage(),
): number {
  const safeSeconds = Math.max(1, Math.min(Math.ceil(retryAfterSeconds), 900));
  const current = readState(action, storage);
  const nextStreak = Math.min((current?.lockoutStreak ?? 0) + 1, 5);
  writeState(
    action,
    {
      attempts: AUTH_RATE_LIMIT_POLICIES[action].maxAttempts + 1,
      windowStartedAt: current?.windowStartedAt ?? nowMs,
      blockedUntil: nowMs + safeSeconds * 1000,
      lockoutStreak: nextStreak,
    },
    storage,
  );
  return safeSeconds;
}

export function resetClientAuthRateLimit(
  action: AuthRateLimitAction,
  storage: StorageLike = getDefaultStorage(),
): void {
  try {
    storage.removeItem(`${STORAGE_PREFIX}${action}`);
  } catch {
    // Ignore storage errors
  }
}

export async function checkServerAuthRateLimit(
  action: AuthRateLimitAction,
  subject: string,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const policy = AUTH_RATE_LIMIT_POLICIES[action];
  const normalizedSubject = subject.trim().toLowerCase() || "anonymous";

  try {
    const { data, error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => Promise<{
      data: Array<{ allowed?: boolean; retry_after_seconds?: number }> | null;
      error: unknown;
    }>)("check_rate_limit", {
      p_bucket: policy.bucket,
      p_subject: normalizedSubject,
      p_max_attempts: policy.maxAttempts,
      p_window_seconds: policy.windowSeconds,
      p_block_seconds: policy.blockSeconds,
    });

    if (error || !Array.isArray(data) || !data[0]) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const row = data[0];
    if (row.allowed === false) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Number(row.retry_after_seconds ?? policy.blockSeconds)),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export function validateHumanSubmission(params: {
  honeypotValue: string;
  formOpenedAtMs: number;
  nowMs?: number;
  minInteractionMs?: number;
}): { ok: true } | { ok: false; reason: "honeypot" | "too_fast" } {
  if (params.honeypotValue.trim().length > 0) {
    return { ok: false, reason: "honeypot" };
  }
  const nowMs = params.nowMs ?? Date.now();
  const minMs = params.minInteractionMs ?? MIN_HUMAN_INTERACTION_MS;
  if (nowMs - params.formOpenedAtMs < minMs) {
    return { ok: false, reason: "too_fast" };
  }
  return { ok: true };
}
