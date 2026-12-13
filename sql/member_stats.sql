-- SQL: member_stats.sql
-- Adds personal score, rank stats, and idempotent match-result recording to Supabase.
-- Safe to run multiple times in Supabase SQL Editor.

-- 1. Extend public.profiles with member stats columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS score int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS games_played int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wins int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gb_games int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gb_wins int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fs_games int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fs_wins int NOT NULL DEFAULT 0;

-- 2. Ensure profiles are readable so players in a waiting room can see each other's rank & brief stats
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Profiles are viewable by everyone'
  ) THEN
    CREATE POLICY "Profiles are viewable by everyone"
      ON public.profiles
      FOR SELECT
      USING (true);
  END IF;
END $$;

-- 3. Idempotency log so each finished match is recorded at most once
CREATE TABLE IF NOT EXISTS public.match_stats_log (
  match_key text PRIMARY KEY,
  room_id text,
  game_type text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.match_stats_log ENABLE ROW LEVEL SECURITY;

-- 4. Atomic, idempotent RPC to record match results for registered members
CREATE OR REPLACE FUNCTION public.record_match_result(
  p_match_key text,
  p_room_id text,
  p_game_type text,
  p_results jsonb
)
RETURNS TABLE(recorded boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inserted text;
  v_item jsonb;
  v_user_id uuid;
  v_won boolean;
  v_points int;
BEGIN
  IF p_match_key IS NULL OR length(trim(p_match_key)) = 0 THEN
    RETURN QUERY SELECT false, 'invalid_match_key';
    RETURN;
  END IF;

  INSERT INTO public.match_stats_log (match_key, room_id, game_type)
  VALUES (p_match_key, p_room_id, coalesce(p_game_type, 'german_bridge'))
  ON CONFLICT (match_key) DO NOTHING
  RETURNING match_key INTO v_inserted;

  IF v_inserted IS NULL THEN
    RETURN QUERY SELECT false, 'already_recorded';
    RETURN;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(coalesce(p_results, '[]'::jsonb))
  LOOP
    BEGIN
      v_user_id := (v_item->>'user_id')::uuid;
    EXCEPTION WHEN others THEN
      CONTINUE;
    END;

    v_won := coalesce((v_item->>'won')::boolean, false);
    v_points := 10 + CASE WHEN v_won THEN 30 ELSE 0 END;

    UPDATE public.profiles
    SET
      score = score + v_points,
      games_played = games_played + 1,
      wins = wins + CASE WHEN v_won THEN 1 ELSE 0 END,
      gb_games = gb_games + CASE WHEN p_game_type = 'german_bridge' THEN 1 ELSE 0 END,
      gb_wins = gb_wins + CASE WHEN p_game_type = 'german_bridge' AND v_won THEN 1 ELSE 0 END,
      fs_games = fs_games + CASE WHEN p_game_type = 'forty_scores' THEN 1 ELSE 0 END,
      fs_wins = fs_wins + CASE WHEN p_game_type = 'forty_scores' AND v_won THEN 1 ELSE 0 END
    WHERE id = v_user_id;
  END LOOP;

  RETURN QUERY SELECT true, 'recorded';
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_match_result(text, text, text, jsonb) TO authenticated, anon;
