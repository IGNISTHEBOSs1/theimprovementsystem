import type { Quest } from "@/types/quest";

export interface DataExportProfileInput {
  id?: string | null;
  username?: string | null;
  timezone?: string | null;
  primary_goal?: string | null;
  primary_goal_start_date?: string | null;
  primary_goal_target_date?: string | null;
  created_at?: string | null;
}

export interface DataExportInput {
  profile: DataExportProfileInput | null | undefined;
  quests: Quest[];
  themeMode: string;
  deviceDetectedTimezone: string;
  exportedAt?: string;
}

/**
 * Builds the full user data export JSON payload (profile, preferences, and full
 * commitment/task history). Used by Settings export and tested for completeness.
 */
export function buildDataExportPayload({
  profile,
  quests,
  themeMode,
  deviceDetectedTimezone,
  exportedAt = new Date().toISOString(),
}: DataExportInput) {
  const safeQuests = Array.isArray(quests) ? quests.filter(Boolean) : [];
  return {
    application: "Kinetic",
    version: "2.0.0",
    exportedAt,
    profile: {
      id: profile?.id ?? null,
      username: profile?.username ?? null,
      timezone: profile?.timezone ?? null,
      primary_goal: profile?.primary_goal ?? null,
      primary_goal_start_date: profile?.primary_goal_start_date ?? null,
      primary_goal_target_date: profile?.primary_goal_target_date ?? null,
      created_at: profile?.created_at ?? null,
    },
    commitments: {
      totalCount: safeQuests.length,
      items: safeQuests,
    },
    systemPreferences: {
      themeMode,
      deviceDetectedTimezone,
      privacyStatus: "zero-ad-or-analytics-trackers",
    },
  };
}
