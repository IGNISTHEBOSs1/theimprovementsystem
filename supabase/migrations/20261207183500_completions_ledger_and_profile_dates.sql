-- Phase B: Append-only completions ledger, profile goal startDate/pauses,
-- backfill from game_state.quests, and strip completion/failed state from game_state blob.

-- 1. Extend public.profiles with startDate (date) and goal_pauses (jsonb)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS primary_goal_start_date date,
  ADD COLUMN IF NOT EXISTS goal_pauses jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill start date and missing target date on existing profiles with a primary_goal
UPDATE public.profiles p
SET
  primary_goal_start_date = COALESCE(
    p.primary_goal_start_date,
    (
      SELECT MIN(
        (COALESCE(NULLIF(elem ->> 'resolvedAt', ''), NULLIF(elem ->> 'createdAt', ''), p.created_at::text)::timestamptz
          AT TIME ZONE COALESCE(NULLIF(trim(p.timezone), ''), 'UTC'))::date
      )
      FROM public.game_state gs,
           jsonb_array_elements(CASE WHEN jsonb_typeof(gs.quests) = 'array' THEN gs.quests ELSE '[]'::jsonb END) elem
      WHERE gs.user_id = p.user_id
        AND COALESCE((elem ->> 'linkedToGoal')::boolean, false) = true
    ),
    (p.created_at AT TIME ZONE COALESCE(NULLIF(trim(p.timezone), ''), 'UTC'))::date
  )
WHERE p.primary_goal IS NOT NULL
  AND p.primary_goal_start_date IS NULL;

UPDATE public.profiles p
SET primary_goal_target_date = (p.primary_goal_start_date + 90)
WHERE p.primary_goal IS NOT NULL
  AND p.primary_goal_start_date IS NOT NULL
  AND p.primary_goal_target_date IS NULL;

-- 2. Create append-only public.completions table
CREATE TABLE IF NOT EXISTS public.completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quest_id text NOT NULL,
  day_key date NOT NULL,
  units smallint NOT NULL DEFAULT 1 CHECK (units > 0 AND units <= 3),
  client_event_id uuid NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz NULL,
  CONSTRAINT completions_user_quest_day_unique UNIQUE (user_id, quest_id, day_key)
);

CREATE INDEX IF NOT EXISTS completions_user_updated_idx
  ON public.completions (user_id, updated_at);

ALTER TABLE public.completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own completions" ON public.completions;
CREATE POLICY "Users can read own completions"
  ON public.completions FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own completions" ON public.completions;
CREATE POLICY "Users can insert own completions"
  ON public.completions FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own completions" ON public.completions;
CREATE POLICY "Users can update own completions"
  ON public.completions FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 3. Backfill completions from existing game_state.quests
INSERT INTO public.completions (
  user_id,
  quest_id,
  day_key,
  units,
  client_event_id,
  completed_at,
  updated_at,
  cancelled_at
)
SELECT
  gs.user_id,
  elem ->> 'id' AS quest_id,
  (
    COALESCE(
      NULLIF(elem ->> 'resolvedAt', '')::timestamptz,
      NULLIF(elem ->> 'createdAt', '')::timestamptz,
      now()
    ) AT TIME ZONE COALESCE(NULLIF(trim(p.timezone), ''), 'UTC')
  )::date AS day_key,
  1::smallint AS units,
  gen_random_uuid() AS client_event_id,
  COALESCE(
    NULLIF(elem ->> 'resolvedAt', '')::timestamptz,
    NULLIF(elem ->> 'createdAt', '')::timestamptz,
    now()
  ) AS completed_at,
  now() AS updated_at,
  NULL::timestamptz AS cancelled_at
FROM public.game_state gs
LEFT JOIN public.profiles p ON p.user_id = gs.user_id
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(gs.quests) = 'array' THEN gs.quests ELSE '[]'::jsonb END
) AS elem
WHERE COALESCE((elem ->> 'completed')::boolean, false) = true
  AND NULLIF(trim(elem ->> 'id'), '') IS NOT NULL
ON CONFLICT (user_id, quest_id, day_key) DO NOTHING;

-- 4. Strip completion / failed / resolvedAt state from game_state.quests JSON blob
UPDATE public.game_state gs
SET
  quests = COALESCE(
    (
      SELECT jsonb_agg(elem - 'completed' - 'failed' - 'resolvedAt')
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(gs.quests) = 'array' THEN gs.quests ELSE '[]'::jsonb END
      ) AS elem
    ),
    '[]'::jsonb
  ),
  updated_at = now()
WHERE jsonb_typeof(gs.quests) = 'array';

