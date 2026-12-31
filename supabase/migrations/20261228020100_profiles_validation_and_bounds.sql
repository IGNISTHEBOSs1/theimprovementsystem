-- Part 2: Profile Defaults, Length Bounds & Input Validation Trigger

ALTER TABLE public.profiles
  ALTER COLUMN username SET DEFAULT 'Member';

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, username)
  VALUES (
    NEW.id,
    left(COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'username'), ''), 'Member'), 80)
  )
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

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_username_length_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_length_check
  CHECK (length(trim(username)) BETWEEN 1 AND 80);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_primary_goal_length_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_primary_goal_length_check
  CHECK (primary_goal IS NULL OR length(primary_goal) <= 300);

CREATE OR REPLACE FUNCTION public.validate_profile_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  v_pause jsonb;
  v_start_text text;
  v_end_text text;
  v_start_date date;
  v_end_date date;
BEGIN
  IF NEW.username IS NOT NULL THEN
    NEW.username := trim(NEW.username);
  END IF;

  IF NEW.timezone IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.timezone IS DISTINCT FROM OLD.timezone) THEN
    NEW.timezone := NULLIF(trim(NEW.timezone), '');
    IF NEW.timezone IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM pg_timezone_names t WHERE t.name = NEW.timezone
    ) THEN
      RAISE EXCEPTION 'Invalid IANA timezone identifier';
    END IF;
  END IF;

  IF NEW.goal_pauses IS NULL THEN
    NEW.goal_pauses := '[]'::jsonb;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.goal_pauses IS DISTINCT FROM OLD.goal_pauses THEN
    IF jsonb_typeof(NEW.goal_pauses) <> 'array' THEN
      RAISE EXCEPTION 'goal_pauses must be a JSON array';
    END IF;

    IF jsonb_array_length(NEW.goal_pauses) > 25 THEN
      RAISE EXCEPTION 'goal_pauses limit exceeded';
    END IF;

    FOR v_pause IN SELECT value FROM jsonb_array_elements(NEW.goal_pauses)
    LOOP
      IF jsonb_typeof(v_pause) <> 'object' THEN
        RAISE EXCEPTION 'Each goal_pauses item must be an object';
      END IF;
      v_start_text := v_pause ->> 'startDate';
      v_end_text := v_pause ->> 'endDate';
      IF v_start_text IS NULL OR v_end_text IS NULL
         OR v_start_text !~ '^\d{4}-\d{2}-\d{2}$'
         OR v_end_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RAISE EXCEPTION 'goal_pauses dates must use YYYY-MM-DD format';
      END IF;
      v_start_date := v_start_text::date;
      v_end_date := v_end_text::date;
      IF v_end_date < v_start_date THEN
        RAISE EXCEPTION 'goal_pauses endDate cannot precede startDate';
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS validate_profile_write_trigger ON public.profiles;
CREATE TRIGGER validate_profile_write_trigger
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.validate_profile_write();

REVOKE ALL ON FUNCTION public.validate_profile_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_profile_write() TO service_role;
