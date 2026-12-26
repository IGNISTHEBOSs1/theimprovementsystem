import React from "react";
import { LegalPageLayout } from "@/components/shared/LegalPageLayout";

export default function TermsAndConditions() {
  return (
    <LegalPageLayout
      title="Terms & Conditions"
      subtitle="Rules governing your use of the Kinetic web and Android application."
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">1. Eligibility (18+ Minimum Age)</h2>
        <p>
          You must be at least <strong>18 years of age</strong> to create an account or use Kinetic. By registering or using the service, you represent and confirm that you are 18 or older and legally capable of entering into these terms.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">2. Informational Tool Disclaimer (Not Medical, Psychological, or Financial Advice)</h2>
        <p>
          Kinetic is strictly an informational personal organization and task-tracking tool.{" "}
          <strong>
            It does not provide medical, clinical, psychological, mental-health, therapeutic, legal, or financial advice, diagnosis, or treatment.
          </strong>{" "}
          All pacing charts, buffer margins, and pattern summaries (including the Mentor view) are deterministic calculations derived solely from the tasks you record. Never disregard professional medical, psychological, or financial counsel because of information displayed in this app.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">3. Your Content &amp; Intellectual Property</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Your Content:</strong> You retain full ownership of the goals, task titles, routines, and notes you enter into Kinetic. You grant us a limited license solely to store, process, and display that content back to you. Any optional profile photo you select is stored as a local copy strictly on your device (never uploaded to our servers); you are responsible for ensuring you have the right to use any image you pick.
          </li>
          <li>
            <strong className="text-foreground">Kinetic Software &amp; Brand:</strong> Except for open-source components licensed under MIT, ISC, MPL-2.0, and SIL OFL 1.1, all Kinetic interface designs, source code, and trademarks belong to the operator.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">4. Early Access &amp; Availability</h2>
        <p>
          Kinetic is currently provided during pre-revenue early access with no live paid billing enabled and no lockout at the end of any 14-day Pro preview while billing remains inactive. Features may evolve, and while we work to keep the service reliable, we provide the application on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis to the fullest extent permitted by law. Nothing in these terms limits mandatory statutory consumer rights that cannot lawfully be excluded under applicable law.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">5. Future Paid Plans &amp; &ldquo;Lifetime Access&rdquo; Definition</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Free Core Tier:</strong> Includes 1 Primary Focus, up to 5 Supporting Routines, and the live ±10% buffer cone over a 30-day cycle (3 flex days) with Hybrid Storage and JSON backup.
          </li>
          <li>
            <strong className="text-foreground">Subscriptions (Pro Monthly &amp; Pro Annual):</strong> When live store or Merchant-of-Record billing launches, recurring subscriptions automatically renew at the disclosed interval until canceled through Google Play, Apple App Store, or account billing settings before renewal. Paid entitlements verify server-side from store/payment receipts.
          </li>
          <li>
            <strong className="text-foreground">Lifetime Access (One-Time Purchase):</strong> Lifetime Access is a <strong>one-time purchase separate from recurring subscriptions</strong>. It grants Pro access for the <strong>supported operational lifetime of the Kinetic application and backend service</strong> for your single personal account—meaning for as long as Kinetic remains actively operated and maintained by the operator (or an authorized successor), without recurring renewal charges. It does not obligate perpetual server hosting if the Kinetic service is permanently discontinued, and it is non-transferable.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">6. Governing Law &amp; Grievance Contact</h2>
        <p>
          These Terms are governed by the laws of <strong>India</strong>, with venue in courts of competent jurisdiction in <strong>Rajasthan, India</strong>. Contact{" "}
          <a href="mailto:kineticappofficial@gmail.com" className="text-foreground underline underline-offset-2 font-medium">
            kineticappofficial@gmail.com
          </a>{" "}
          for legal notices or grievances, or{" "}
          <a href="mailto:kineticusersupport@gmail.com" className="text-foreground underline underline-offset-2 font-medium">
            kineticusersupport@gmail.com
          </a>{" "}
          for user support.
        </p>
      </section>
    </LegalPageLayout>
  );
}
