// src/lib/onboardingPreferences.ts
/**
 * Stores and retrieves user execution-window and onboarding calibration
 * preferences so onboarding choices immediately configure the live app.
 */

export type TimeWindowId = "dawn" | "midday" | "evening";

export interface TimeWindowMeta {
  id: TimeWindowId;
  label: string;
  hours: string;
  cue: string;
}

export const TIME_WINDOW_META: Record<TimeWindowId, TimeWindowMeta> = {
  dawn: {
    id: "dawn",
    label: "Dawn",
    hours: "06:00 – 08:30",
    cue: "Peak clarity",
  },
  midday: {
    id: "midday",
    label: "Midday",
    hours: "12:00 – 13:30",
    cue: "Midday reset",
  },
  evening: {
    id: "evening",
    label: "Evening",
    hours: "18:00 – 20:30",
    cue: "Quiet hours",
  },
};

export interface KineticSystemPreferences {
  timeWindow: TimeWindowId;
  horizonDays: number;
  bufferDays: number;
  goalStartDate?: string | null;
  goalTargetDate?: string | null;
  failureReason: string | null;
  country: string;
  utcOffset: string;
  signatureName: string;
  updatedAt: string;
}

export function parseFailureReasons(
  raw: string | string[] | null | undefined
): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((item) => String(item).trim()).filter(Boolean))
    );
  }
  if (typeof raw !== "string" || !raw.trim()) return [];
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean)
    )
  );
}

export function serializeFailureReasons(reasons: string[]): string | null {
  const unique = Array.from(
    new Set(reasons.map((r) => r.trim()).filter(Boolean))
  );
  return unique.length > 0 ? unique.join(",") : null;
}

const STORAGE_KEY = "kinetic_system_preferences";

export function getTimeWindowMeta(windowId?: string | null): TimeWindowMeta {
  if (windowId === "midday" || windowId === "evening" || windowId === "dawn") {
    return TIME_WINDOW_META[windowId];
  }
  return TIME_WINDOW_META.dawn;
}

export function saveSystemPreferences(
  prefs: Partial<Omit<KineticSystemPreferences, "updatedAt">>
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadSystemPreferences();
    const merged: KineticSystemPreferences = {
      timeWindow: prefs.timeWindow ?? existing?.timeWindow ?? "dawn",
      horizonDays: prefs.horizonDays ?? existing?.horizonDays ?? 90,
      bufferDays: prefs.bufferDays ?? existing?.bufferDays ?? 9,
      goalStartDate:
        prefs.goalStartDate !== undefined
          ? prefs.goalStartDate
          : existing?.goalStartDate ?? null,
      goalTargetDate:
        prefs.goalTargetDate !== undefined
          ? prefs.goalTargetDate
          : existing?.goalTargetDate ?? null,
      failureReason:
        prefs.failureReason !== undefined
          ? prefs.failureReason
          : existing?.failureReason ?? null,
      country: prefs.country ?? existing?.country ?? "",
      utcOffset: prefs.utcOffset ?? existing?.utcOffset ?? "",
      signatureName: prefs.signatureName ?? existing?.signatureName ?? "",
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("kinetic:preferences-updated"));
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

export function loadSystemPreferences(): KineticSystemPreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      timeWindow:
        parsed.timeWindow === "midday" ||
        parsed.timeWindow === "evening" ||
        parsed.timeWindow === "dawn"
          ? parsed.timeWindow
          : "dawn",
      horizonDays: typeof parsed.horizonDays === "number" ? parsed.horizonDays : 90,
      bufferDays: typeof parsed.bufferDays === "number" ? parsed.bufferDays : 9,
      goalStartDate:
        typeof parsed.goalStartDate === "string" ? parsed.goalStartDate : null,
      goalTargetDate:
        typeof parsed.goalTargetDate === "string" ? parsed.goalTargetDate : null,
      failureReason:
        typeof parsed.failureReason === "string" ? parsed.failureReason : null,
      country: typeof parsed.country === "string" ? parsed.country : "",
      utcOffset: typeof parsed.utcOffset === "string" ? parsed.utcOffset : "",
      signatureName:
        typeof parsed.signatureName === "string" ? parsed.signatureName : "",
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export interface NewAccountCheckSubject {
  has_completed_first_launch?: boolean | null;
  primary_goal?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AccountVerificationResult {
  isNewAccount: boolean;
  reason:
    | "verified_new_account"
    | "missing_profile"
    | "already_completed_first_launch"
    | "existing_primary_goal"
    | "existing_quests_present";
}

/**
 * Verifies whether an authenticated account is brand-new (never launched or populated)
 * before automatically applying pending pre-auth onboarding focus & routines.
 */
export function verifyIsNewAccount(
  profile: NewAccountCheckSubject | null | undefined,
  existingQuests: unknown[] | null | undefined
): AccountVerificationResult {
  if (!profile) {
    return { isNewAccount: false, reason: "missing_profile" };
  }
  if (profile.has_completed_first_launch) {
    return { isNewAccount: false, reason: "already_completed_first_launch" };
  }
  if (typeof profile.primary_goal === "string" && profile.primary_goal.trim().length > 0) {
    return { isNewAccount: false, reason: "existing_primary_goal" };
  }
  if (Array.isArray(existingQuests) && existingQuests.length > 0) {
    return { isNewAccount: false, reason: "existing_quests_present" };
  }
  return { isNewAccount: true, reason: "verified_new_account" };
}

export function clearPendingOnboardingStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("kinetic_pending_onboarding");
    localStorage.removeItem("kinetic_onboarding_done");
    localStorage.removeItem("kinetic_paywall_completed");
  } catch {
    // Ignore storage errors
  }
}

/**
 * Purges all Kinetic, legacy app, and Supabase Auth keys from localStorage and sessionStorage
 * upon full account deletion.
 */
export function purgeAllAppStorage(): void {
  const prefixes = ["kinetic_", "kinetic-", "tis_", "system-", "the-system-", "sb-"];
  const exactKeys = ["pomodoro-state", "supabase.auth.token"];

  const clearStore = (store: Storage | undefined) => {
    if (!store) return;
    try {
      for (let i = store.length - 1; i >= 0; i--) {
        const key = store.key(i);
        if (!key) continue;
        if (
          exactKeys.includes(key) ||
          prefixes.some((p) => key.startsWith(p)) ||
          key.includes("supabase.auth")
        ) {
          store.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors
    }
  };

  if (typeof window !== "undefined") {
    clearStore(window.localStorage);
    clearStore(window.sessionStorage);
  }
}
