// src/components/paywall/PaywallView.tsx
import React from "react";
import { Link } from "react-router-dom";
import {
  Target,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Infinity as InfinityIcon,
} from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { OnboardingState } from "@/components/onboarding/types";
import {
  BILLING_LIVE,
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  getPricingByCountry,
  PlanPricing,
  PricingTierData,
  REVERSE_TRIAL_DAYS,
} from "@/services/monetizationService";
import { Button } from "@/components/ui/button";

interface PaywallViewProps {
  onboardingState: OnboardingState;
  onSelectPlanAndCheckout?: (plan: PlanPricing) => void;
  onContinueUnmonitored: () => void;
  onRestorePurchases?: () => void;
  onDismiss?: () => void;
}

export function PaywallView({
  onboardingState,
  onContinueUnmonitored,
}: PaywallViewProps) {
  const pricingData: PricingTierData = getPricingByCountry(onboardingState.countryCode);

  const primaryGoal =
    onboardingState.primaryGoal || "Complete your 90-day focus consistently";
  const supportingRoutines = onboardingState.supportingRoutines || [];

  const handleContinue = () => {
    triggerHaptic.medium();
    onContinueUnmonitored();
  };

  return (
    <div className="space-y-6 min-w-0 text-foreground">
      {/* 1. Honest Model 1 Early Access & 14-Day Pro Preview Hero */}
      <div className="space-y-2 text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {BILLING_LIVE
              ? `${REVERSE_TRIAL_DAYS}-Day Free Pro Preview · No Card Required`
              : `Early Access · ${REVERSE_TRIAL_DAYS}-Day Pro Preview (Billing Offline)`}
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground leading-tight text-balance">
          Full System Included Free on Early Access
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed text-pretty">
          New users receive a zero-card <strong>{REVERSE_TRIAL_DAYS}-day Pro preview</strong> (60/90-day horizons, Mentor auto-rebalance, Pause Mode). Free forever retains 1 Focus, all 5 Routines, and the live ±10% buffer cone on a {FREE_HORIZON_DAYS}-day cycle ({FREE_FLEX_DAYS} flex days).
        </p>
      </div>

      {/* 2. Personalized Target Summary Bar (preserves all 5 routines) */}
      <div className="max-w-2xl mx-auto rounded-2xl border border-border/80 bg-card px-4 py-3 shadow-xs flex items-center justify-between gap-3 milled-slab">
        <div className="flex items-center gap-2.5 min-w-0">
          <Target className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{primaryGoal}</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {supportingRoutines.length > 0
                ? `${supportingRoutines.slice(0, 5).length} daily routine${supportingRoutines.length > 1 ? "s" : ""} ready`
                : "Trajectory focus ready"}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full shrink-0">
          ±10% Buffer
        </span>
      </div>

      {/* 3. Two Primary Pro Cards (Annual + Monthly) */}
      <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Pro Annual Card */}
        <div className="relative rounded-3xl border border-emerald-500/50 bg-card p-6 shadow-lg ring-1 ring-emerald-500/20 flex flex-col justify-between milled-slab">
          <div className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-bold tracking-wide uppercase font-mono shadow-xs">
            Save {pricingData.annualSavingsPercent}% · Best Value
          </div>

          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">{pricingData.annual.name}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Covers four full 90-day goal cycles with unlimited goal pauses.
              </p>
            </div>

            <div className="flex items-baseline gap-1.5 pt-2 border-t border-border/60">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono text-foreground tabular-nums">
                {pricingData.annual.displayPrice}
              </span>
              <span className="text-xs font-mono text-muted-foreground">/ year</span>
              {pricingData.annual.perMonthEquivalent && (
                <span className="ml-auto text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  ({pricingData.annual.perMonthEquivalent})
                </span>
              )}
            </div>

            <ul className="space-y-2 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Full 60-day &amp; 90-day horizons (9 flex days)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Mentor insights, 1-tap weekday rebalance &amp; forecast scrub</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Unlimited Pause Mode (up to 90 days/yr) &amp; multi-cycle archive</span>
              </li>
            </ul>
          </div>

          <p className="text-[11px] font-mono text-muted-foreground pt-4 mt-4 border-t border-border/60">
            {BILLING_LIVE ? pricingData.annual.billedNote : `Planned post-launch rate: ${pricingData.annual.displayPrice}/yr.`}
          </p>
        </div>

        {/* Pro Monthly Card */}
        <div className="rounded-3xl border border-border/80 bg-card/85 p-6 shadow-sm flex flex-col justify-between milled-slab">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">{pricingData.monthly.name}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Flexible month-to-month Pro access with 1 goal pause per year.
              </p>
            </div>

            <div className="flex items-baseline gap-1.5 pt-2 border-t border-border/60">
              <span className="text-3xl sm:text-4xl font-extrabold font-mono text-foreground tabular-nums">
                {pricingData.monthly.displayPrice}
              </span>
              <span className="text-xs font-mono text-muted-foreground">/ month</span>
              <span className="ml-auto text-xs font-mono text-muted-foreground">
                ({pricingData.monthly.perDayPrice}/day)
              </span>
            </div>

            <ul className="space-y-2 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Full 60-day &amp; 90-day horizons (9 flex days)</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Mentor auto-rebalance, priority analytics &amp; forecast scrub</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">1 goal pause/year (up to 14 days) &amp; cloud sync</span>
              </li>
            </ul>
          </div>

          <p className="text-[11px] font-mono text-muted-foreground pt-4 mt-4 border-t border-border/60">
            {BILLING_LIVE ? pricingData.monthly.billedNote : `Planned post-launch rate: ${pricingData.monthly.displayPrice}/mo.`}
          </p>
        </div>
      </div>

      {/* 4. Lifetime One-Time Purchase Card (Positioned cleanly below Monthly + Annual) */}
      <div className="max-w-3xl mx-auto rounded-2xl border border-border/80 bg-card/75 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 milled-slab">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2 flex-wrap">
            <InfinityIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <h3 className="text-base font-bold text-foreground">{pricingData.lifetime.name}</h3>
            <span className="text-[11px] font-mono font-semibold text-foreground bg-muted px-2 py-0.5 rounded-full border border-border">
              One-Time Purchase · No Renewal
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Prefer not to subscribe? A single one-time payment unlocks all Pro features for the supported operational lifetime of Kinetic without recurring fees. See{" "}
            <Link to="/terms" className="underline hover:text-foreground">Terms</Link> for scope.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-2xl sm:text-3xl font-extrabold font-mono text-foreground tabular-nums block">
            {pricingData.lifetime.displayPrice}
          </span>
          <span className="text-[11px] font-mono text-muted-foreground">Once · No subscription</span>
        </div>
      </div>

      {/* 5. Single Primary Early Access Continue Action */}
      <div className="max-w-xl mx-auto space-y-3 text-center">
        <Button
          type="button"
          onClick={handleContinue}
          className="w-full min-h-12 py-2.5 px-5 rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink font-medium tracking-tight text-sm shadow-xs transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35 cursor-pointer flex items-center justify-center gap-2"
        >
          <span>Continue in Free Early Access ({REVERSE_TRIAL_DAYS}-Day Pro Preview)</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {BILLING_LIVE
            ? "Paid plans renew automatically unless canceled at least 24 hours before renewal. Restore paid plans via your store account."
            : "Live checkout is inactive during Early Access—no card is collected and you will not be locked out at Day 14."}{" "}
          Review{" "}
          <Link to="/terms" className="underline hover:text-foreground">Terms</Link>,{" "}
          <Link to="/privacy" className="underline hover:text-foreground">Privacy</Link>, and{" "}
          <Link to="/refund-policy" className="underline hover:text-foreground">Refund Policy</Link>.
        </p>
      </div>
    </div>
  );
}
