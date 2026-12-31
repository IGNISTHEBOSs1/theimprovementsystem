// src/services/monetizationService.ts
/**
 * Kinetic Monetization, Model 1 (14-Day Zero-Card Reverse Trial) & PPP Matrix
 *
 * Pre-launch / Early Access invariants:
 * - BILLING_LIVE is false until Play Billing / RevenueCat / MoR checkout is active.
 * - Early Access users are never locked out on Day 14 before live billing launches.
 * - Free core guarantees 1 Primary Focus + 5 Routines + live ±10% cone on a 30-day cycle (3 flex days).
 * - Pro plans are Monthly + Annual, plus a separate one-time Lifetime option. (No Starter tier.)
 */

export const BILLING_LIVE = false;
export const REVERSE_TRIAL_DAYS = 14;
export const REVERSE_TRIAL_REMINDER_DAY = 12;
export const FREE_HORIZON_DAYS = 30;
export const FREE_FLEX_DAYS = 3;
export const PRO_HORIZON_DAYS = 90;
export const PRO_FLEX_DAYS = 9;

export type SubscriptionTier =
  | "annual_covenant"
  | "monthly_operator"
  | "lifetime_sovereign"
  | "unmonitored_free";

export type SubscriptionStatus =
  | "none"
  | "trialing"
  | "active"
  | "in_grace_period"
  | "paused_cryo"
  | "cancelled"
  | "unmonitored_free";

export interface PlanPricing {
  tier: SubscriptionTier;
  id: string;
  name: string;
  cadenceLabel: string;
  displayPrice: string;
  rawPrice: number;
  perDayPrice: string;
  perWeekPrice: string;
  perMonthEquivalent?: string;
  savingsBadge?: string;
  billedNote: string;
  isOneTime?: boolean;
}

export interface PricingTierData {
  tierNumber: 1 | 2 | 3;
  currencySymbol: string;
  currencyCode: string;
  annualSavingsPercent: number;
  annual: PlanPricing;
  monthly: PlanPricing;
  lifetime: PlanPricing;
}

export interface SubscriptionState {
  status: SubscriptionStatus;
  tier: SubscriptionTier;
  planId: string;
  trialStartDate: string | null;
  trialEndDate: string | null;
  nextBillingDate: string | null;
  gracePeriodEndDate: string | null;
  cryoResumeDate: string | null;
  paymentMethodSummary: string | null;
  lastPaymentError: string | null;
  isOfflineCached: boolean;
  bannerDismissedAt?: string | null;
  cancellationReason?: string;
}

export interface ReverseTrialStatus {
  isReverseTrial: boolean;
  isExpired: boolean;
  daysElapsed: number;
  daysRemaining: number;
  inReminderWindow: boolean;
  isDismissed: boolean;
}

export interface EffectiveEntitlements {
  isEarlyAccess: boolean;
  hasProAccess: boolean;
  horizonDays: number;
  flexDays: number;
  canUseCloudSync: boolean;
  canUseAutoRebalance: boolean;
  canUsePauseMode: boolean;
  canUseForecastScrubbing: boolean;
  reverseTrial: ReverseTrialStatus;
}

const STORAGE_KEY = "kinetic_subscription_state";
const VAULT_CACHE_KEY = "kinetic_vault_auth_token";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Dynamically computes integer percentage saved on Annual vs. 12 months of Monthly.
 */
export function computeAnnualSavingsPercent(monthlyPrice: number, annualPrice: number): number {
  if (monthlyPrice <= 0 || annualPrice <= 0) return 0;
  const twelveMonths = monthlyPrice * 12;
  const pct = Math.round(((twelveMonths - annualPrice) / twelveMonths) * 100);
  return Math.max(0, Math.min(99, pct));
}

