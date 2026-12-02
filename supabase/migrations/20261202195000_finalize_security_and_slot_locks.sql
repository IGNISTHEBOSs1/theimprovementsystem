-- Finalize Production Security, Slot & Focus Reschedule Locks, and RLS InitPlan Optimization
-- Safe to apply idempotently on xbrzrxfntixkiykfczjf.

-- 1. Drop permissive UPDATE policy & revoke direct UPDATE privilege on public.game_state
--    so all task ledger writes must go through public.apply_quest_mutation().
DROP POLICY IF EXISTS "Users can update their own game state" ON public.game_state;
REVOKE UPDATE ON TABLE public.game_state FROM PUBLIC, anon, authenticated;

-- 2. Optimize RLS policies to avoid per-row auth.uid() re-evaluation (Advisor 0003)
--    and scope user-owned tables cleanly to authenticated users.
DROP POLICY IF EXISTS "Users can view their own game state" ON public.game_state;
DROP POLICY IF EXISTS "Users can insert their own game state" ON public.game_state;
DROP POLICY IF EXISTS "Users can delete their own game state" ON public.game_state;

CREATE POLICY "Users can view their own game state"
  ON public.game_state FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can insert their own game state"
  ON public.game_state FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can delete their own game state"
  ON public.game_state FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can delete their own profile" ON public.profiles;

CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can delete their own profile"
  ON public.profiles FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view own entitlements" ON public.user_entitlements;
CREATE POLICY "Users can view own entitlements"
  ON public.user_entitlements FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

-- 3. Add explicit deny-all policy on private rate_limits table (Advisor 0008)
DROP POLICY IF EXISTS "Deny direct access to rate_limits" ON public.rate_limits;
CREATE POLICY "Deny direct access to rate_limits"
  ON public.rate_limits FOR ALL TO public
  USING (false)
  WITH CHECK (false);

-- 4. Lock check_rate_limit RPC strictly to service_role Edge Functions (eliminates anon lockout DoS)
REVOKE ALL ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) TO service_role;

-- 5. Fix mutable search_path on clamp_quest_timestamp (Advisor 0011)
CREATE OR REPLACE FUNCTION public.clamp_quest_timestamp(p_raw text, p_fallback timestamp with time zone DEFAULT now())
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $function$
DECLARE
  v_parsed timestamptz;
