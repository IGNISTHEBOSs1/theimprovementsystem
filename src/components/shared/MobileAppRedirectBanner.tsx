// src/components/shared/MobileAppRedirectBanner.tsx
import React, { useState, useEffect } from "react";
import { Smartphone, X, ArrowUpRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { isMobileDevice, redirectToNativeApp } from "@/lib/mobileAppRedirect";
import { triggerHaptic } from "@/lib/haptics";

export function MobileAppRedirectBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const path = window.location.pathname;
      const search = window.location.search;
      if (
        path.startsWith("/onboarding") ||
        path.startsWith("/auth") ||
        (import.meta.env.DEV &&
          (search.includes("dev_preview") ||
            search.includes("screenshot=true") ||
            localStorage.getItem("tis_dev_mock") === "true"))
      ) {
        return;
      }
    }
    if (isMobileDevice()) {
      const dismissed = sessionStorage.getItem("kinetic_mobile_banner_dismissed");
      if (!dismissed) {
        setVisible(true);
      }
    }
  }, []);

  const handleOpenApp = () => {
    triggerHaptic.medium();
    redirectToNativeApp();
  };

  const handleDismiss = () => {
    triggerHaptic.light();
    setVisible(false);
    sessionStorage.setItem("kinetic_mobile_banner_dismissed", "true");
  };

  if (!visible) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: -60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -60, opacity: 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
        className="fixed top-0 left-0 right-0 z-50 p-2 sm:p-3 pointer-events-auto"
      >
        <div className="max-w-md mx-auto rounded-[20px] border border-primary/40 bg-card p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-[12px] bg-primary/15 border border-primary/30 flex items-center justify-center text-kinetic-ink shrink-0">
              <Smartphone className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-foreground truncate">
                Kinetic for Mobile
              </p>
              <p className="text-[13px] text-muted-foreground truncate">
                Open in the native app for the best experience
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenApp}
              className="min-h-[44px] px-3 rounded-[12px] bg-primary hover:bg-primary-hover text-primary-foreground text-[13px] font-semibold transition-colors active:scale-[0.98] flex items-center gap-1 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>Open</span>
              <ArrowUpRight className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] min-w-[44px] rounded-[12px] text-muted-foreground hover:text-foreground flex items-center justify-center active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Dismiss app banner"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