// Purchasing Power Parity (PPP) Matrix — Pro Monthly, Pro Annual & One-Time Lifetime
export function getPricingByCountry(countryCode?: string): PricingTierData {
  const code = (countryCode || "").toUpperCase();

  // India: localized INR sachet pricing (Google Play / UPI-aligned)
  if (code === "IN") {
    const monthlyRaw = 99;
    const annualRaw = 799;
    const annualSavings = computeAnnualSavingsPercent(monthlyRaw, annualRaw);
    return {
      tierNumber: 3,
      currencySymbol: "₹",
      currencyCode: "INR",
      annualSavingsPercent: annualSavings,
      annual: {
        tier: "annual_covenant",
        id: "kinetic_pro_annual_in",
        name: "Pro Annual",
        cadenceLabel: "year",
        displayPrice: "₹799",
        rawPrice: annualRaw,
        perDayPrice: "₹2.19",
        perWeekPrice: "₹15.37",
        perMonthEquivalent: "₹67/mo",
        savingsBadge: `Save ${annualSavings}%`,
        billedNote: "Renews annually at ₹799/yr. Cancel anytime.",
      },
      monthly: {
        tier: "monthly_operator",
        id: "kinetic_pro_monthly_in",
        name: "Pro Monthly",
        cadenceLabel: "month",
        displayPrice: "₹99",
        rawPrice: monthlyRaw,
        perDayPrice: "₹3.30",
        perWeekPrice: "₹22.85",
        billedNote: "Renews monthly at ₹99/mo. Cancel anytime.",
      },
      lifetime: {
        tier: "lifetime_sovereign",
        id: "kinetic_pro_lifetime_in",
        name: "Lifetime Access",
        cadenceLabel: "one-time",
        displayPrice: "₹1,999",
        rawPrice: 1999,
        perDayPrice: "₹0",
        perWeekPrice: "₹0",
        savingsBadge: "One-Time Purchase",
        billedNote: "Single payment. No subscription renewals.",
        isOneTime: true,
      },
    };
  }

  // Tier 3: Emerging economies (excluding India, handled in INR above)
  const tier3Countries = ["ID", "VN", "PH", "PK", "BD", "NG", "KE", "EG", "GH"];
  // Tier 2: Mid economies
  const tier2Countries = ["BR", "MX", "PL", "TR", "AR", "CO", "ZA", "TH", "MY", "CL", "RO"];

  if (tier3Countries.includes(code)) {
    const monthlyRaw = 2.99;
    const annualRaw = 17.99;
    const annualSavings = computeAnnualSavingsPercent(monthlyRaw, annualRaw);
    return {
      tierNumber: 3,
      currencySymbol: "$",
      currencyCode: "USD",
      annualSavingsPercent: annualSavings,
      annual: {
        tier: "annual_covenant",
        id: "kinetic_pro_annual_tier3",
        name: "Pro Annual",
        cadenceLabel: "year",
        displayPrice: "$17.99",
        rawPrice: annualRaw,
        perDayPrice: "$0.05",
        perWeekPrice: "$0.35",
        perMonthEquivalent: "$1.50/mo",
        savingsBadge: `Save ${annualSavings}%`,
        billedNote: "Renews annually at $17.99/yr. Cancel anytime.",
      },
      monthly: {
        tier: "monthly_operator",
        id: "kinetic_pro_monthly_tier3",
        name: "Pro Monthly",
        cadenceLabel: "month",
        displayPrice: "$2.99",
        rawPrice: monthlyRaw,
        perDayPrice: "$0.10",
        perWeekPrice: "$0.69",
        billedNote: "Renews monthly at $2.99/mo. Cancel anytime.",
      },
      lifetime: {
        tier: "lifetime_sovereign",
        id: "kinetic_pro_lifetime_tier3",
        name: "Lifetime Access",
        cadenceLabel: "one-time",
        displayPrice: "$39.99",
        rawPrice: 39.99,
        perDayPrice: "$0.00",
        perWeekPrice: "$0.00",
        savingsBadge: "One-Time Purchase",
        billedNote: "Single payment. No subscription renewals.",
        isOneTime: true,
      },
    };
  }

  if (tier2Countries.includes(code)) {
    const monthlyRaw = 5.99;
    const annualRaw = 32.99;
    const annualSavings = computeAnnualSavingsPercent(monthlyRaw, annualRaw);
    return {
      tierNumber: 2,
      currencySymbol: "$",
      currencyCode: "USD",
      annualSavingsPercent: annualSavings,
      annual: {
        tier: "annual_covenant",
        id: "kinetic_pro_annual_tier2",
        name: "Pro Annual",
        cadenceLabel: "year",
        displayPrice: "$32.99",
        rawPrice: annualRaw,
        perDayPrice: "$0.09",
        perWeekPrice: "$0.63",
        perMonthEquivalent: "$2.75/mo",
        savingsBadge: `Save ${annualSavings}%`,
        billedNote: "Renews annually at $32.99/yr. Cancel anytime.",
      },
      monthly: {
        tier: "monthly_operator",
        id: "kinetic_pro_monthly_tier2",
        name: "Pro Monthly",
        cadenceLabel: "month",
        displayPrice: "$5.99",
        rawPrice: monthlyRaw,
        perDayPrice: "$0.20",
        perWeekPrice: "$1.38",
        billedNote: "Renews monthly at $5.99/mo. Cancel anytime.",
      },
      lifetime: {
        tier: "lifetime_sovereign",
        id: "kinetic_pro_lifetime_tier2",
        name: "Lifetime Access",
        cadenceLabel: "one-time",
        displayPrice: "$69.99",
        rawPrice: 69.99,
        perDayPrice: "$0.00",
        perWeekPrice: "$0.00",
        savingsBadge: "One-Time Purchase",
        billedNote: "Single payment. No subscription renewals.",
        isOneTime: true,
      },
    };
  }

  // Tier 1: Standard Global Default (US, UK, CA, AU, EU, etc.)
  const monthlyRaw = 8.99;
  const annualRaw = 49.99;
  const annualSavings = computeAnnualSavingsPercent(monthlyRaw, annualRaw);
  return {
    tierNumber: 1,
    currencySymbol: "$",
    currencyCode: "USD",
    annualSavingsPercent: annualSavings,
    annual: {
      tier: "annual_covenant",
      id: "kinetic_pro_annual_tier1",
      name: "Pro Annual",
      cadenceLabel: "year",
      displayPrice: "$49.99",
      rawPrice: annualRaw,
      perDayPrice: "$0.14",
      perWeekPrice: "$0.96",
      perMonthEquivalent: "$4.17/mo",
      savingsBadge: `Save ${annualSavings}%`,
      billedNote: "Renews annually at $49.99/yr. Cancel anytime.",
    },
    monthly: {
      tier: "monthly_operator",
      id: "kinetic_pro_monthly_tier1",
      name: "Pro Monthly",
      cadenceLabel: "month",
      displayPrice: "$8.99",
      rawPrice: monthlyRaw,
      perDayPrice: "$0.30",
      perWeekPrice: "$2.07",
      billedNote: "Renews monthly at $8.99/mo. Cancel anytime.",
    },
    lifetime: {
      tier: "lifetime_sovereign",
      id: "kinetic_pro_lifetime_tier1",
      name: "Lifetime Access",
      cadenceLabel: "one-time",
      displayPrice: "$109.99",
      rawPrice: 109.99,
      perDayPrice: "$0.00",
      perWeekPrice: "$0.00",
      savingsBadge: "One-Time Purchase",
      billedNote: "Single payment. No subscription renewals.",
      isOneTime: true,
    },
  };
}

