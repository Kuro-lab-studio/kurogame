-- Remove references to the retired universal matchmaking queue from the
-- Sevens game-start function. Matchmaking reservations now live in Cloudflare D1.

DO $migration$
DECLARE
  v_definition text;
BEGIN
  v_definition := pg_catalog.pg_get_functiondef(
    'public.kuro_sevens_game_start(uuid,uuid,uuid)'::regprocedure
  );
  v_definition := regexp_replace(
    v_definition,
    '[[:space:]]*DELETE FROM public[.]kuro_any_matchmaking_queue[[:space:]]+WHERE [^;]+;',
    '',
    'g'
  );
  IF position('kuro_any_matchmaking_queue' IN v_definition) > 0 THEN
    RAISE EXCEPTION 'Unexpected legacy queue reference remains in kuro_sevens_game_start';
  END IF;
  EXECUTE v_definition;
END
$migration$;
