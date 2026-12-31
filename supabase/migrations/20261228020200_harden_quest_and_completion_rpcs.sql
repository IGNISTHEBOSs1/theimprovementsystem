-- Part 3: Harden apply_quest_mutation() and sync_completions() & Revoke anon Execution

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
  v_priority text;
  v_title text;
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
    IF p_quest_id IS NULL OR length(trim(p_quest_id)) = 0 OR length(trim(p_quest_id)) > 128 THEN
      RAISE EXCEPTION 'Invalid quest id';
    END IF;
    SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
    INTO v_next
    FROM jsonb_array_elements(v_quests) AS elem
    WHERE elem ->> 'id' IS DISTINCT FROM p_quest_id;

  ELSIF p_op = 'upsert' THEN
    IF p_quest IS NULL OR jsonb_typeof(p_quest) <> 'object' THEN
      RAISE EXCEPTION 'Invalid quest payload';
    END IF;
    IF length(p_quest::text) > 8192 THEN
      RAISE EXCEPTION 'Quest payload too large';
    END IF;
    v_quest_id := trim(COALESCE(p_quest ->> 'id', ''));
    IF length(v_quest_id) = 0 OR length(v_quest_id) > 128 THEN
      RAISE EXCEPTION 'Invalid quest id';
    END IF;

    v_sanitized := (p_quest - 'completed' - 'failed' - 'resolvedAt') || jsonb_build_object(
      'id', v_quest_id,
      'createdAt', public.clamp_quest_timestamp(p_quest ->> 'createdAt', v_now)
    );
    IF (v_sanitized ? 'scheduledFor') AND (v_sanitized -> 'scheduledFor') = 'null'::jsonb THEN
      v_sanitized := v_sanitized - 'scheduledFor';
    END IF;

    v_title := trim(COALESCE(v_sanitized ->> 'title', ''));
    IF length(v_title) = 0 OR length(v_title) > 300 THEN
      RAISE EXCEPTION 'Invalid quest title';
    END IF;

    v_role := COALESCE(NULLIF(v_sanitized ->> 'role', ''), CASE WHEN v_sanitized ->> 'priority' = 'Essential' AND v_sanitized ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
    IF v_role NOT IN ('focus', 'routine') THEN
      RAISE EXCEPTION 'Invalid quest role';
    END IF;

    v_priority := v_sanitized ->> 'priority';
    IF v_priority IS NOT NULL AND v_priority NOT IN ('Essential', 'Important', 'Optional') THEN
      RAISE EXCEPTION 'Invalid quest priority';
    END IF;

    v_scheduled_for := v_sanitized ->> 'scheduledFor';
    IF v_scheduled_for IS NOT NULL AND v_scheduled_for !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Invalid scheduledFor date';
    END IF;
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
    IF p_quest_id IS NULL OR length(trim(p_quest_id)) = 0 OR length(trim(p_quest_id)) > 128 THEN
      RAISE EXCEPTION 'Invalid quest id';
    END IF;
    IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' THEN
      RAISE EXCEPTION 'Invalid updates payload';
    END IF;
    IF length(p_updates::text) > 8192 THEN
      RAISE EXCEPTION 'Patch payload too large';
    END IF;

    v_sanitized := p_updates - 'id' - 'createdAt' - 'completed' - 'failed' - 'resolvedAt';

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

        v_title := trim(COALESCE(v_patched ->> 'title', ''));
        IF length(v_title) = 0 OR length(v_title) > 300 THEN
          RAISE EXCEPTION 'Invalid quest title';
        END IF;

        v_role := COALESCE(NULLIF(v_patched ->> 'role', ''), CASE WHEN v_patched ->> 'priority' = 'Essential' AND v_patched ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
        IF v_role NOT IN ('focus', 'routine') THEN
          RAISE EXCEPTION 'Invalid quest role';
        END IF;

        v_priority := v_patched ->> 'priority';
        IF v_priority IS NOT NULL AND v_priority NOT IN ('Essential', 'Important', 'Optional') THEN
          RAISE EXCEPTION 'Invalid quest priority';
        END IF;

        v_scheduled_for := v_patched ->> 'scheduledFor';
        IF v_scheduled_for IS NOT NULL AND v_scheduled_for !~ '^\d{4}-\d{2}-\d{2}$' THEN
          RAISE EXCEPTION 'Invalid scheduledFor date';
        END IF;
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
    v_next := v_quests;
    IF p_create_quests IS NOT NULL THEN
      IF jsonb_typeof(p_create_quests) <> 'array' THEN
        RAISE EXCEPTION 'Invalid sweep quests payload';
      END IF;
      IF jsonb_array_length(p_create_quests) > 50 THEN
        RAISE EXCEPTION 'Sweep creation batch limit exceeded';
      END IF;
      FOR v_item IN SELECT value FROM jsonb_array_elements(p_create_quests)
      LOOP
        IF jsonb_typeof(v_item) <> 'object' OR length(v_item::text) > 8192 THEN
          RAISE EXCEPTION 'Invalid or oversized sweep quest item';
        END IF;
        v_quest_id := trim(COALESCE(v_item ->> 'id', ''));
        v_title := trim(COALESCE(v_item ->> 'title', ''));
        IF length(v_quest_id) = 0 OR length(v_quest_id) > 128 OR length(v_title) = 0 OR length(v_title) > 300 THEN
          RAISE EXCEPTION 'Invalid sweep quest identifier or title';
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(v_next) existing
          WHERE existing ->> 'id' = v_quest_id
        ) THEN
          v_sanitized := (v_item - 'completed' - 'failed' - 'resolvedAt') || jsonb_build_object(
            'id', v_quest_id,
            'createdAt', public.clamp_quest_timestamp(v_item ->> 'createdAt', v_now)
          );
          IF (v_sanitized ? 'scheduledFor') AND (v_sanitized -> 'scheduledFor') = 'null'::jsonb THEN
            v_sanitized := v_sanitized - 'scheduledFor';
          END IF;
          v_role := COALESCE(NULLIF(v_sanitized ->> 'role', ''), CASE WHEN v_sanitized ->> 'priority' = 'Essential' AND v_sanitized ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
          IF v_role NOT IN ('focus', 'routine') THEN
            RAISE EXCEPTION 'Invalid sweep quest role';
          END IF;
          v_priority := v_sanitized ->> 'priority';
          IF v_priority IS NOT NULL AND v_priority NOT IN ('Essential', 'Important', 'Optional') THEN
            RAISE EXCEPTION 'Invalid sweep quest priority';
          END IF;
          v_scheduled_for := v_sanitized ->> 'scheduledFor';
          IF v_scheduled_for IS NOT NULL AND v_scheduled_for !~ '^\d{4}-\d{2}-\d{2}$' THEN
            RAISE EXCEPTION 'Invalid sweep scheduledFor date';
          END IF;
          v_next := v_next || jsonb_build_array(v_sanitized);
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

REVOKE ALL ON FUNCTION public.apply_quest_mutation(text, jsonb, text, jsonb, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_quest_mutation(text, jsonb, text, jsonb, text, jsonb, jsonb, jsonb) TO authenticated, service_role;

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
  v_today date;
  v_known_quest_ids text[] := ARRAY[]::text[];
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

  IF length(p_events::text) > 131072 THEN
    RAISE EXCEPTION 'Events payload limit exceeded';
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

  BEGIN
    v_today := (v_now AT TIME ZONE v_tz)::date;
  EXCEPTION WHEN OTHERS THEN
    v_tz := 'UTC';
    v_today := (v_now AT TIME ZONE 'UTC')::date;
  END;

  SELECT COALESCE(ARRAY(
    SELECT DISTINCT elem ->> 'id'
    FROM public.game_state gs,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(gs.quests) = 'array' THEN gs.quests ELSE '[]'::jsonb END
         ) AS elem
    WHERE gs.user_id = v_uid
      AND NULLIF(trim(elem ->> 'id'), '') IS NOT NULL
  ), ARRAY[]::text[]) INTO v_known_quest_ids;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_events)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      CONTINUE;
    END IF;

    v_quest_id := NULLIF(trim(v_item ->> 'quest_id'), '');
    IF v_quest_id IS NULL OR length(v_quest_id) > 128 THEN
      CONTINUE;
    END IF;

    IF array_position(v_known_quest_ids, v_quest_id) IS NULL THEN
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
    v_completed_at := LEAST(GREATEST(v_completed_at, '2025-01-01T00:00:00Z'::timestamptz), v_now + interval '5 minutes');

    BEGIN
      v_cancelled_at := NULLIF(trim(v_item ->> 'cancelled_at'), '')::timestamptz;
    EXCEPTION WHEN OTHERS THEN
      v_cancelled_at := NULL;
    END;
    IF v_cancelled_at IS NOT NULL THEN
      v_cancelled_at := LEAST(GREATEST(v_cancelled_at, '2025-01-01T00:00:00Z'::timestamptz), v_now + interval '5 minutes');
    END IF;

    BEGIN
      v_day_key := COALESCE(
        NULLIF(trim(v_item ->> 'day_key'), '')::date,
        (v_completed_at AT TIME ZONE v_tz)::date
      );
    EXCEPTION WHEN OTHERS THEN
      v_day_key := (v_completed_at AT TIME ZONE 'UTC')::date;
    END;

    IF v_day_key < '2025-01-01'::date OR v_day_key > (v_today + 1) THEN
      RAISE EXCEPTION 'Completion day out of valid range';
    END IF;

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

REVOKE ALL ON FUNCTION public.sync_completions(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_completions(jsonb) TO authenticated, service_role;
