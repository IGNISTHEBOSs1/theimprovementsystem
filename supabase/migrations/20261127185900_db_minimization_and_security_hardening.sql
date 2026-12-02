-- Kinetic Database Minimization & Security Hardening Migration
-- Drops unused legacy RPG views/tables/columns, updates handle_new_user()
-- to neutral 'Member' default, and hardens SECURITY DEFINER privileges.

-- 1. Drop unused legacy RPG view & table
DROP VIEW IF EXISTS public.leaderboard_view;
DROP TABLE IF EXISTS public.daily_login_bonus;

-- 2. Minimize public.profiles (keep only essential operational fields)
ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS date_of_birth,
  DROP COLUMN IF EXISTS bio,
  DROP COLUMN IF EXISTS is_public,
  DROP COLUMN IF EXISTS avatar_id;

-- 3. Minimize public.game_state (keep only quests commitment ledger)
ALTER TABLE public.game_state
  DROP COLUMN IF EXISTS level,
  DROP COLUMN IF EXISTS rank,
  DROP COLUMN IF EXISTS current_xp,
  DROP COLUMN IF EXISTS max_xp,
  DROP COLUMN IF EXISTS credits,
  DROP COLUMN IF EXISTS total_quests_completed,
  DROP COLUMN IF EXISTS stats,
  DROP COLUMN IF EXISTS habits,
  DROP COLUMN IF EXISTS system_messages,
  DROP COLUMN IF EXISTS achievements,
  DROP COLUMN IF EXISTS session_minutes,
  DROP COLUMN IF EXISTS titles_earned,
  DROP COLUMN IF EXISTS trajectory;

-- 4. Update handle_new_user() to neutral 'Member' default & remove daily_login_bonus insert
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

  RETURN NEW;
END;
$function$;

-- 5. Restrict trigger helper functions & fix mutable search_path
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.get_server_time() SET search_path = public;
