-- Part 1: RLS Policy Scoping, InitPlan Optimization, Table & Helper Function Privilege Lockdown

-- 1. rate_limits & check_rate_limit()
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny direct access to rate_limits" ON public.rate_limits;
CREATE POLICY "Deny direct access to rate_limits"
  ON public.rate_limits FOR ALL TO public
  USING (false)
  WITH CHECK (false);

REVOKE ALL ON TABLE public.rate_limits FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) TO service_role;

-- 2. public.game_state: SELECT-only for owner; writes strictly via apply_quest_mutation()
DROP POLICY IF EXISTS "Users can view their own game state" ON public.game_state;
DROP POLICY IF EXISTS "Users can insert their own game state" ON public.game_state;
DROP POLICY IF EXISTS "Users can update their own game state" ON public.game_state;
DROP POLICY IF EXISTS "Users can delete their own game state" ON public.game_state;

CREATE POLICY "Users can view their own game state"
  ON public.game_state FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.game_state FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.game_state TO authenticated;

-- 3. public.completions: SELECT-only for owner; writes strictly via sync_completions()
DROP POLICY IF EXISTS "Users can read own completions" ON public.completions;
DROP POLICY IF EXISTS "Users can insert own completions" ON public.completions;
DROP POLICY IF EXISTS "Users can update own completions" ON public.completions;

CREATE POLICY "Users can read own completions"
  ON public.completions FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.completions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.completions TO authenticated;

-- 4. public.user_entitlements: SELECT-only for owner
DROP POLICY IF EXISTS "Users can view own entitlements" ON public.user_entitlements;
CREATE POLICY "Users can view own entitlements"
  ON public.user_entitlements FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.user_entitlements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_entitlements TO authenticated;

-- 5. public.profiles: InitPlan RLS + authenticated-only scoping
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

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;

-- 6. Helper functions: search_path & explicit anon revokes
CREATE OR REPLACE FUNCTION public.clamp_quest_timestamp(
  p_raw text,
  p_fallback timestamp with time zone DEFAULT now()
)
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

REVOKE ALL ON FUNCTION public.clamp_quest_timestamp(text, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clamp_quest_timestamp(text, timestamp with time zone) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_server_time() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_server_time() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_updated_at_column() TO service_role;