-- 5. Batched, replay-safe sync_completions RPC
CREATE OR REPLACE FUNCTION public.sync_completions(p_events jsonb)
RETURNS SETOF public.completions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_tz text := 'UTC';
  v_now timestamptz := now();
  v_item jsonb;
  v_quest_id text;
  v_client_event_id uuid;
  v_completed_at timestamptz;
  v_cancelled_at timestamptz;
  v_day_key date;
  v_units smallint;
  v_event_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_events IS NULL OR jsonb_typeof(p_events) <> 'array' THEN
    RAISE EXCEPTION 'Invalid events payload';
  END IF;

  IF jsonb_array_length(p_events) > 200 THEN
    RAISE EXCEPTION 'Batch size limit exceeded';
  END IF;

  SELECT COALESCE(NULLIF(trim(p.timezone), ''), 'UTC')
  INTO v_tz
  FROM public.profiles p
  WHERE p.user_id = v_uid;

  IF v_tz IS NULL OR v_tz = '' THEN
    v_tz := 'UTC';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_events)
  LOOP
    v_quest_id := NULLIF(trim(v_item ->> 'quest_id'), '');
    IF v_quest_id IS NULL THEN
      CONTINUE;
    END IF;

    BEGIN
      v_client_event_id := COALESCE(NULLIF(trim(v_item ->> 'client_event_id'), '')::uuid, gen_random_uuid());
    EXCEPTION WHEN OTHERS THEN
      v_client_event_id := gen_random_uuid();
    END;

    BEGIN
      v_completed_at := COALESCE(NULLIF(trim(v_item ->> 'completed_at'), '')::timestamptz, v_now);
    EXCEPTION WHEN OTHERS THEN
      v_completed_at := v_now;
    END;

    BEGIN
      v_cancelled_at := NULLIF(trim(v_item ->> 'cancelled_at'), '')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      v_cancelled_at := NULL;
    END;

    BEGIN
      v_day_key := COALESCE(
        NULLIF(trim(v_item ->> 'day_key'), '')::date,
        (v_completed_at AT TIME ZONE v_tz)::date
      );
    EXCEPTION WHEN OTHERS THEN
      v_day_key := (v_completed_at AT TIME ZONE 'UTC')::date;
    END;

    v_units := GREATEST(1, LEAST(3, COALESCE((v_item ->> 'units')::smallint, 1)));
    v_event_ids := array_append(v_event_ids, v_client_event_id);

    INSERT INTO public.completions (
      user_id,
      quest_id,
      day_key,
      units,
      client_event_id,
      completed_at,
      updated_at,
      cancelled_at
    )
    VALUES (
      v_uid,
      v_quest_id,
      v_day_key,
      v_units,
      v_client_event_id,
      v_completed_at,
      v_now,
      v_cancelled_at
    )
    ON CONFLICT (user_id, quest_id, day_key) DO UPDATE
    SET
      cancelled_at = EXCLUDED.cancelled_at,
      client_event_id = EXCLUDED.client_event_id,
      units = EXCLUDED.units,
      updated_at = v_now
    WHERE
      public.completions.client_event_id IS DISTINCT FROM EXCLUDED.client_event_id
      OR public.completions.cancelled_at IS DISTINCT FROM EXCLUDED.cancelled_at;
  END LOOP;

  RETURN QUERY
  SELECT c.*
  FROM public.completions c
  WHERE c.user_id = v_uid
    AND (
      c.updated_at >= v_now - interval '5 seconds'
      OR c.client_event_id = ANY(v_event_ids)
    )
  ORDER BY c.day_key ASC, c.completed_at ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_completions(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_completions(jsonb) TO authenticated;

-- 6. Update apply_quest_mutation: strip completed/failed/resolvedAt from game_state.quests
-- and consult public.completions for today's completed Focus slot + reset cleanup.
CREATE OR REPLACE FUNCTION public.apply_quest_mutation(
  p_op text,
  p_quest jsonb DEFAULT NULL::jsonb,
  p_quest_id text DEFAULT NULL::text,
  p_updates jsonb DEFAULT NULL::jsonb,
  p_sync_series_id text DEFAULT NULL::text,
  p_sync_recurrence_days jsonb DEFAULT NULL::jsonb,
  p_expire_ids jsonb DEFAULT NULL::jsonb,
  p_create_quests jsonb DEFAULT NULL::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_tz text := 'UTC';
  v_today text;
  v_quests jsonb;
  v_next jsonb := '[]'::jsonb;
  v_item jsonb;
  v_patched jsonb;
  v_found boolean := false;
  v_quest_id text;
  v_sanitized jsonb;
  v_role text;
  v_scheduled_for text;
  v_active_focus integer := 0;
  v_active_routines integer := 0;
  v_completed_focus_today integer := 0;
  v_item_day text;
  v_completed_today_ids text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_op NOT IN ('upsert', 'patch', 'delete', 'sweep', 'reset') THEN
    RAISE EXCEPTION 'Unsupported quest mutation operation';
  END IF;

  SELECT COALESCE(NULLIF(trim(p.timezone), ''), 'UTC')
  INTO v_tz
  FROM public.profiles p
  WHERE p.user_id = v_uid;

  IF v_tz IS NULL OR v_tz = '' THEN
    v_tz := 'UTC';
  END IF;

  BEGIN
    v_today := to_char(v_now AT TIME ZONE v_tz, 'YYYY-MM-DD');
  EXCEPTION WHEN OTHERS THEN
    v_tz := 'UTC';
    v_today := to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  END;

  INSERT INTO public.game_state (user_id, quests)
  VALUES (v_uid, '[]'::jsonb)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT COALESCE(gs.quests, '[]'::jsonb)
  INTO v_quests
  FROM public.game_state gs
  WHERE gs.user_id = v_uid
  FOR UPDATE;

  IF jsonb_typeof(v_quests) <> 'array' THEN
    v_quests := '[]'::jsonb;
  END IF;

  IF p_op = 'reset' THEN
    v_next := '[]'::jsonb;
    DELETE FROM public.completions WHERE user_id = v_uid;

  ELSIF p_op = 'delete' THEN
    IF p_quest_id IS NULL OR length(trim(p_quest_id)) = 0 THEN
      RAISE EXCEPTION 'Missing quest id';
    END IF;
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_next
    FROM jsonb_array_elements(v_quests) AS elem
    WHERE elem ->> 'id' IS DISTINCT FROM p_quest_id;

  ELSIF p_op = 'upsert' THEN
    IF p_quest IS NULL OR jsonb_typeof(p_quest) <> 'object' THEN
      RAISE EXCEPTION 'Invalid quest payload';
    END IF;
    v_quest_id := p_quest ->> 'id';
    IF v_quest_id IS NULL OR length(trim(v_quest_id)) = 0 THEN
      RAISE EXCEPTION 'Missing quest id';
    END IF;

    v_sanitized := (p_quest - 'completed' - 'failed' - 'resolvedAt') || jsonb_build_object(
      'createdAt', public.clamp_quest_timestamp(p_quest ->> 'createdAt', v_now)
    );

    v_role := COALESCE(NULLIF(v_sanitized ->> 'role', ''), CASE WHEN v_sanitized ->> 'priority' = 'Essential' AND v_sanitized ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
    v_scheduled_for := v_sanitized ->> 'scheduledFor';
    IF v_role = 'focus' AND v_scheduled_for IS NOT NULL AND v_scheduled_for > v_today THEN
      RAISE EXCEPTION 'Primary Focus tasks are locked to today and cannot be rescheduled';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_quests)
    LOOP
      IF v_item ->> 'id' = v_quest_id THEN
        v_next := v_next || jsonb_build_array(v_sanitized);
        v_found := true;
      ELSE
        v_next := v_next || jsonb_build_array(v_item);
      END IF;
    END LOOP;

    IF NOT v_found THEN
      v_next := v_next || jsonb_build_array(v_sanitized);
    END IF;

  ELSIF p_op = 'patch' THEN
    IF p_quest_id IS NULL OR length(trim(p_quest_id)) = 0 THEN
      RAISE EXCEPTION 'Missing quest id';
    END IF;
    IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' THEN
      RAISE EXCEPTION 'Invalid updates payload';
    END IF;

    v_sanitized := p_updates - 'completed' - 'failed' - 'resolvedAt';

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_quests)
    LOOP
      IF v_item ->> 'id' = p_quest_id THEN
        v_patched := (v_item - 'completed' - 'failed' - 'resolvedAt') || v_sanitized;
        IF (v_sanitized ? 'recurrenceDays') AND (v_sanitized -> 'recurrenceDays') = 'null'::jsonb THEN
          v_patched := v_patched - 'recurrenceDays';
        END IF;
        IF (v_sanitized ? 'scheduledFor') AND (v_sanitized -> 'scheduledFor') = 'null'::jsonb THEN
          v_patched := v_patched - 'scheduledFor';
        END IF;

        v_role := COALESCE(NULLIF(v_patched ->> 'role', ''), CASE WHEN v_patched ->> 'priority' = 'Essential' AND v_patched ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
        v_scheduled_for := v_patched ->> 'scheduledFor';
        IF v_role = 'focus' AND v_scheduled_for IS NOT NULL AND v_scheduled_for > v_today THEN
          RAISE EXCEPTION 'Primary Focus tasks are locked to today and cannot be rescheduled';
        END IF;

        v_next := v_next || jsonb_build_array(v_patched);
      ELSIF p_sync_series_id IS NOT NULL
        AND v_item ->> 'seriesId' = p_sync_series_id
      THEN
        IF p_sync_recurrence_days IS NULL OR p_sync_recurrence_days = 'null'::jsonb THEN
          v_next := v_next || jsonb_build_array((v_item - 'completed' - 'failed' - 'resolvedAt') - 'recurrenceDays');
        ELSE
          v_next := v_next || jsonb_build_array(
            (v_item - 'completed' - 'failed' - 'resolvedAt') || jsonb_build_object('recurrenceDays', p_sync_recurrence_days)
          );
        END IF;
      ELSE
        v_next := v_next || jsonb_build_array(v_item);
      END IF;
    END LOOP;

  ELSIF p_op = 'sweep' THEN
    -- Phase A/B Rule: sweeps ONLY create recurring quests (no expiry / failed marks).
    v_next := v_quests;
    IF p_create_quests IS NOT NULL AND jsonb_typeof(p_create_quests) = 'array' THEN
      FOR v_item IN SELECT value FROM jsonb_array_elements(p_create_quests)
      LOOP
        IF jsonb_typeof(v_item) = 'object' AND (v_item ->> 'id') IS NOT NULL THEN
          IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_next) existing
            WHERE existing ->> 'id' = v_item ->> 'id'
          ) THEN
            v_next := v_next || jsonb_build_array(
              (v_item - 'completed' - 'failed' - 'resolvedAt') || jsonb_build_object(
                'createdAt', public.clamp_quest_timestamp(v_item ->> 'createdAt', v_now)
              )
            );
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  IF p_op IN ('upsert', 'patch', 'sweep') THEN
    SELECT COALESCE(ARRAY(
      SELECT c.quest_id
      FROM public.completions c
      WHERE c.user_id = v_uid
        AND c.day_key = v_today::date
        AND c.cancelled_at IS NULL
    ), ARRAY[]::text[]) INTO v_completed_today_ids;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_next)
    LOOP
      v_role := COALESCE(
        NULLIF(v_item ->> 'role', ''),
        CASE WHEN v_item ->> 'priority' = 'Essential' AND v_item ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END
      );
      v_scheduled_for := v_item ->> 'scheduledFor';

      BEGIN
        v_item_day := COALESCE(
          v_scheduled_for,
          to_char(((v_item ->> 'createdAt')::timestamptz) AT TIME ZONE v_tz, 'YYYY-MM-DD')
        );
      EXCEPTION WHEN OTHERS THEN
        v_item_day := v_today;
      END;

      IF v_role = 'focus' THEN
        IF (v_item ->> 'id') = ANY(v_completed_today_ids) THEN
          v_completed_focus_today := v_completed_focus_today + 1;
        ELSIF v_item_day = v_today THEN
          v_active_focus := v_active_focus + 1;
        END IF;
      ELSE
        IF NOT ((v_item ->> 'id') = ANY(v_completed_today_ids))
           AND (v_item_day = v_today OR (v_scheduled_for IS NOT NULL AND v_scheduled_for > v_today)) THEN
          v_active_routines := v_active_routines + 1;
        END IF;
      END IF;
    END LOOP;

    IF (v_active_focus + v_completed_focus_today) > 1 THEN
      RAISE EXCEPTION 'Primary Focus slot limit (1) exceeded';
    END IF;
    IF v_active_routines > 5 THEN
      RAISE EXCEPTION 'Supporting Routine slot limit (5) exceeded';
    END IF;
  END IF;

  IF jsonb_array_length(v_next) > 2000 THEN
    RAISE EXCEPTION 'Commitment ledger size limit exceeded';
  END IF;
  IF length(v_next::text) > 524288 THEN
    RAISE EXCEPTION 'Commitment ledger payload limit exceeded';
  END IF;

  UPDATE public.game_state
  SET quests = v_next,
      updated_at = v_now
  WHERE user_id = v_uid;

  RETURN v_next;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_quest_mutation(text, jsonb, text, jsonb, text, jsonb, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_completions(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_quest_mutation(text, jsonb, text, jsonb, text, jsonb, jsonb, jsonb) TO authenticated;
