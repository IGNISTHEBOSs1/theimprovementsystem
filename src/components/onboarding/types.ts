// src/components/onboarding/types.ts

import type { GoalDomain } from "@/lib/goalDomain";
import type { CadencePreset } from "@/hooks/useDashboardData";

export interface OnboardingRoutineSelection {
  title: string;
  recurrenceDays?: number[];
}

export interface OnboardingState {
  // Stage 1: Diagnostic
  failureReason: string | null;

  // Stage 2: Geographic Anchor
  country: string;
  countryCode: string;
  timezone: string;
  utcOffset: string;
  coordinates: [number, number]; // [lat, lng]

  // Step 1: Primary Goal
  primaryGoal: string;
  goalCategory: GoalDomain | "athletic" | "custom";

  // Step 2: Today's 1 Focus
  primaryFocus?: string;
  focusRecurrenceDays?: number[];

  // Step 3: Supporting Routines (0 to 5 max)
  supportingRoutines: string[];
  supportingRoutineCadence?: CadencePreset;
  supportingRoutineDetails?: OnboardingRoutineSelection[];

  // Execution Anchor
  timeWindow: "dawn" | "midday" | "evening";
  contextualTrigger?: string;

  // Personal Signature
  signatureName?: string;

  // Calibration telemetry
  horizonDays: number; // default 30 Free / 90 Pro preview
  bufferDays: number;  // default 3 (30d) / 9 (90d)
}
