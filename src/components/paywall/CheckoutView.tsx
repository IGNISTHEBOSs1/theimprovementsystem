// src/components/paywall/CheckoutView.tsx
import React from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";
import { PlanPricing } from "@/services/monetizationService";

interface CheckoutViewProps {
  plan: PlanPricing;
  onBack: () => void;
  onSuccess: (paymentSummary: string) => void;
  onRequire3DS?: () => void;
  onPaymentFailed?: (reason: string) => void;
  onOfflineDetected?: () => void;
}

export function CheckoutView({
  plan,
  onBack,
  onSuccess,
}: CheckoutViewProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      className="w-full max-w-lg mx-auto flex-1 flex flex-col gap-5 text-foreground"
    >
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] -ml-2 px-2 text-xs font-medium tracking-tight text-muted-foreground hover:text-foreground transition-all duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#005EC4]/35 rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Back</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Early Access</span>
        </span>
      </div>

      <div className="space-y-1.5">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground leading-tight">
          Paid Subscriptions Coming Soon
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          Payment processing for the {plan.name} plan is not enabled yet. During Early Access, Kinetic does not collect card details and every core feature is available for free.
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          triggerHaptic.medium();
          onSuccess("Early Access (Free)");
        }}
        className="w-full min-h-[48px] py-2.5 px-5 rounded-xl bg-[#005EC4] text-white hover:bg-[#004CA0] font-medium tracking-tight text-sm shadow-xs transition-all duration-150 active:scale-[0.97] flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#005EC4]/35"
      >
        <span>Continue in Free Early Access</span>
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </motion.div>
  );
}