// Subscription State Accessors
export function getSubscriptionState(): SubscriptionState {
  if (typeof window === "undefined") {
    return getInitialSubscriptionState();
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        return parsed as SubscriptionState;
      }
    }
  } catch {
    // Fallback
  }
  return getInitialSubscriptionState();
}

export function saveSubscriptionState(state: SubscriptionState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("kinetic:preferences-updated"));
    }
  } catch (err) {
    console.error("Failed to save subscription state:", err);
  }
}

export function getInitialSubscriptionState(): SubscriptionState {
  return {
    status: "none",
    tier: "unmonitored_free",
    planId: "free",
    trialStartDate: null,
    trialEndDate: null,
    nextBillingDate: null,
    gracePeriodEndDate: null,
    cryoResumeDate: null,
    paymentMethodSummary: null,
    lastPaymentError: null,
    isOfflineCached: false,
    bannerDismissedAt: null,
  };
}

/**
 * Computes factual, non-manipulative Model 1 reverse-trial status.
 */
export function getReverseTrialStatus(
  state: SubscriptionState,
  now: Date = new Date()
): ReverseTrialStatus {
  const isReverseTrial =
    state.status === "trialing" &&
    Boolean(state.trialStartDate) &&
    Boolean(state.trialEndDate) &&
    !state.paymentMethodSummary;

  if (!isReverseTrial || !state.trialStartDate || !state.trialEndDate) {
    return {
      isReverseTrial: false,
      isExpired: false,
      daysElapsed: 0,
      daysRemaining: 0,
      inReminderWindow: false,
      isDismissed: Boolean(state.bannerDismissedAt),
    };
  }

  const startMs = new Date(state.trialStartDate).getTime();
  const endMs = new Date(state.trialEndDate).getTime();
  const nowMs = now.getTime();

  const daysElapsed = Math.max(0, Math.floor((nowMs - startMs) / MS_PER_DAY));
  const daysRemaining = Math.max(0, Math.ceil((endMs - nowMs) / MS_PER_DAY));
  const isExpired = nowMs >= endMs;

  return {
    isReverseTrial: true,
    isExpired,
    daysElapsed,
    daysRemaining,
    inReminderWindow: !isExpired && daysElapsed >= REVERSE_TRIAL_REMINDER_DAY,
    isDismissed: Boolean(state.bannerDismissedAt),
  };
}