BEGIN
  IF p_raw IS NULL OR length(trim(p_raw)) = 0 THEN
    RETURN to_char(p_fallback AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  END IF;
  v_parsed := p_raw::timestamptz;
  IF v_parsed > p_fallback + interval '5 minutes' THEN
    v_parsed := p_fallback;
  END IF;
  RETURN to_char(v_parsed AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
EXCEPTION WHEN others THEN
  RETURN to_char(p_fallback AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
END;
$function$;

-- 6. Harden apply_quest_mutation:
--    - Enforce Primary Focus lock against future rescheduling
--    - Support scheduledFor clearing ('null'::jsonb)
--    - Enforce active slot caps (max 1 Focus + max 5 Routines per current local day)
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
  v_expire_set text[];
  v_role text;
  v_scheduled_for text;
  v_active_focus integer := 0;
  v_active_routines integer := 0;
  v_item_day text;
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
      RAISE EXCEPTION 'Quest id required';
    END IF;
    IF length(p_quest::text) > 8192 THEN
      RAISE EXCEPTION 'Quest payload too large';
    END IF;

    v_sanitized := p_quest || jsonb_build_object(
      'createdAt', public.clamp_quest_timestamp(p_quest ->> 'createdAt', v_now)
    );
    IF (p_quest ? 'resolvedAt') AND (p_quest ->> 'resolvedAt') IS NOT NULL THEN
      v_sanitized := v_sanitized || jsonb_build_object(
        'resolvedAt', public.clamp_quest_timestamp(p_quest ->> 'resolvedAt', v_now)
      );
    END IF;
    IF (v_sanitized ? 'scheduledFor') AND (v_sanitized -> 'scheduledFor') = 'null'::jsonb THEN
      v_sanitized := v_sanitized - 'scheduledFor';
    END IF;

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
    IF p_quest_id IS NULL OR p_updates IS NULL OR jsonb_typeof(p_updates) <> 'object' THEN
      RAISE EXCEPTION 'Missing quest id or updates';
    END IF;
    IF length(p_updates::text) > 8192 THEN
      RAISE EXCEPTION 'Patch payload too large';
    END IF;

    v_sanitized := p_updates;
    IF (p_updates ? 'resolvedAt') AND (p_updates ->> 'resolvedAt') IS NOT NULL THEN
      v_sanitized := v_sanitized || jsonb_build_object(
        'resolvedAt', public.clamp_quest_timestamp(p_updates ->> 'resolvedAt', v_now)
      );
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_quests)
    LOOP
      IF v_item ->> 'id' = p_quest_id THEN
        v_patched := v_item || v_sanitized;
        IF (v_sanitized ? 'resolvedAt') AND (v_sanitized -> 'resolvedAt') = 'null'::jsonb THEN
          v_patched := v_patched - 'resolvedAt';
        END IF;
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
        AND COALESCE((v_item ->> 'completed')::boolean, false) = false
        AND COALESCE((v_item ->> 'failed')::boolean, false) = false
      THEN
        IF p_sync_recurrence_days IS NULL OR p_sync_recurrence_days = 'null'::jsonb THEN
          v_next := v_next || jsonb_build_array(v_item - 'recurrenceDays');
        ELSE
          v_next := v_next || jsonb_build_array(
            v_item || jsonb_build_object('recurrenceDays', p_sync_recurrence_days)
          );
        END IF;
      ELSE
        v_next := v_next || jsonb_build_array(v_item);
      END IF;
    END LOOP;

  ELSIF p_op = 'sweep' THEN
    IF p_expire_ids IS NOT NULL AND jsonb_typeof(p_expire_ids) = 'array' THEN
      SELECT ARRAY(SELECT jsonb_array_elements_text(p_expire_ids)) INTO v_expire_set;
    ELSE
      v_expire_set := ARRAY[]::text[];
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(v_quests)
    LOOP
      IF (v_item ->> 'id') = ANY(v_expire_set)
         AND COALESCE((v_item ->> 'completed')::boolean, false) = false
         AND COALESCE((v_item ->> 'failed')::boolean, false) = false
      THEN
        v_next := v_next || jsonb_build_array(
          v_item || jsonb_build_object(
            'failed', true,
            'resolvedAt', public.clamp_quest_timestamp(NULL, v_now)
          )
        );
      ELSE
        v_next := v_next || jsonb_build_array(v_item);
      END IF;
    END LOOP;

    IF p_create_quests IS NOT NULL AND jsonb_typeof(p_create_quests) = 'array' THEN
      FOR v_item IN SELECT value FROM jsonb_array_elements(p_create_quests)
      LOOP
        IF jsonb_typeof(v_item) = 'object' AND (v_item ->> 'id') IS NOT NULL THEN
          IF NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements(v_next) existing
            WHERE existing ->> 'id' = v_item ->> 'id'
          ) THEN
            v_next := v_next || jsonb_build_array(
              v_item || jsonb_build_object(
                'createdAt', public.clamp_quest_timestamp(v_item ->> 'createdAt', v_now)
              )
            );
          END IF;
        END IF;
      END LOOP;
    END IF;
  END IF;

  -- Enforce 1 Primary Focus + 5 Supporting Routines active slot cap on upsert/patch
  IF p_op IN ('upsert', 'patch') THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_next)
    LOOP
      IF COALESCE((v_item ->> 'completed')::boolean, false) = false
         AND COALESCE((v_item ->> 'failed')::boolean, false) = false
      THEN
        v_scheduled_for := v_item ->> 'scheduledFor';
        IF v_scheduled_for IS NOT NULL AND v_scheduled_for > v_today THEN
          CONTINUE;
        END IF;

        BEGIN
          v_item_day := COALESCE(
            v_scheduled_for,
            to_char(((v_item ->> 'createdAt')::timestamptz) AT TIME ZONE v_tz, 'YYYY-MM-DD')
          );
        EXCEPTION WHEN OTHERS THEN
          v_item_day := v_today;
        END;

        IF v_item_day = v_today THEN
          v_role := COALESCE(NULLIF(v_item ->> 'role', ''), CASE WHEN v_item ->> 'priority' = 'Essential' AND v_item ->> 'seriesId' IS NULL THEN 'focus' ELSE 'routine' END);
          IF v_role = 'focus' THEN
            v_active_focus := v_active_focus + 1;
          ELSE
            v_active_routines := v_active_routines + 1;
          END IF;
        END IF;
      END IF;
    END LOOP;

    IF v_active_focus > 1 THEN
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
