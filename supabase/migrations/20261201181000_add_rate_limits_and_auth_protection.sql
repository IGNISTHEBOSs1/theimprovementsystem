-- Kinetic Rate Limiting & Bot Protection Migration
-- Adds private rate_limits ledger and atomic check_rate_limit() RPC
-- for auth flows (signin, signup, reset) and Edge Functions.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket text NOT NULL,
  subject_key text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz,
  PRIMARY KEY (bucket, subject_key)
);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- No RLS policies on public.rate_limits: direct table access is denied to anon/authenticated.
REVOKE ALL ON TABLE public.rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket text,
  p_subject text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_block_seconds integer DEFAULT 60
)
RETURNS TABLE (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_now timestamptz := now();
  v_subject text := left(lower(trim(coalesce(p_subject, ''))), 160);
  v_max integer := greatest(1, least(coalesce(p_max_attempts, 5), 100));
  v_window interval := make_interval(secs => greatest(1, least(coalesce(p_window_seconds, 60), 86400)));
  v_block interval := make_interval(secs => greatest(1, least(coalesce(p_block_seconds, 60), 86400)));
  v_attempts integer;
  v_window_start timestamptz;
  v_blocked_until timestamptz;
  v_retry integer := 0;
BEGIN
  IF p_bucket NOT IN ('auth:signin', 'auth:signup', 'auth:reset', 'edge:delete-account') THEN
    RAISE EXCEPTION 'Invalid rate limit bucket';
  END IF;

  IF v_subject = '' THEN
    v_subject := 'anonymous';
  END IF;

  IF p_bucket = 'edge:delete-account' THEN
    IF current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
       AND (auth.uid() IS NULL OR v_subject IS DISTINCT FROM auth.uid()::text) THEN
      RAISE EXCEPTION 'Unauthorized rate limit bucket';
    END IF;
  END IF;

  INSERT INTO public.rate_limits (bucket, subject_key, attempts, window_started_at, blocked_until)
  VALUES (p_bucket, v_subject, 0, v_now, NULL)
  ON CONFLICT (bucket, subject_key) DO NOTHING;

  SELECT rl.attempts, rl.window_started_at, rl.blocked_until
  INTO v_attempts, v_window_start, v_blocked_until
  FROM public.rate_limits rl
  WHERE rl.bucket = p_bucket AND rl.subject_key = v_subject
  FOR UPDATE;

  IF v_blocked_until IS NOT NULL AND v_blocked_until > v_now THEN
    v_retry := greatest(1, ceil(extract(epoch FROM (v_blocked_until - v_now)))::integer);
    RETURN QUERY SELECT false, 0, v_retry;
    RETURN;
  END IF;

  IF v_window_start + v_window <= v_now OR (v_blocked_until IS NOT NULL AND v_blocked_until <= v_now) THEN
    v_attempts := 1;
    v_window_start := v_now;
    v_blocked_until := NULL;
  ELSE
    v_attempts := v_attempts + 1;
  END IF;

  IF v_attempts > v_max THEN
    v_blocked_until := v_now + v_block;
    v_retry := greatest(1, ceil(extract(epoch FROM v_block))::integer);

    UPDATE public.rate_limits
    SET attempts = v_attempts,
        window_started_at = v_window_start,
        blocked_until = v_blocked_until
    WHERE bucket = p_bucket AND subject_key = v_subject;

    RETURN QUERY SELECT false, 0, v_retry;
    RETURN;
  END IF;

  UPDATE public.rate_limits
  SET attempts = v_attempts,
      window_started_at = v_window_start,
      blocked_until = NULL
  WHERE bucket = p_bucket AND subject_key = v_subject;

  RETURN QUERY SELECT true, greatest(0, v_max - v_attempts), 0;
END;
$function$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text, integer, integer, integer) TO anon, authenticated, service_role;
