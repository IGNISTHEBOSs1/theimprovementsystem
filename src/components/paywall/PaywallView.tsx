// src/components/paywall/PaywallView.tsx
import React from "react";
import { Link } from "react-router-dom";
import { Check, ArrowRight } from "lucide-react";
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

  const primaryGoal = onboardingState.primaryGoal || "Finish your goal";
  const routineCount = Math.min(5, (onboardingState.supportingRoutines || []).length);

  const handleContinue = () => {
    triggerHaptic.medium();
    onContinueUnmonitored();
  };

  return (
    <div className="space-y-6 min-w-0 text-foreground">
      {/* 1. Plain Hero (zero eyebrow pill, zero sparkles, zero orbs) */}
      <div className="space-y-3 max-w-2xl">
        <h1 className="text-page-title font-bold text-foreground text-balance">
          {BILLING_LIVE ? "Choose a plan" : "Start free during early access"}
        </h1>
        <p className="text-primary-body text-muted-foreground text-pretty">
          Try Pro free for {REVERSE_TRIAL_DAYS} days with no card. Free keeps 1 focus, 5 routines, cloud sync, JSON export, and {FREE_FLEX_DAYS} flex days on a {FREE_HORIZON_DAYS}-day goal.
        </p>
      </div>

      {/* 2. Quiet Goal Summary (no badge pill, no icon chrome) */}
      <div className="max-w-2xl flex items-baseline justify-between gap-4 py-1">
        <p className="text-list-title font-medium text-foreground truncate min-w-0">
          {primaryGoal}
        </p>
        <span className="text-tertiary font-mono text-muted-foreground tabular-nums shrink-0 whitespace-nowrap">
          {routineCount > 0
            ? `${routineCount} routine${routineCount > 1 ? "s" : ""}`
            : `${onboardingState.bufferDays} flex days`}
        </span>
      </div>

      {/* 3. Pro Plans (clean flat hairlines, no floating badges, no neon borders, no inner dividers) */}
      <div className="max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* Pro Annual */}
        <div className="rounded-[20px] border border-border bg-card p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-centered-title font-semibold text-foreground">
                {pricingData.annual.name}
              </h2>
              <span className="text-tertiary font-mono font-medium text-kinetic-ink tabular-nums shrink-0">
                Save {pricingData.annualSavingsPercent}%
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-[32px] leading-none font-semibold font-mono text-foreground tabular-nums tracking-tight">
                {pricingData.annual.displayPrice}
              </span>
              <span className="text-tertiary font-mono text-muted-foreground">/ year</span>
              {pricingData.annual.perMonthEquivalent && (
                <span className="ml-auto text-tertiary font-mono text-muted-foreground tabular-nums">
                  {pricingData.annual.perMonthEquivalent}
                </span>
              )}
            </div>

            <ul className="space-y-2.5 text-list-desc text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">60-day and 90-day goals (9 flex days)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Guide shifts, insights, and forecast scrub</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Planned: pause up to 90 days/yr</span>
              </li>
            </ul>
          </div>

          <p className="text-tertiary font-mono text-muted-foreground tabular-nums">
            {BILLING_LIVE
              ? pricingData.annual.billedNote
              : `Planned rate: ${pricingData.annual.displayPrice}/yr`}
          </p>
        </div>

        {/* Pro Monthly */}
        <div className="rounded-[20px] border border-border bg-card p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <h2 className="text-centered-title font-semibold text-foreground">
              {pricingData.monthly.name}
            </h2>

            <div className="flex items-baseline gap-2">
              <span className="text-[32px] leading-none font-semibold font-mono text-foreground tabular-nums tracking-tight">
                {pricingData.monthly.displayPrice}
              </span>
              <span className="text-tertiary font-mono text-muted-foreground">/ month</span>
              <span className="ml-auto text-tertiary font-mono text-muted-foreground tabular-nums">
                {pricingData.monthly.perDayPrice}/day
              </span>
            </div>

            <ul className="space-y-2.5 text-list-desc text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">60-day and 90-day goals (9 flex days)</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Guide shifts, insights, and forecast scrub</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-foreground">Planned: pause up to 14 days/yr</span>
              </li>
            </ul>
          </div>

          <p className="text-tertiary font-mono text-muted-foreground tabular-nums">
            {BILLING_LIVE
              ? pricingData.monthly.billedNote
              : `Planned rate: ${pricingData.monthly.displayPrice}/mo`}
          </p>
        </div>
      </div>

      {/* 4. Lifetime Option (single flat row, no redundant badge pill or icon noise) */}
      <div className="max-w-3xl rounded-[20px] border border-border bg-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg min-w-0">
          <h3 className="text-list-title font-semibold text-foreground">
            {pricingData.lifetime.name}
          </h3>
          <p className="text-list-desc text-muted-foreground">
            Pay once for Pro access over Kinetic&apos;s supported lifetime. See{" "}
            <Link to="/terms" className="underline hover:text-foreground">Terms</Link>.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-[22px] leading-tight font-semibold font-mono text-foreground tabular-nums block">
            {pricingData.lifetime.displayPrice}
          </span>
          <span className="text-tertiary font-mono text-muted-foreground">One-time</span>
        </div>
      </div>

      {/* 5. Single Primary Action (only filled emerald element on the page) */}
      <div className="max-w-3xl space-y-3 pt-1">
        <Button
          type="button"
          onClick={handleContinue}
          className="w-full min-h-[48px] py-2.5 px-5 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-cta transition-colors duration-150 active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 whitespace-normal text-center"
        >
          <span>Continue Free ({REVERSE_TRIAL_DAYS}-day preview)</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Button>

        <p className="text-tertiary text-muted-foreground leading-relaxed text-center">
          {BILLING_LIVE
            ? "Paid plans renew unless canceled 24 hours before renewal."
            : "Billing is offline during early access. No card is collected and you keep access past Day 14."}{" "}
          <Link to="/terms" className="underline hover:text-foreground">Terms</Link> ·{" "}
          <Link to="/privacy" className="underline hover:text-foreground">Privacy</Link> ·{" "}
          <Link to="/refund-policy" className="underline hover:text-foreground">Refunds</Link>
        </p>
      </div>
    </div>
  );
}
