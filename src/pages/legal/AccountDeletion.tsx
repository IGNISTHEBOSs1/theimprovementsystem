import React from "react";
import { Link } from "react-router-dom";
import { LegalPageLayout } from "@/components/shared/LegalPageLayout";

export default function AccountDeletion() {
  return (
    <LegalPageLayout
      title="Account Deletion Instructions"
      subtitle="How to permanently delete your Kinetic account and associated cloud and local data."
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">1. Instant Self-Service Deletion (Recommended)</h2>
        <ol className="list-decimal pl-5 space-y-1.5 text-muted-foreground">
          <li>Open Kinetic and sign in to your account.</li>
          <li>Go to the <strong>Profile</strong> tab and open <strong>Settings</strong>.</li>
          <li>Scroll to <strong>Account Management</strong> and tap <strong>Delete Account</strong>.</li>
          <li>Confirm permanent deletion when prompted.</li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">2. What Data Is Deleted</h2>
        <p>Confirming deletion immediately invokes our verified server deletion endpoint and purges:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
          <li>Your row in <code>public.profiles</code> (display name, primary goal, dates, timezone).</li>
          <li>Your row in <code>public.game_state</code> and all rows in <code>public.completions</code> (all active, completed, and past tasks and routines).</li>
          <li>Your row in <code>public.user_entitlements</code> (plan/preview status).</li>
          <li>Your authentication identity record in Supabase <code>auth.users</code>.</li>
          <li>All Kinetic and session keys stored on that device in browser/app storage.</li>
        </ul>
        <p className="text-[13px] text-muted-foreground">
          Note: If you want a copy before deleting, use{" "}
          <Link to="/profile/settings" className="text-foreground underline underline-offset-2 font-medium">
            Settings &rarr; Export Data
          </Link>{" "}
          first.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-foreground">3. Email Deletion Request (If You Cannot Sign In)</h2>
        <p>
          If you no longer have access to the app or your sign-in method, email{" "}
          <a
            href="mailto:kineticusersupport@gmail.com?subject=Kinetic%20Account%20Deletion%20Request"
            className="text-foreground underline underline-offset-2 font-medium"
          >
            kineticusersupport@gmail.com
          </a>{" "}
          from the email address registered to your account with the subject line <code>Kinetic Account Deletion Request</code>. Verified requests are processed promptly.
        </p>
      </section>
    </LegalPageLayout>
  );
}