/**
 * Returns authoritative entitlements.
 * While BILLING_LIVE === false (Early Access), users are NEVER locked out at Day 14.
 */
export function getEffectiveEntitlements(
  state: SubscriptionState,
  now: Date = new Date()
): EffectiveEntitlements {
  const reverseTrial = getReverseTrialStatus(state, now);

  const paidOrActivePro =
    state.status === "active" ||
    state.status === "paused_cryo" ||
    (state.status === "in_grace_period" &&
      (!state.gracePeriodEndDate || new Date(state.gracePeriodEndDate).getTime() > now.getTime())) ||
    (state.status === "trialing" && !reverseTrial.isExpired);

  // Checklist item: Do not lock Early Access users out on Day 14 before live billing ships.
  const hasProAccess = !BILLING_LIVE ? true : paidOrActivePro;

  return {
    isEarlyAccess: !BILLING_LIVE,
    hasProAccess,
    horizonDays: hasProAccess ? PRO_HORIZON_DAYS : FREE_HORIZON_DAYS,
    flexDays: hasProAccess ? PRO_FLEX_DAYS : FREE_FLEX_DAYS,
    // Basic cloud sync + JSON export always remain free (Section 15 Decision #1)
    canUseCloudSync: true,
    canUseAutoRebalance: hasProAccess,
    // Gates future goal-level pause windows (currently labeled "Planned" in UI)
    canUsePauseMode: hasProAccess,
    canUseForecastScrubbing: hasProAccess,
    reverseTrial,
  };
}

/**
 * Checks whether user has active uninterrupted trajectory access.
 */
export function hasActiveAccess(state: SubscriptionState): boolean {
  if (!BILLING_LIVE) return true;
  if (state.status === "trialing" || state.status === "active") return true;
  if (state.status === "in_grace_period") {
    if (!state.gracePeriodEndDate) return true;
    return new Date(state.gracePeriodEndDate).getTime() > Date.now();
  }
  if (state.status === "unmonitored_free") return true;
  return false;
}

/**
 * Model 1: Starts a Zero-Card 14-Day Reverse Trial immediately after onboarding.
 * Idempotent: does not overwrite an existing paid/free/started trial state.
 */
export function startReverseTrial(now: Date = new Date()): SubscriptionState {
  const current = getSubscriptionState();
  if (current.status !== "none" || current.trialStartDate) {
    return current;
  }

  const trialEnd = new Date(now.getTime() + REVERSE_TRIAL_DAYS * MS_PER_DAY);
  const nextState: SubscriptionState = {
    ...current,
    status: "trialing",
    tier: "annual_covenant",
    planId: "reverse_trial_14d",
    trialStartDate: now.toISOString(),
    trialEndDate: trialEnd.toISOString(),
    nextBillingDate: null,
    paymentMethodSummary: null,
    lastPaymentError: null,
    bannerDismissedAt: null,
  };

  saveSubscriptionState(nextState);
  return nextState;
}

