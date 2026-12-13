-- SQL: transfer_room_host.sql
-- Atomically transfers rooms.host_id to an active seated player in the room.
-- Safe to run multiple times in Supabase SQL Editor.

CREATE OR REPLACE FUNCTION public.transfer_room_host(
  p_room_id text,
  p_new_host_id uuid
)
RETURNS TABLE(success boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_room record;
  v_is_seated boolean := false;
BEGIN
  IF p_room_id IS NULL OR p_new_host_id IS NULL THEN
    RETURN QUERY SELECT false, 'invalid_params';
    RETURN;
  END IF;

  SELECT id, status, host_id, game_state
  INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'room_not_found';
    RETURN;
  END IF;

  IF v_room.status NOT IN ('lobby', 'playing') THEN
    RETURN QUERY SELECT false, 'room_closed';
    RETURN;
  END IF;

  -- Verify the new host is a seated player in this room (either room_players or game_state.players)
  SELECT EXISTS (
    SELECT 1 FROM public.room_players rp
    WHERE rp.room_id = p_room_id AND rp.user_id = p_new_host_id
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(v_room.game_state->'players', '[]'::jsonb)) AS elem
    WHERE (elem->>'user_id') = p_new_host_id::text
  )
  INTO v_is_seated;

  IF NOT v_is_seated THEN
    RETURN QUERY SELECT false, 'not_seated_in_room';
    RETURN;
  END IF;

  UPDATE public.rooms
  SET host_id = p_new_host_id
  WHERE id = p_room_id;

  RETURN QUERY SELECT true, 'transferred';
END;
$$;

GRANT EXECUTE ON FUNCTION public.transfer_room_host(text, uuid) TO authenticated, anon;
