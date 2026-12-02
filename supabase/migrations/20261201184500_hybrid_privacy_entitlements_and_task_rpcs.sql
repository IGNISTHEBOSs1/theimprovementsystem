-- Kinetic Hybrid Privacy System Migration
-- 1. Server-owned user_entitlements table (SELECT-only for owner; writes restricted to server/triggers)
-- 2. Atomic, server-guarded apply_quest_mutation() RPC for offline-optimistic sync & anti-tamper bounds
-- 3. Remove direct client UPDATE policy on game_state so mutations flow through apply_quest_mutation()

CREATE TABLE IF NOT EXISTS public.user_entitlements (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_tier text NOT NULL DEFAULT 'reverse_trial_14d',
  status text NOT NULL DEFAULT 'trialing',
  trial_started_at timestamptz NOT NULL DEFAULT now(),
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own entitlements" ON public.user_entitlements;
CREATE POLICY "Users can view own entitlements"
  ON public.user_entitlements
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE ON TABLE public.user_entitlements FROM PUBLIC, anon, authenticated;

-- Backfill existing users cleanly using their auth.users creation timestamp
INSERT INTO public.user_entitlements (user_id, trial_started_at, trial_ends_at)
SELECT id, created_at, created_at + interval '14 days'
FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

-- Keep updated_at current
DROP TRIGGER IF EXISTS update_user_entitlements_updated_at ON public.user_entitlements;
CREATE TRIGGER update_user_entitlements_updated_at
  BEFORE UPDATE ON public.user_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Update handle_new_user() to also initialize user_entitlements on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, username)
  VALUES (NEW.id, COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'username'), ''), 'Member'))
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.game_state (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_entitlements (user_id, trial_started_at, trial_ends_at)
  VALUES (NEW.id, COALESCE(NEW.created_at, now()), COALESCE(NEW.created_at, now()) + interval '14 days')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Helper: clamp client ISO timestamp so it cannot be forged far into the future
CREATE OR REPLACE FUNCTION public.clamp_quest_timestamp(p_raw text, p_fallback timestamptz DEFAULT now())
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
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

-- Atomic server-guarded quest mutation RPC
CREATE OR REPLACE FUNCTION public.apply_quest_mutation(
  p_op text,
  p_quest jsonb DEFAULT NULL,
  p_quest_id text DEFAULT NULL,
  p_updates jsonb DEFAULT NULL,
  p_sync_series_id text DEFAULT NULL,
  p_sync_recurrence_days jsonb DEFAULT NULL,
  p_expire_ids jsonb DEFAULT NULL,
  p_create_quests jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_quests jsonb;
  v_next jsonb := '[]'::jsonb;
  v_item jsonb;
  v_patched jsonb;
  v_found boolean := false;
  v_quest_id text;
  v_sanitized jsonb;
  v_expire_set text[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_op NOT IN ('upsert', 'patch', 'delete', 'sweep', 'reset') THEN
    RAISE EXCEPTION 'Unsupported quest mutation operation';
  END IF;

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
GRANT EXECUTE ON FUNCTION public.apply_quest_mutation(text, jsonb, text, jsonb, text, jsonb, jsonb, jsonb) TO authenticated, service_role;
