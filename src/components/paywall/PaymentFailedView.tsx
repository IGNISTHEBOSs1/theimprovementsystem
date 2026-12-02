// src/components/paywall/PaymentFailedView.tsx
import React from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { SubscriptionState } from "@/services/monetizationService";

interface PaymentFailedViewProps {
  subscriptionState: SubscriptionState;
  onPaymentResolved: (summary: string) => void;
  onContinueUninterrupted: () => void;
}

export function PaymentFailedView({
  onContinueUninterrupted,
}: PaymentFailedViewProps) {
  return (
    <div className="w-full max-w-lg mx-auto space-y-4 text-foreground">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-mono font-medium">
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        <span>Early Access · Free</span>
      </div>

      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
        No Payment Is Required During Early Access
      </h1>
      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
        Paid billing is not active yet. Your trajectory, focus, and routines continue uninterrupted without a payment method.
      </p>

      <button
        type="button"
        onClick={onContinueUninterrupted}
        className="w-full min-h-11 py-2.5 px-4 rounded-xl bg-cobalt text-cobalt-ink hover:bg-cobalt-hover font-semibold text-xs sm:text-sm tracking-wide transition-colors active:scale-[0.98] shadow-xs flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cobalt/35"
      >
        <span>Continue to Dashboard</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
