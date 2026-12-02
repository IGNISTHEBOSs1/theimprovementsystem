// src/components/onboarding/types.ts

import type { GoalDomain } from "@/lib/goalDomain";

export interface OnboardingState {
  // Stage 1: Diagnostic
  failureReason: string | null;

  // Stage 2: Geographic Anchor
  country: string;
  countryCode: string;
  timezone: string;
  utcOffset: string;
  coordinates: [number, number]; // [lat, lng]

  // Stage 3: North Star
  primaryGoal: string;
  goalCategory: GoalDomain | "athletic" | "custom";

  // Stage 4: Scaffolding (Up to 5 routines)
  supportingRoutines: string[];

  // Stage 5: Execution Anchor
  timeWindow: "dawn" | "midday" | "evening";
  contextualTrigger?: string;

  // Stage 7: Personal Signature
  signatureName?: string;

  // Calibration telemetry
  horizonDays: number; // default 90
  bufferDays: number;  // default 9 (10%)
}
