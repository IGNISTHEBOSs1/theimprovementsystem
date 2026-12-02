// src/hooks/useGoogleOneTap.ts
import { useCallback, useRef } from "react";
import { isCapacitorNative } from "@/services/otaUpdateService";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void | Promise<void>;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            context?: "signin" | "signup" | "use";
          }) => void;
          prompt: (momentListener?: (notification: {
            isNotDisplayed: () => boolean;
            isSkippedMoment: () => boolean;
            isDismissedMoment: () => boolean;
            getNotDisplayedReason: () => string;
            getSkippedReason: () => string;
            getDismissedReason: () => string;
          }) => void) => void;
          cancel: () => void;
        };
      };
    };
  }
}

/**
 * useGoogleOneTap
 * ─────────────────────────────────────────────────────────────────────────────
 * Provides an explicit user-triggered Google One-Tap helper on Web browsers.
 * Does NOT inject https://accounts.google.com/gsi/client on cold page load,
 * preventing unrequested third-party network/IP calls before user intent.
 */
export function useGoogleOneTap(enabled: boolean = true) {
  const initializedRef = useRef(false);

  const triggerOneTap = useCallback(() => {
    if (isCapacitorNative() || !enabled) return;

    const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID;
    if (!webClientId) {
      return;
    }

    const initOneTap = () => {
      if (!window.google?.accounts?.id || initializedRef.current) return;

      try {
        window.google.accounts.id.initialize({
          client_id: webClientId,
          auto_select: false,
          cancel_on_tap_outside: true,
          context: "signin",
          callback: async (response: GoogleCredentialResponse) => {
            if (!response.credential) return;

            const { error } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token: response.credential,
            });

            if (error) {
              toast({
                title: "Google sign-in failed",
                description: error.message,
                variant: "destructive",
              });
            } else {
              toast({ title: "Welcome back!" });
            }
          },
        });

        window.google.accounts.id.prompt();
        initializedRef.current = true;
      } catch (err) {
        console.warn("[OneTap] Could not initialize Google One-Tap:", err);
      }
    };

    if (window.google?.accounts?.id) {
      initOneTap();
      return;
    }

    const existingScript = document.getElementById("google-gsi-script");
    if (!existingScript) {
      const script = document.createElement("script");
      script.id = "google-gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = () => {
        initOneTap();
      };
      document.head.appendChild(script);
    } else {
      existingScript.addEventListener("load", initOneTap, { once: true });
    }
  }, [enabled]);

  return { triggerOneTap };
}
