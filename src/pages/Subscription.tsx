import { useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Download,
  Infinity as InfinityIcon,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { triggerHaptic } from "@/lib/haptics";
import {
  BILLING_LIVE,
  cancelSubscription,
  exportTrajectoryTelemetryJSON,
  FREE_FLEX_DAYS,
  FREE_HORIZON_DAYS,
  getPricingByCountry,
  getSubscriptionState,
  PRO_FLEX_DAYS,
  PRO_HORIZON_DAYS,
  type PricingTierData,
  REVERSE_TRIAL_DAYS,
  type SubscriptionState,
} from "@/services/monetizationService";
import { useAuth } from "@/hooks/useAuth";
import { loadSystemPreferences } from "@/lib/onboardingPreferences";
import { resolveTimezoneLocation } from "@/lib/timezoneLookup";

const CANCEL_REASONS = [
  "Too expensive right now",
  "Taking a break",
  "Missing a feature I need",
  "Just testing",
] as const;

function getPlanLabel(subState: SubscriptionState, pricing: PricingTierData): {
  name: string;
  price: string;
  cadence: string;
} {
  switch (subState.tier) {
    case "annual_covenant":
      return {
        name: pricing.annual.name,
        price: pricing.annual.displayPrice,
        cadence: "per year",
      };
    case "monthly_operator":
      return {
        name: pricing.monthly.name,
        price: pricing.monthly.displayPrice,
        cadence: "per month",
      };
    case "lifetime_sovereign":
      return {
        name: pricing.lifetime.name,
        price: pricing.lifetime.displayPrice,
        cadence: "one-time",
      };
    default:
      return {
        name: "Kinetic Free",
        price: "$0",
        cadence: "",
      };
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function Subscription() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromOnboarding = searchParams.get("from") === "onboarding";
  const { profile } = useAuth();
  const pricingCountry = resolveTimezoneLocation(profile?.timezone || undefined).countryCode || undefined;
  const pricingData: PricingTierData = getPricingByCountry(pricingCountry);

  const [subState, setSubState] = useState<SubscriptionState>(() => getSubscriptionState());
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0]);
  const [showOtherPlans, setShowOtherPlans] = useState(false);

  const hasActivePlan =
    subState.tier !== "unmonitored_free" &&
    (subState.status === "active" ||
      subState.status === "trialing" ||
      subState.status === "in_grace_period" ||
      subState.status === "paused_cryo");

  const activePlan = getPlanLabel(subState, pricingData);
  const isLifetime = subState.tier === "lifetime_sovereign";

  const handleConfirmCancel = () => {
    triggerHaptic("medium");
    const next = cancelSubscription(cancelReason);
    setSubState(next);
    setCancelOpen(false);
  };

  const handleExport = () => {
    const prefs = loadSystemPreferences();
    const json = exportTrajectoryTelemetryJSON(
      {
        primaryGoal: profile?.primary_goal ?? undefined,
        timezone: profile?.timezone ?? undefined,
        horizonDays: prefs?.horizonDays,
        bufferDays: prefs?.bufferDays,
      },
      subState,
    );
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kinetic-plan-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const statusBadgeText =
    subState.status === "trialing"
      ? "Free trial"
      : subState.status === "paused_cryo"
        ? "Paused"
        : subState.status === "in_grace_period"
          ? "Payment issue"
          : "Active";

  return (
    <div className="w-full min-h-screen overflow-x-clip bg-background text-foreground pb-24 md:pb-16">
      {/* Clean Top Bar */}
      <div className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="max-w-3xl mx-auto px-5 sm:px-6 lg:px-8 h-16 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              if (fromOnboarding) {
                navigate("/", { replace: true });
              } else {
                navigate(-1);
              }
            }}
            className="min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={fromOnboarding ? "Continue to Home" : "Back"}
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
          <h1 className="text-centered-title font-semibold text-foreground">
            {hasActivePlan ? "Your plan" : "Plans"}
          </h1>
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
        {/* ── ACTIVE PLAN VIEW (details, renewal/trial dates, export, cancel) ── */}
        {hasActivePlan && (
          <section className="space-y-6" aria-label="Active plan details">
            <div className="rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-page-title font-bold text-foreground">
                    {activePlan.name}
                  </h2>
                  <p className="text-primary-desc font-mono text-muted-foreground tabular-nums">
                    {activePlan.price} {activePlan.cadence}
                  </p>
                </div>
                <Badge
                  variant={subState.status === "in_grace_period" ? "destructive" : "success"}
                  className="rounded-full text-[12px] font-medium px-3 py-1 shrink-0"
                >
                  {statusBadgeText}
                </Badge>
              </div>

              <div className="divide-y divide-border border-y border-border text-[14px]">
                {subState.status === "trialing" && (
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Trial ends</span>
                    <span className="font-mono text-foreground tabular-nums">
                      {formatDate(subState.trialEndDate)}
                    </span>
                  </div>
                )}

                {subState.status === "paused_cryo" && subState.cryoResumeDate && (
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Resumes on</span>
                    <span className="font-mono text-foreground tabular-nums">
                      {formatDate(subState.cryoResumeDate)}
                    </span>
                  </div>
                )}

                {!isLifetime && subState.nextBillingDate && (
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {subState.status === "trialing" ? "First bill" : "Next bill"}
                    </span>
                    <span className="font-mono text-foreground tabular-nums">
                      {formatDate(subState.nextBillingDate)}
                    </span>
                  </div>
                )}

                {subState.paymentMethodSummary && (
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Payment</span>
                    <span className="text-foreground">{subState.paymentMethodSummary}</span>
                  </div>
                )}

                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">Goal length</span>
                  <span className="font-mono text-foreground tabular-nums">
                    Up to {PRO_HORIZON_DAYS} days ({PRO_FLEX_DAYS} extra days)
                  </span>
                </div>
              </div>

              {subState.status === "in_grace_period" && subState.lastPaymentError && (
                <p className="text-[13px] text-destructive" role="alert">
                  {subState.lastPaymentError}. Update your payment method before{" "}
                  {formatDate(subState.gracePeriodEndDate)} to keep Pro active.
                </p>
              )}

              <div className="space-y-2.5 text-[14px] text-muted-foreground">
                <p className="flex items-center gap-2.5 text-foreground">
                  <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                  <span>1 focus + up to 5 daily routines</span>
                </p>
                <p className="flex items-center gap-2.5 text-foreground">
                  <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                  <span>{PRO_HORIZON_DAYS}-day goals with {PRO_FLEX_DAYS} extra days</span>
                </p>
                <p className="flex items-center gap-2.5 text-foreground">
                  <Check className="size-4 text-kinetic-ink shrink-0" aria-hidden="true" />
                  <span>Full Guide insights &amp; one-tap schedule shifts</span>
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExport}
                  className="min-h-[48px] rounded-[12px] px-5 text-[14px] font-medium gap-2"
                >
                  <Download className="size-4" aria-hidden="true" />
                  <span>Export data</span>
                </Button>

                {!isLifetime && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCancelOpen(true)}
                    className="min-h-[48px] rounded-[12px] px-5 text-[14px] font-medium gap-1.5 text-destructive border-destructive/40 hover:bg-destructive/10 sm:ml-auto"
                  >
                    <X className="size-4 shrink-0" aria-hidden="true" />
                    <span>Cancel plan</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowOtherPlans((v) => !v)}
                aria-expanded={showOtherPlans}
                className="min-h-[44px] rounded-[12px] px-5 text-[14px] font-medium gap-1.5 text-foreground"
              >
                <span>{showOtherPlans ? "Hide other plans" : "Compare other plans"}</span>
                <ChevronDown
                  className={`size-4 text-muted-foreground transition-transform duration-150 ${showOtherPlans ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </div>
          </section>
        )}

        {/* ── AVAILABLE PLANS & OFFERS (shown by default when no active plan) ── */}
        {(!hasActivePlan || showOtherPlans) && (
          <>
            {!hasActivePlan && (
              <header className="space-y-2">
                <p className="text-[15px] text-muted-foreground leading-relaxed">
                  {BILLING_LIVE
                    ? `Try Pro free for ${REVERSE_TRIAL_DAYS} days with no card required, or stay on Free (${FREE_HORIZON_DAYS}-day goals).`
                    : "Paid checkout is offline during early access. Everything below is free to use for now."}
                </p>
                {subState.status === "cancelled" && (
                  <p className="text-[13px] font-medium text-foreground">
                    Your previous plan was cancelled. You can restart anytime once billing is live.
                  </p>
                )}
              </header>
            )}

            <section className="space-y-5" aria-label="Available plans and offers">
              {/* Pro Annual (Best Value Offer) */}
              <div className="rounded-[20px] border border-primary/50 bg-card p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-bold text-foreground">
                      {pricingData.annual.name}
                    </h2>
                    <p className="text-[13px] text-muted-foreground mt-0.5">
                      Best value for a full year of goals
                    </p>
                  </div>
                  <Badge variant="success" className="rounded-full text-[12px] font-mono font-semibold px-3 py-1 shrink-0">
                    Save {pricingData.annualSavingsPercent}%
                  </Badge>
                </div>

                <div className="flex items-baseline gap-2 pt-3 border-t border-border">
                  <span className="text-3xl sm:text-4xl font-semibold font-mono text-foreground tabular-nums">
                    {pricingData.annual.displayPrice}
                  </span>
                  <span className="text-[14px] font-mono text-muted-foreground">/ year</span>
                  {pricingData.annual.perMonthEquivalent && (
                    <span className="ml-auto text-[13px] font-mono font-medium text-kinetic-ink tabular-nums">
                      {pricingData.annual.perMonthEquivalent}
                    </span>
                  )}
                </div>

                <ul className="space-y-2.5 text-[14px] text-foreground">
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{PRO_HORIZON_DAYS}-day goals with {PRO_FLEX_DAYS} extra days</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Smart Guide suggestions &amp; one-tap schedule shifts</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Planned: goal-level pause windows (up to 90 days/yr)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Past goal history &amp; interactive progress chart</span>
                  </li>
                </ul>

                <div className="space-y-2">
                  <Button
                    type="button"
                    disabled={!BILLING_LIVE}
                    className="w-full min-h-[48px] rounded-[12px] text-[14px] font-semibold gap-2"
                  >
                    <span>
                      {BILLING_LIVE
                        ? `Start ${pricingData.annual.name} (${pricingData.annual.displayPrice}/yr)`
                        : "Free during early access"}
                    </span>
                    {BILLING_LIVE && <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
                  </Button>
                  <p className="text-[12px] text-center text-muted-foreground">
                    {pricingData.annual.billedNote}
                  </p>
                </div>
              </div>

              {/* Pro Monthly */}
              <div className="rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="text-[20px] font-bold text-foreground">
                    {pricingData.monthly.name}
                  </h2>
                  <p className="text-[13px] text-muted-foreground mt-0.5">
                    Flexible month-to-month access. Cancel anytime.
                  </p>
                </div>

                <div className="flex items-baseline gap-2 pt-3 border-t border-border">
                  <span className="text-3xl sm:text-4xl font-semibold font-mono text-foreground tabular-nums">
                    {pricingData.monthly.displayPrice}
                  </span>
                  <span className="text-[14px] font-mono text-muted-foreground">/ month</span>
                  <span className="ml-auto text-[13px] font-mono text-muted-foreground tabular-nums">
                    {pricingData.monthly.perDayPrice}/day
                  </span>
                </div>

                <ul className="space-y-2.5 text-[14px] text-foreground">
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>60- and {PRO_HORIZON_DAYS}-day goals ({PRO_FLEX_DAYS} extra days)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Full Guide suggestions &amp; one-tap shifts</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Planned: 1 goal-level pause window/yr (up to 14 days)</span>
                  </li>
                </ul>

                <div className="space-y-2">
                  <Button
                    type="button"
                    disabled={!BILLING_LIVE}
                    variant="outline"
                    className="w-full min-h-[48px] rounded-[12px] text-[14px] font-semibold gap-2"
                  >
                    <span>
                      {BILLING_LIVE
                        ? `Start ${pricingData.monthly.name} (${pricingData.monthly.displayPrice}/mo)`
                        : "Free during early access"}
                    </span>
                    {BILLING_LIVE && <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
                  </Button>
                  <p className="text-[12px] text-center text-muted-foreground">
                    {pricingData.monthly.billedNote}
                  </p>
                </div>
              </div>

              {/* One-Time Lifetime Offer */}
              <div className="rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <InfinityIcon className="size-5 text-kinetic-ink shrink-0" aria-hidden="true" />
                    <div>
                      <h2 className="text-[18px] font-bold text-foreground">
                        {pricingData.lifetime.name}
                      </h2>
                      <p className="text-[12px] text-muted-foreground">
                        One-time payment, no renewals
                      </p>
                    </div>
                  </div>
                  <span className="text-2xl font-semibold font-mono text-foreground tabular-nums shrink-0">
                    {pricingData.lifetime.displayPrice}
                  </span>
                </div>

                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  Unlocks every Pro feature with one payment for the supported life of Kinetic.{" "}
                  <Link to="/terms" className="underline hover:text-foreground">
                    Terms
                  </Link>
                </p>

                <Button
                  type="button"
                  disabled={!BILLING_LIVE}
                  variant="outline"
                  className="w-full min-h-[48px] rounded-[12px] text-[14px] font-medium gap-2"
                >
                  <span>
                    {BILLING_LIVE
                      ? `Buy Lifetime (${pricingData.lifetime.displayPrice})`
                      : "Available at launch"}
                  </span>
                  {BILLING_LIVE && <ArrowRight className="size-4 shrink-0" aria-hidden="true" />}
                </Button>
              </div>
            </section>

            {/* Simple Free vs Pro overview */}
            <section className="space-y-3" aria-label="Free vs Pro">
              <h2 className="text-[16px] font-semibold text-foreground px-1">
                Free vs. Pro
              </h2>
              <div className="rounded-[20px] border border-border bg-card divide-y divide-border text-[14px]">
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">1 focus + 5 routines</span>
                  <span className="text-muted-foreground font-mono text-[12px]">Free &amp; Pro</span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">Goal length</span>
                  <span className="text-muted-foreground font-mono text-[12px]">
                    {FREE_HORIZON_DAYS}d / {PRO_HORIZON_DAYS}d
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">Extra days built in</span>
                  <span className="text-muted-foreground font-mono text-[12px]">
                    {FREE_FLEX_DAYS}d / {PRO_FLEX_DAYS}d
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">Cloud sync</span>
                  <span className="text-muted-foreground font-mono text-[12px]">Free &amp; Pro</span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">JSON data export</span>
                  <span className="text-muted-foreground font-mono text-[12px]">Free &amp; Pro</span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <span className="text-foreground">Guide shifts &amp; forecast scrub</span>
                  <span className="text-kinetic-ink font-mono text-[12px] font-semibold">Pro</span>
                </div>
              </div>
            </section>

            <p className="flex items-start gap-2.5 text-[12px] text-muted-foreground leading-relaxed px-1">
              <ShieldCheck className="size-4 text-kinetic-ink shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                No card is collected while billing is offline. See{" "}
                <Link to="/terms" className="underline hover:text-foreground">Terms</Link>,{" "}
                <Link to="/privacy" className="underline hover:text-foreground">Privacy</Link>, and{" "}
                <Link to="/refund-policy" className="underline hover:text-foreground">Refund Policy</Link>.
              </span>
            </p>
          </>
        )}
      </main>

      {/* Cancel Confirmation Dialog */}
      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[20px] border border-border bg-card p-5 sm:p-6 space-y-4">
          <AlertDialogHeader className="text-left space-y-1.5">
            <AlertDialogTitle className="text-[17px] font-semibold text-foreground">
              Cancel your plan?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[13px] text-muted-foreground leading-relaxed">
              Your tasks and history stay saved. You&apos;ll move back to Kinetic Free ({FREE_HORIZON_DAYS}-day goals).
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-2" role="radiogroup" aria-label="Cancellation reason">
            {CANCEL_REASONS.map((reason) => {
              const selected = cancelReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setCancelReason(reason)}
                  className={`w-full min-h-[44px] px-3.5 py-2 rounded-[12px] text-left text-[13px] border transition-colors cursor-pointer whitespace-nowrap truncate ${
                    selected
                      ? "border-foreground/50 bg-muted text-foreground font-semibold"
                      : "border-border bg-muted/30 text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>

          <AlertDialogFooter className="grid grid-cols-2 gap-2.5">
            <AlertDialogCancel className="min-h-[44px] rounded-[12px] whitespace-nowrap">
              Keep plan
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmCancel}
              className="min-h-[44px] rounded-[12px] bg-destructive text-destructive-foreground hover:bg-destructive/90 whitespace-nowrap"
            >
              Cancel plan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
