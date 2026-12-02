// src/pages/Subscription.tsx
import React from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Check,
  ShieldCheck,
  Infinity as InfinityIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { triggerHaptic } from "@/lib/haptics";
import {
  BILLING_LIVE,
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  getEffectiveEntitlements,
  getPricingByCountry,
  getSubscriptionState,
  PRO_FLEX_DAYS,
  PRO_HORIZON_DAYS,
  PricingTierData,
  REVERSE_TRIAL_DAYS,
} from "@/services/monetizationService";
import { useAuth } from "@/hooks/useAuth";

export default function Subscription() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromOnboarding = searchParams.get("from") === "onboarding";
  const { profile } = useAuth();
  const pricingCountry =
    profile?.timezone === "Asia/Kolkata" || profile?.timezone === "Asia/Calcutta"
      ? "IN"
      : profile?.timezone
        ? undefined
        : "US";
  const pricingData: PricingTierData = getPricingByCountry(pricingCountry);
  const subState = getSubscriptionState();
  const entitlements = getEffectiveEntitlements(subState);
  const reverseTrial = entitlements.reverseTrial;

  return (
    <div className="w-full min-h-screen bg-background text-foreground pb-24 md:pb-16">
      {/* Top Navigation Bar */}
      <div className="sticky top-0 z-30 border-b border-border/80 bg-background/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              triggerHaptic.light();
              if (fromOnboarding) {
                navigate("/", { replace: true });
              } else {
                navigate(-1);
              }
            }}
            className="inline-flex items-center gap-1.5 -ml-2 min-h-[44px] px-2 text-muted-foreground hover:text-foreground active:scale-[0.97] transition-all duration-150 cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
            aria-label={fromOnboarding ? "Continue to Dashboard" : "Back"}
          >
            <ArrowLeft className="h-5 w-5 stroke-[2]" />
            <span className="text-xs font-mono font-medium">{fromOnboarding ? "Dashboard" : "Back"}</span>
          </button>

          <span className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
            {BILLING_LIVE ? "Pro & Free Plans" : "Early Access · Billing Offline"}
          </span>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-12">
        {/* 1. Headline & Honest Disclosure */}
        <header className="space-y-3 text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted border border-border text-xs font-semibold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {BILLING_LIVE
                ? `${REVERSE_TRIAL_DAYS}-Day Zero-Card Pro Preview`
                : "Early Access — Paid Billing Not Active Yet"}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-foreground leading-[1.15]">
            Plans &amp; Membership
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed text-pretty">
            Kinetic&apos;s core system—<strong>1 Focus, all 5 Routines, and the live ±10% buffer cone</strong>—works free on a {FREE_HORIZON_DAYS}-day cycle ({FREE_FLEX_DAYS} flex days). Pro adds {PRO_HORIZON_DAYS}-day horizons, Mentor auto-rebalance, forecast scrubbing, and Pause Mode.
          </p>
        </header>

        {/* 2. Active Status Banner (Factual, Non-Lockout) */}
        <div className="rounded-2xl border border-emerald-500/35 bg-card p-5 sm:p-6 shadow-xs milled-slab">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Current Status
                </span>
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 text-xs font-mono font-bold"
                >
                  {reverseTrial.isReverseTrial && !reverseTrial.isExpired
                    ? `${REVERSE_TRIAL_DAYS}-Day Pro Preview · ${reverseTrial.daysRemaining}d left`
                    : "Early Access (Unblocked)"}
                </Badge>
              </div>
              <p className="text-sm font-medium text-foreground">
                {reverseTrial.isReverseTrial && !reverseTrial.isExpired
                  ? `You have ${reverseTrial.daysRemaining} ${reverseTrial.daysRemaining === 1 ? "day" : "days"} left in your zero-card ${REVERSE_TRIAL_DAYS}-day Pro preview. No card is stored or billed.`
                  : "Live store checkout is inactive during Early Access, so your 90-day trajectory and Pro tools stay unblocked at $0."}
              </p>
            </div>

            <Button
              type="button"
              onClick={() => {
                triggerHaptic.light();
                navigate("/", { replace: true });
              }}
              className="min-h-11 px-5 py-2.5 text-xs font-medium tracking-tight rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink shrink-0 cursor-pointer transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
            >
              <span>Return to Dashboard</span>
              <ArrowRight className="h-4 w-4 ml-1" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* 3. Pro Lineup: 2 Primary Subscription Cards (Annual + Monthly) + Lifetime Below */}
        <section className="space-y-6" aria-labelledby="pro-plans-heading">
          <div className="text-center space-y-1.5">
            <h2 id="pro-plans-heading" className="text-2xl font-bold tracking-tight text-foreground">
              Kinetic Pro Options {!BILLING_LIVE && "(Launch Pricing Preview)"}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto">
              Two straightforward Pro subscriptions—plus an optional one-time Lifetime unlock below for users who prefer no recurring payments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch">
            {/* Pro Annual Card */}
            <div className="relative rounded-3xl border border-emerald-500/50 bg-card p-6 sm:p-8 flex flex-col justify-between shadow-lg ring-1 ring-emerald-500/20 milled-slab">
              <div className="absolute -top-3.5 left-8 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-bold tracking-wide uppercase font-mono shadow-xs">
                Save {pricingData.annualSavingsPercent}% · Best Value
              </div>

              <div className="space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-bold text-foreground">
                      {pricingData.annual.name}
                    </h3>
                    <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                      {pricingData.annual.savingsBadge}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                    Built for four full 90-day goal cycles with unlimited Pause Mode freeze protection.
                  </p>
                </div>

                <div className="flex items-baseline gap-2 pt-2 border-t border-border/60">
                  <span className="text-4xl sm:text-5xl font-extrabold font-mono text-foreground tabular-nums">
                    {pricingData.annual.displayPrice}
                  </span>
                  <span className="text-sm font-mono text-muted-foreground">/ year</span>
                  {pricingData.annual.perMonthEquivalent && (
                    <span className="ml-auto text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ({pricingData.annual.perMonthEquivalent})
                    </span>
                  )}
                </div>

                <ul className="space-y-3 text-xs sm:text-sm text-muted-foreground">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Full {PRO_HORIZON_DAYS}-Day Horizon:</strong> Expand beyond {FREE_HORIZON_DAYS} days with {PRO_FLEX_DAYS} flex buffer days.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Mentor Diagnostics &amp; Auto-Rebalance:</strong> Spot weak weekdays and adjust in 1 tap.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Unlimited Pause Mode (up to 90d/yr):</strong> Pause travel/illness without burning buffer days.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Forecast Scrubbing &amp; Multi-Cycle Archives:</strong> Keep every completed 90-day run.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-6 space-y-2">
                <Button
                  type="button"
                  disabled={!BILLING_LIVE}
                  className="w-full min-h-11 rounded-xl bg-cobalt hover:bg-cobalt-hover text-cobalt-ink text-xs sm:text-sm font-medium"
                >
                  {BILLING_LIVE ? `Subscribe Annually (${pricingData.annual.displayPrice}/yr)` : "Free During Early Access (Billing Soon)"}
                </Button>
                <p className="text-[11px] text-center text-muted-foreground font-mono">
                  {BILLING_LIVE ? pricingData.annual.billedNote : `Planned rate: ${pricingData.annual.displayPrice}/yr after ${REVERSE_TRIAL_DAYS}-day preview.`}
                </p>
              </div>
            </div>

            {/* Pro Monthly Card */}
            <div className="rounded-3xl border border-border/80 bg-card/85 p-6 sm:p-8 flex flex-col justify-between milled-slab">
              <div className="space-y-5">
                <div>
                  <h3 className="text-xl font-bold text-foreground">
                    {pricingData.monthly.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                    Flexible month-to-month Pro access. Cancel or switch anytime in 2 taps.
                  </p>
                </div>

                <div className="flex items-baseline gap-2 pt-2 border-t border-border/60">
                  <span className="text-4xl sm:text-5xl font-extrabold font-mono text-foreground tabular-nums">
                    {pricingData.monthly.displayPrice}
                  </span>
                  <span className="text-sm font-mono text-muted-foreground">/ month</span>
                  <span className="ml-auto text-xs font-mono text-muted-foreground tabular-nums">
                    ({pricingData.monthly.perDayPrice}/day)
                  </span>
                </div>

                <ul className="space-y-3 text-xs sm:text-sm text-muted-foreground">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Full 60-Day &amp; 90-Day Horizons:</strong> {PRO_FLEX_DAYS} flex buffer days.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Mentor Auto-Rebalance &amp; Priority Analytics:</strong> Full insight suite.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>Cloud Sync &amp; Interactive Forecast Scrubbing:</strong> Model pacing live.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-foreground">
                      <strong>1 Pause Window / Year (up to 14 days):</strong> Step away without losing history.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-6 space-y-2">
                <Button
                  type="button"
                  disabled={!BILLING_LIVE}
                  variant="outline"
                  className="w-full min-h-11 rounded-xl text-xs sm:text-sm font-medium"
                >
                  {BILLING_LIVE ? `Subscribe Monthly (${pricingData.monthly.displayPrice}/mo)` : "Free During Early Access (Billing Soon)"}
                </Button>
                <p className="text-[11px] text-center text-muted-foreground font-mono">
                  {BILLING_LIVE ? pricingData.monthly.billedNote : `Planned rate: ${pricingData.monthly.displayPrice}/mo. Cancel anytime.`}
                </p>
              </div>
            </div>
          </div>

          {/* Dedicated One-Time Lifetime Card (Positioned right below Monthly + Annual, slightly secondary emphasis) */}
          <div className="rounded-3xl border border-border/80 bg-card/75 p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6 milled-slab">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <InfinityIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-foreground">
                  {pricingData.lifetime.name}
                </h3>
                <span className="text-[11px] font-mono font-semibold text-foreground bg-muted px-2.5 py-0.5 rounded-full border border-border">
                  One-Time Purchase · Separate From Subscriptions
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Unlock every Pro capability with a single payment—no monthly or annual renewals. Covers ongoing Pro access for the supported operational lifetime of Kinetic (see{" "}
                <Link to="/terms" className="underline hover:text-foreground">Terms Section 5</Link> for Lifetime scope).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
              <div className="md:text-right">
                <span className="text-3xl sm:text-4xl font-extrabold font-mono text-foreground tabular-nums block">
                  {pricingData.lifetime.displayPrice}
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {pricingData.lifetime.billedNote}
                </span>
              </div>
              <Button
                type="button"
                disabled={!BILLING_LIVE}
                variant="outline"
                className="min-h-10 px-5 rounded-xl text-xs font-medium"
              >
                {BILLING_LIVE ? `Buy Lifetime (${pricingData.lifetime.displayPrice})` : "Available at Launch"}
              </Button>
            </div>
          </div>
        </section>

        {/* 4. Honest Free vs. Pro Comparison Matrix */}
        <section className="space-y-4" aria-labelledby="compare-heading">
          <div className="text-center space-y-1">
            <h2 id="compare-heading" className="text-2xl font-bold tracking-tight text-foreground">
              Free Forever Core vs. Kinetic Pro
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Clear upfront limits—never chopping your routines or blurring your progress curve.
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs milled-slab">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border/80 bg-muted/50">
                    <th className="py-4 px-5 font-semibold text-foreground">Capability</th>
                    <th className="py-4 px-5 font-semibold text-muted-foreground">Kinetic Free ($0)</th>
                    <th className="py-4 px-5 font-semibold text-emerald-700 dark:text-emerald-400">Kinetic Pro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  <tr>
                    <td className="py-3.5 px-5 font-medium text-foreground">1 Focus + Up to 5 Routines</td>
                    <td className="py-3.5 px-5 text-foreground font-semibold">Included (Full 1+5)</td>
                    <td className="py-3.5 px-5 text-foreground font-semibold">Included (Full 1+5)</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium text-foreground">Live ±10% Buffer Cone</td>
                    <td className="py-3.5 px-5 text-foreground">Unblurred ({FREE_HORIZON_DAYS}-day cycle · {FREE_FLEX_DAYS} flex days)</td>
                    <td className="py-3.5 px-5 font-semibold text-emerald-700 dark:text-emerald-400">Full 60 &amp; {PRO_HORIZON_DAYS}-Day Horizons ({PRO_FLEX_DAYS} flex days)</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium text-foreground">Data Portability &amp; Sync</td>
                    <td className="py-3.5 px-5 text-muted-foreground">Hybrid Storage + full JSON export</td>
                    <td className="py-3.5 px-5 text-foreground font-semibold">Cloud sync + multi-cycle archives</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium text-foreground">Mentor Insights &amp; 1-Tap Rebalance</td>
                    <td className="py-3.5 px-5 text-muted-foreground">Basic weekly completion summary</td>
                    <td className="py-3.5 px-5 font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>All 6 Insights, 7 Guidance Rules &amp; Rebalance</span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-5 font-medium text-foreground">Forecast Scrubbing &amp; Pause Mode</td>
                    <td className="py-3.5 px-5 text-muted-foreground">Not included</td>
                    <td className="py-3.5 px-5 font-semibold text-foreground">Included (Annual: Unlimited up to 90d/yr)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. Billing, Renewal & Policy Disclosures */}
        <div className="rounded-2xl border border-border bg-card p-6 flex items-start gap-3 milled-slab">
          <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            <p className="font-semibold text-foreground">Transparent Disclosures &amp; Server-Verified Receipts</p>
            <p>
              No card is asked during Early Access or the zero-card {REVERSE_TRIAL_DAYS}-day Pro preview. When store billing goes live, subscriptions display exact renewal pricing and cancel instructions upfront, and paid plans restore server-side from verified store receipts—never browser-only flags. See{" "}
              <Link to="/terms" className="underline hover:text-foreground">Terms</Link>,{" "}
              <Link to="/privacy" className="underline hover:text-foreground">Privacy</Link>, and{" "}
              <Link to="/refund-policy" className="underline hover:text-foreground">Refund Policy</Link>.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
