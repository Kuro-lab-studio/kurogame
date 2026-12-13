-- Daifugo D1 matchmaking reservation materialization.
-- The D1 reservation id is reused as the Supabase room id, making retries idempotent.
CREATE OR REPLACE FUNCTION public.kuro_d1_daifugo_materialize_room(
  p_game_id uuid,
  p_room_id uuid,
  p_player_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_existing public.game_online_rooms;
  v_code text;
  v_attempt integer;
  v_expected uuid[];
  v_actual uuid[];
  v_profile_count integer;
BEGIN
  IF p_game_id <> '2eb37847-1b7e-43e4-ad98-901d5b830ac4'::uuid
     OR p_room_id IS NULL
     OR coalesce(array_length(p_player_ids, 1), 0) <> 2
     OR (SELECT count(DISTINCT uid) FROM unnest(p_player_ids) AS uid) <> 2 THEN
    RAISE EXCEPTION 'INVALID_D1_MATCH_RESERVATION';
  END IF;

  SELECT array_agg(uid ORDER BY uid)
  INTO v_expected
  FROM (SELECT DISTINCT unnest(p_player_ids) AS uid) AS p;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_game_id::text, 0)
  );

  SELECT * INTO v_existing
  FROM public.game_online_rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.game_id <> p_game_id OR v_existing.status = 'closed' THEN
      RETURN pg_catalog.jsonb_build_object('status', 'cancelled');
    END IF;

    SELECT array_agg(user_id ORDER BY user_id)
    INTO v_actual
    FROM public.game_online_room_members
    WHERE room_id = p_room_id;

    IF v_actual IS DISTINCT FROM v_expected THEN
      RAISE EXCEPTION 'D1_MATCH_ROOM_MEMBERSHIP_MISMATCH';
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'status', 'matched',
      'room_id', v_existing.id,
      'room_code', v_existing.room_code,
      'already_exists', true
    );
  END IF;

  SELECT count(*)::integer INTO v_profile_count
  FROM public.profiles
  WHERE id = ANY(v_expected);

  IF v_profile_count <> 2 THEN
    RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'profile_missing');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.game_online_room_members m
    JOIN public.game_online_rooms r ON r.id = m.room_id
    WHERE m.user_id = ANY(v_expected)
      AND r.game_id = p_game_id
      AND r.status IN ('waiting', 'playing')
      AND r.expires_at > pg_catalog.now()
  ) THEN
    RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'already_in_room');
  END IF;

  FOR v_attempt IN 1..8 LOOP
    v_code := pg_catalog.substr(
      pg_catalog.upper(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')),
      1, 6
    );

    INSERT INTO public.game_online_rooms (
      id, game_id, room_code, host_user_id,
      max_players, player_count, status, game_data
    )
    VALUES (
      p_room_id, p_game_id, v_code, v_expected[1],
      2, 2, 'waiting',
      pg_catalog.jsonb_build_object('kind', 'daifugo-random-match')
    )
    ON CONFLICT (room_code) DO NOTHING
    RETURNING * INTO v_existing;

    IF FOUND THEN
      EXIT;
    END IF;
  END LOOP;

  IF v_existing.id IS NULL OR v_existing.id <> p_room_id THEN
    RAISE EXCEPTION 'D1_MATCH_ROOM_CREATE_FAILED';
  END IF;

  INSERT INTO public.game_online_room_members (room_id, user_id, joined_at, last_seen_at)
  SELECT p_room_id, uid, pg_catalog.now(), pg_catalog.now()
  FROM unnest(v_expected) AS uid
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'matched',
    'room_id', v_existing.id,
    'room_code', v_existing.room_code,
    'already_exists', false
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.kuro_d1_daifugo_close_room(
  p_game_id uuid,
  p_room_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_status text;
BEGIN
  IF p_game_id <> '2eb37847-1b7e-43e4-ad98-901d5b830ac4'::uuid
     OR p_room_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_D1_MATCH_RESERVATION';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_game_id::text, 0)
  );

  SELECT status INTO v_status
  FROM public.game_online_rooms
  WHERE id = p_room_id AND game_id = p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_status = 'closed' THEN
    DELETE FROM public.game_online_room_members WHERE room_id = p_room_id;
    RETURN true;
  END IF;

  IF v_status <> 'waiting' THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.game_online_room_members
    WHERE room_id = p_room_id AND user_id = p_user_id
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.game_online_rooms
  SET status = 'closed', player_count = 0
  WHERE id = p_room_id AND game_id = p_game_id AND status = 'waiting';

  DELETE FROM public.game_online_room_members WHERE room_id = p_room_id;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.kuro_d1_daifugo_materialize_room(uuid, uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kuro_d1_daifugo_materialize_room(uuid, uuid, uuid[]) TO service_role;
REVOKE ALL ON FUNCTION public.kuro_d1_daifugo_close_room(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kuro_d1_daifugo_close_room(uuid, uuid, uuid) TO service_role;
