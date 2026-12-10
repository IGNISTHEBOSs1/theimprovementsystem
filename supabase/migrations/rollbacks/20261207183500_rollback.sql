-- Rollback path for 20261207183500_completions_ledger_and_profile_dates.sql
-- Re-hydrates completed & resolvedAt flags into game_state.quests from non-cancelled rows,
-- then removes sync_completions, completions table, and profile goal startDate/pause columns.

UPDATE public.game_state gs
SET
  quests = COALESCE(
    (
      SELECT jsonb_agg(
        CASE
          WHEN comp.completed_at IS NOT NULL THEN
            elem || jsonb_build_object(
              'completed', true,
              'failed', false,
              'resolvedAt', to_char(comp.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
            )
          ELSE
            elem || jsonb_build_object('completed', false, 'failed', false)
        END
      )
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(gs.quests) = 'array' THEN gs.quests ELSE '[]'::jsonb END
      ) AS elem
      LEFT JOIN LATERAL (
        SELECT c.completed_at
        FROM public.completions c
        WHERE c.user_id = gs.user_id
          AND c.quest_id = elem ->> 'id'
          AND c.cancelled_at IS NULL
        ORDER BY c.completed_at DESC
        LIMIT 1
      ) comp ON true
    ),
    '[]'::jsonb
  ),
  updated_at = now()
WHERE jsonb_typeof(gs.quests) = 'array';

DROP FUNCTION IF EXISTS public.sync_completions(jsonb);
DROP TABLE IF EXISTS public.completions;

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS goal_pauses,
  DROP COLUMN IF EXISTS primary_goal_start_date;
