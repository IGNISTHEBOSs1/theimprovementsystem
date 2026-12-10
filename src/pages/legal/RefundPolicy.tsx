import React from "react";
import { LegalPageLayout } from "@/components/shared/LegalPageLayout";

export default function RefundPolicy() {
  return (
    <LegalPageLayout
      title="Refund, Cancellation & Subscription Policy"
      subtitle="Policy framework for future paid Kinetic plans (currently inactive during early access)."
    >
      <div className="rounded-[20px] border border-primary/30 bg-primary/10 p-4 text-[12px] sm:text-[15px] text-foreground">
        <strong>Status: Inactive (Pre-Revenue Early Access).</strong> Kinetic is currently free to use with no live billing, no payment collection, and no active subscriptions. The terms below apply only after live paid plans launch.
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">1. Future Trial &amp; Billing Structure</h2>
        <p>
          When paid memberships launch, any offered free trial will clearly state the billing start date, recurring amount, and renewal frequency prior to checkout confirmation, with a cancellation option inside Settings before charges begin.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">2. Cancellation</h2>
        <p>
          Once live billing is enabled, subscriptions purchased through Google Play or the Apple App Store must follow the respective store&apos;s subscription management and refund process, while web subscriptions will cancel directly inside Settings with effect at the end of the current paid period.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">3. Refund Requests</h2>
        <p>
          When paid plans become active, statutory consumer refund rights in your jurisdiction remain fully preserved. For billing questions, contact{" "}
          <a href="mailto:kineticusersupport@gmail.com" className="text-foreground underline underline-offset-2 font-medium">
            kineticusersupport@gmail.com
          </a>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
