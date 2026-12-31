import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { SystemLogo } from "@/components/branding/Logo";

interface LegalPageLayoutProps {
  title: string;
  subtitle: string;
  lastUpdated?: string;
  children: React.ReactNode;
}

const LEGAL_LINKS = [
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/terms", label: "Terms & Conditions" },
  { to: "/cookies", label: "Cookie & Storage Policy" },
  { to: "/refund-policy", label: "Refund Policy" },
  { to: "/account-deletion", label: "Account Deletion" },
];

export function LegalPageLayout({
  title,
  subtitle,
  lastUpdated = "November 27, 2026",
  children,
}: LegalPageLayoutProps) {
  const navigate = useNavigate();

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip bg-background text-foreground flex flex-col pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-[calc(env(safe-area-inset-bottom,0px)+32px)] px-5 sm:px-6 lg:px-8">
      <div className="w-full max-w-3xl mx-auto flex-1 flex flex-col space-y-6">
        <header className="flex items-center justify-between gap-3 border-b border-border/60 pb-4">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/");
              }
            }}
            className="inline-flex items-center gap-1.5 -ml-2 min-h-[44px] px-2.5 text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors rounded-xl whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-2 min-h-[44px] text-[13px] font-semibold text-foreground hover:opacity-80 rounded-lg px-2 py-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SystemLogo size={20} />
            <span>Kinetic</span>
          </Link>
        </header>

        <article className="space-y-6 text-sm leading-relaxed text-foreground/90">
          <div className="space-y-2 border-b border-border/60 pb-5">
            <h1 className="text-page-title font-bold text-foreground break-words">
              {title}
            </h1>
            <p className="text-primary-desc text-muted-foreground">{subtitle}</p>
            <p className="text-tertiary font-mono text-muted-foreground pt-1">
              Last updated: {lastUpdated} · Jurisdiction: Rajasthan, India
            </p>
          </div>

          {children}
        </article>

        <footer className="mt-auto pt-8 border-t border-border/60 space-y-4 text-[13px] text-muted-foreground">
          <nav aria-label="Legal policies" className="flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="font-medium text-foreground/80 hover:text-foreground underline underline-offset-4 rounded px-0.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="space-y-1">
            <p>
              Operated independently from Rajasthan, India (zero affiliation with any third-party entity).{" "}
              <span className="italic">
                [Commercial correspondence address added prior to paid launch]
              </span>
            </p>
            <p>
              Support &amp; Privacy Requests:{" "}
              <a
                href="mailto:kineticusersupport@gmail.com"
                className="text-foreground underline underline-offset-2"
              >
                kineticusersupport@gmail.com
              </a>{" "}
              · Legal &amp; Grievance Officer:{" "}
              <a
                href="mailto:kineticappofficial@gmail.com"
                className="text-foreground underline underline-offset-2"
              >
                kineticappofficial@gmail.com
              </a>
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