export interface ServerEntitlementRow {
  plan_tier: string;
  status: string;
  trial_started_at: string;
  trial_ends_at: string;
}

const VALID_TIERS: SubscriptionTier[] = [
  "annual_covenant",
  "monthly_operator",
  "lifetime_sovereign",
  "unmonitored_free",
];

const VALID_STATUSES: SubscriptionStatus[] = [
  "none",
  "trialing",
  "active",
  "in_grace_period",
  "paused_cryo",
  "cancelled",
  "unmonitored_free",
];

/**
 * Reconciles client SubscriptionState with the authoritative server-owned
 * user_entitlements row so clearing localStorage cannot reset a 14-day trial.
 */
export function applyServerEntitlementRow(
  row: ServerEntitlementRow,
  current: SubscriptionState = getSubscriptionState(),
): SubscriptionState {
  const mappedTier: SubscriptionTier = VALID_TIERS.includes(row.plan_tier as SubscriptionTier)
    ? (row.plan_tier as SubscriptionTier)
    : "annual_covenant";
  const mappedStatus: SubscriptionStatus = VALID_STATUSES.includes(row.status as SubscriptionStatus)
    ? (row.status as SubscriptionStatus)
    : "trialing";

  const nextState: SubscriptionState = {
    ...current,
    status: mappedStatus,
    tier: mappedTier,
    planId: row.plan_tier || current.planId,
    trialStartDate: row.trial_started_at,
    trialEndDate: row.trial_ends_at,
    isOfflineCached: false,
  };

  saveSubscriptionState(nextState);
  return nextState;
}

/**
 * Fetches the user's server-owned entitlement record from Supabase and updates
 * the local cache. Falls back silently to the cached state when offline.
 */
export async function syncServerEntitlements(userId: string): Promise<SubscriptionState> {
  if (!userId || (import.meta.env.DEV && userId === "dev-mock-user")) {
    return getSubscriptionState();
  }
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await (supabase as unknown as {
      from: (table: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{ data: ServerEntitlementRow | null; error: unknown }>;
          };
        };
      };
    })
      .from("user_entitlements")
      .select("plan_tier, status, trial_started_at, trial_ends_at")
      .eq("user_id", userId)
      .maybeSingle();

    if (!error && data) {
      return applyServerEntitlementRow(data);
    }
  } catch {
    // Offline fallback: keep last cached entitlement state
  }
  return getSubscriptionState();
}

/**
 * Dismisses the factual trial notice banner quietly until renewed/changed.
 */
export function dismissTrialBanner(now: Date = new Date()): SubscriptionState {
  const current = getSubscriptionState();
  const nextState: SubscriptionState = {
    ...current,
    bannerDismissedAt: now.toISOString(),
  };
  saveSubscriptionState(nextState);
  return nextState;
}

/**
 * Initiates a 14-Day Trial when store checkout is active.
 */
export function startTrialSubscription(
  plan: PlanPricing,
  paymentSummary: string = "Google Play"
): SubscriptionState {
  const now = new Date();
  const trialEnd = new Date(now.getTime() + REVERSE_TRIAL_DAYS * MS_PER_DAY);
  const billingDate = new Date(trialEnd);

  const newState: SubscriptionState = {
    status: "trialing",
    tier: plan.tier,
    planId: plan.id,
    trialStartDate: now.toISOString(),
    trialEndDate: trialEnd.toISOString(),
    nextBillingDate: billingDate.toISOString(),
    gracePeriodEndDate: null,
    cryoResumeDate: null,
    paymentMethodSummary: paymentSummary,
    lastPaymentError: null,
    isOfflineCached: false,
    bannerDismissedAt: null,
  };

  saveSubscriptionState(newState);
  return newState;
}

/**
 * Triggers a 16-Day Billing Grace Period.
 */
export function triggerGracePeriod(errorReason: string = "Payment retry pending"): SubscriptionState {
  const current = getSubscriptionState();
  const now = new Date();
  const graceEnd = new Date(now.getTime() + 16 * MS_PER_DAY);

  const newState: SubscriptionState = {
    ...current,
    status: "in_grace_period",
    lastPaymentError: errorReason,
    gracePeriodEndDate: graceEnd.toISOString(),
  };

  saveSubscriptionState(newState);
  return newState;
}

