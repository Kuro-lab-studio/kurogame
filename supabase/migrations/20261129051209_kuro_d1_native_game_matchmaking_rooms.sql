-- Idempotently materialize D1 UNON / Sevens matchmaking reservations
-- as the existing Supabase room rows. Game-state and vote RPCs remain unchanged.
CREATE OR REPLACE FUNCTION public.kuro_d1_native_match_materialize_room(
  p_game_id uuid,
  p_room_id uuid,
  p_player_ids uuid[],
  p_match_rule text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_unon_game constant uuid := 'faa155cb-2143-4361-9a96-dc759d334e46'::uuid;
  v_sevens_game constant uuid := '4ccccb72-d5db-4098-a7d4-1c28a0755e7b'::uuid;
  v_is_unon boolean;
  v_expected uuid[];
  v_sorted_expected uuid[];
  v_actual uuid[];
  v_room public.game_online_rooms;
  v_room_code text;
  v_attempt integer;
  v_profile_count integer;
  v_player_count integer;
  v_game_data jsonb;
BEGIN
  v_is_unon := p_game_id = v_unon_game;

  IF p_game_id NOT IN (v_unon_game, v_sevens_game)
     OR p_room_id IS NULL
     OR coalesce(array_length(p_player_ids, 1), 0) NOT BETWEEN 2 AND 4
     OR (SELECT count(DISTINCT uid) FROM unnest(p_player_ids) AS uid) <> array_length(p_player_ids, 1)
     OR (v_is_unon AND p_match_rule NOT IN ('official', 'local'))
     OR (NOT v_is_unon AND p_match_rule <> 'official') THEN
    RAISE EXCEPTION 'INVALID_D1_NATIVE_MATCH_RESERVATION';
  END IF;

  v_player_count := array_length(p_player_ids, 1);
  v_expected := p_player_ids;
  SELECT array_agg(uid ORDER BY uid)
  INTO v_sorted_expected
  FROM (SELECT DISTINCT unnest(p_player_ids) AS uid) AS p;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_game_id::text, 7117)
  );

  SELECT * INTO v_room
  FROM public.game_online_rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_room.game_id <> p_game_id OR v_room.status = 'closed'
       OR (v_is_unon AND (
         v_room.game_data ->> 'kind' <> 'unon-random-match'
         OR v_room.game_data ->> 'ruleMode' <> p_match_rule
       ))
       OR (NOT v_is_unon AND v_room.game_data ->> 'kind' <> 'sevens-random-match') THEN
      RETURN pg_catalog.jsonb_build_object('status', 'cancelled');
    END IF;

    SELECT array_agg(user_id ORDER BY user_id)
    INTO v_actual
    FROM public.game_online_room_members
    WHERE room_id = p_room_id;

    IF v_is_unon THEN
      IF EXISTS (
        SELECT 1
        FROM unnest(coalesce(v_actual, ARRAY[]::uuid[])) AS existing_user
        WHERE NOT (existing_user = ANY(v_expected))
      ) THEN
        RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'unexpected_room_member');
      END IF;

      IF v_room.status = 'playing' AND v_actual IS DISTINCT FROM v_sorted_expected THEN
        RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'lobby_already_started');
      END IF;
    ELSE
      IF v_actual IS DISTINCT FROM v_sorted_expected THEN
        RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'sevens_room_membership_mismatch');
      END IF;
    END IF;

    IF v_room.status = 'waiting' THEN
      IF EXISTS (
        SELECT 1
        FROM public.game_online_room_members m
        JOIN public.game_online_rooms r ON r.id = m.room_id
        WHERE m.user_id = ANY(v_expected)
          AND r.id <> p_room_id
          AND r.status IN ('waiting', 'playing')
          AND r.expires_at > pg_catalog.now()
          AND m.last_seen_at >= pg_catalog.now() - interval '30 seconds'
      ) THEN
        RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'already_in_room');
      END IF;

      INSERT INTO public.game_online_room_members(room_id, user_id, joined_at, last_seen_at)
      SELECT p_room_id, uid, pg_catalog.now(), pg_catalog.now()
      FROM unnest(v_expected) AS uid
      ON CONFLICT (room_id, user_id)
      DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at;

      UPDATE public.game_online_rooms
      SET player_count = (
            SELECT count(*)::smallint
            FROM public.game_online_room_members
            WHERE room_id = p_room_id
          ),
          max_players = CASE WHEN v_is_unon THEN 4 ELSE v_player_count END,
          host_user_id = CASE
            WHEN host_user_id IS NOT NULL AND EXISTS (
              SELECT 1 FROM public.game_online_room_members
              WHERE room_id = p_room_id AND user_id = host_user_id
            ) THEN host_user_id
            ELSE v_expected[1]
          END
      WHERE id = p_room_id AND game_id = p_game_id AND status = 'waiting';
    ELSE
      UPDATE public.game_online_room_members
      SET last_seen_at = pg_catalog.now()
      WHERE room_id = p_room_id AND user_id = ANY(v_expected);
    END IF;

    SELECT * INTO v_room
    FROM public.game_online_rooms
    WHERE id = p_room_id AND game_id = p_game_id;

    RETURN pg_catalog.jsonb_build_object(
      'status', 'matched',
      'room_id', v_room.id,
      'room_code', v_room.room_code,
      'already_exists', true
    );
  END IF;

  SELECT count(*)::integer INTO v_profile_count
  FROM public.profiles
  WHERE id = ANY(v_expected);

  IF v_profile_count <> v_player_count THEN
    RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'profile_missing');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.game_online_room_members m
    JOIN public.game_online_rooms r ON r.id = m.room_id
    WHERE m.user_id = ANY(v_expected)
      AND r.status IN ('waiting', 'playing')
      AND r.expires_at > pg_catalog.now()
      AND m.last_seen_at >= pg_catalog.now() - interval '30 seconds'
  ) THEN
    RETURN pg_catalog.jsonb_build_object('status', 'conflict', 'reason', 'already_in_room');
  END IF;

  v_game_data := CASE
    WHEN v_is_unon THEN pg_catalog.jsonb_build_object(
      'kind', 'unon-random-match',
      'ruleMode', p_match_rule
    )
    ELSE pg_catalog.jsonb_build_object('kind', 'sevens-random-match')
  END;

  FOR v_attempt IN 1..8 LOOP
    v_room_code := pg_catalog.substr(
      pg_catalog.upper(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', '')),
      1, 6
    );

    INSERT INTO public.game_online_rooms(
      id, game_id, room_code, host_user_id,
      max_players, player_count, status, game_data
    )
    VALUES(
      p_room_id, p_game_id, v_room_code, v_expected[1],
      CASE WHEN v_is_unon THEN 4 ELSE v_player_count END,
      v_player_count, 'waiting', v_game_data
    )
    ON CONFLICT(room_code) DO NOTHING
    RETURNING * INTO v_room;

    IF FOUND THEN
      EXIT;
    END IF;
  END LOOP;

  IF v_room.id IS NULL OR v_room.id <> p_room_id THEN
    RAISE EXCEPTION 'D1_NATIVE_MATCH_ROOM_CREATE_FAILED';
  END IF;

  INSERT INTO public.game_online_room_members(room_id, user_id, joined_at, last_seen_at)
  SELECT p_room_id, uid, pg_catalog.now(), pg_catalog.now()
  FROM unnest(v_expected) AS uid
  ON CONFLICT (room_id, user_id)
  DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at;

  RETURN pg_catalog.jsonb_build_object(
    'status', 'matched',
    'room_id', v_room.id,
    'room_code', v_room.room_code,
    'already_exists', false
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.kuro_d1_native_match_close_room(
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
  v_unon_game constant uuid := 'faa155cb-2143-4361-9a96-dc759d334e46'::uuid;
  v_sevens_game constant uuid := '4ccccb72-d5db-4098-a7d4-1c28a0755e7b'::uuid;
  v_status text;
BEGIN
  IF p_game_id NOT IN (v_unon_game, v_sevens_game)
     OR p_room_id IS NULL OR p_user_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_D1_NATIVE_MATCH_RESERVATION';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_game_id::text, 7117)
  );

  SELECT status INTO v_status
  FROM public.game_online_rooms
  WHERE id = p_room_id AND game_id = p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_status = 'closed' THEN
    IF p_game_id = v_sevens_game THEN
      DELETE FROM public.game_sevens_room_votes WHERE room_id = p_room_id;
      DELETE FROM public.game_online_room_members WHERE room_id = p_room_id;
    END IF;
    RETURN true;
  END IF;

  IF v_status <> 'waiting' OR NOT EXISTS (
    SELECT 1 FROM public.game_online_room_members
    WHERE room_id = p_room_id AND user_id = p_user_id
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.game_online_rooms
  SET status = 'closed', player_count = 0
  WHERE id = p_room_id AND game_id = p_game_id AND status = 'waiting';

  IF p_game_id = v_sevens_game THEN
    DELETE FROM public.game_sevens_room_votes WHERE room_id = p_room_id;
    DELETE FROM public.game_online_room_members WHERE room_id = p_room_id;
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.kuro_d1_native_match_materialize_room(uuid, uuid, uuid[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kuro_d1_native_match_materialize_room(uuid, uuid, uuid[], text) TO service_role;
REVOKE ALL ON FUNCTION public.kuro_d1_native_match_close_room(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kuro_d1_native_match_close_room(uuid, uuid, uuid) TO service_role;