/**
 * Pauses a plan for up to 30 days.
 */
export function applyCryoBufferFreeze(days: number = 30): SubscriptionState {
  const current = getSubscriptionState();
  const resumeDate = new Date(Date.now() + days * MS_PER_DAY);

  const newState: SubscriptionState = {
    ...current,
    status: "paused_cryo",
    cryoResumeDate: resumeDate.toISOString(),
  };

  saveSubscriptionState(newState);
  return newState;
}

/**
 * Confirms cancellation cleanly.
 */
export function cancelSubscription(reason: string): SubscriptionState {
  const current = getSubscriptionState();
  const newState: SubscriptionState = {
    ...current,
    status: "cancelled",
    cancellationReason: reason,
  };

  saveSubscriptionState(newState);
  return newState;
}

/**
 * Transitions user into Kinetic Free (1 Focus + 5 Routines + 30-day cycle + 3 flex days).
 */
export function optIntoFreeTier(): SubscriptionState {
  const current = getSubscriptionState();
  const newState: SubscriptionState = {
    status: "unmonitored_free",
    tier: "unmonitored_free",
    planId: "free_30d",
    trialStartDate: current.trialStartDate,
    trialEndDate: current.trialEndDate,
    nextBillingDate: null,
    gracePeriodEndDate: null,
    cryoResumeDate: null,
    paymentMethodSummary: null,
    lastPaymentError: null,
    isOfflineCached: false,
    bannerDismissedAt: null,
  };

  saveSubscriptionState(newState);
  return newState;
}

// Offline Cache & Sync
export function cacheOfflineAuthorization(plan: PlanPricing, method: string): void {
  if (typeof window === "undefined") return;
  try {
    const payload = {
      token: `vault_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: Date.now(),
      planId: plan.id,
      tier: plan.tier,
      method,
    };
    localStorage.setItem(VAULT_CACHE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error("Offline sync caching failed:", err);
  }
}

export function getOfflineCachedToken(): { token: string; timestamp: number; planId: string; tier: SubscriptionTier; method: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(VAULT_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore
  }
  return null;
}

export function clearOfflineCachedToken(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(VAULT_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export interface TrajectoryExportOnboardingSnapshot {
  primaryGoal?: string;
  goalCategory?: string;
  supportingRoutines?: string[];
  country?: string;
  timezone?: string;
  contextualTrigger?: string;
  timeWindow?: string;
  horizonDays?: number;
  bufferDays?: number;
}

// Telemetry Export for Cancellation
export function exportTrajectoryTelemetryJSON(
  onboardingState: TrajectoryExportOnboardingSnapshot | undefined,
  subState: SubscriptionState
): string {
  const exportData = {
    schema: "kinetic_trajectory_telemetry_v1",
    exportedAt: new Date().toISOString(),
    brand: "Kinetic (The Improvement System)",
    invariants: {
      focusConstraint: "1 Primary Focus + up to 5 Supporting Routines",
      bufferEnvelope: "±10% mathematical buffer cone",
      gamificationStatus: "zero streaks / zero RPG tropes / deterministic telemetry",
    },
    trajectory: {
      primaryObjective: onboardingState?.primaryGoal || "Primary Focus",
      goalCategory: onboardingState?.goalCategory || "custom",
      supportingRoutines: (onboardingState?.supportingRoutines || []).slice(0, 5),
      operatingRegion: onboardingState?.country || "Global",
      timezone: onboardingState?.timezone || "UTC",
      horizonDays: onboardingState?.horizonDays || FREE_HORIZON_DAYS,
      bufferCapacityDays: onboardingState?.bufferDays || FREE_FLEX_DAYS,
    },
    subscriptionAudit: {
      status: subState.status,
      tier: subState.tier,
      trialStarted: subState.trialStartDate,
      trialEnds: subState.trialEndDate,
      nextBillingDate: subState.nextBillingDate,
      cancellationReason: subState.cancellationReason || "User requested export",
    },
  };

  return JSON.stringify(exportData, null, 2);
}
