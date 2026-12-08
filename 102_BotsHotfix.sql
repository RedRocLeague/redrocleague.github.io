BEGIN;
CREATE OR REPLACE FUNCTION public.rr_demo_manage(p_event uuid, p_count integer, p_guest uuid, p_choice uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.rr_test_live%ROWTYPE; g public.rr_test_guests%ROWTYPE; i integer; tag text; code text; opts jsonb; picked jsonb; eligible text[];
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND status IN ('registration','registration_closed','ongoing') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF FOUND AND (s.closed<>0 OR s.rounds<>'{}'::jsonb) THEN RAISE EXCEPTION 'Pairing gia salvati'; END IF;
 IF p_count IS NULL OR p_count NOT IN (0,1,3,7,15) THEN RAISE EXCEPTION 'Quantita non valida'; END IF;
 IF p_count>0 OR (p_count=0 AND p_choice IS NULL) THEN
  WITH playable AS MATERIALIZED (
   SELECT DISTINCT c.card_code, lower(x.value) AS color
   FROM public.cards c CROSS JOIN LATERAL jsonb_array_elements_text(to_jsonb(c.colors)) x
   WHERE lower(c.category) IN ('character','event','stage') AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL
  ), leaders AS (
   SELECT l.card_code, lower(x.value) AS color FROM public.cards l CROSS JOIN LATERAL jsonb_array_elements_text(to_jsonb(l.colors)) x
   WHERE lower(l.category)='leader' AND coalesce(l.image_storage_path,l.thumbnail_storage_path) IS NOT NULL
  ) SELECT array_agg(card_code) INTO eligible FROM (SELECT l.card_code FROM leaders l JOIN playable c ON c.color=l.color GROUP BY l.card_code HAVING count(DISTINCT c.card_code)>=13) q;
  IF coalesce(cardinality(eligible),0)=0 THEN RAISE EXCEPTION 'Catalogo insufficiente'; END IF;
 END IF;
 IF p_count>0 THEN
  IF s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Pairing gia salvati'; END IF;
  IF greatest(coalesce(jsonb_array_length(s.roster),0),(SELECT count(*) FROM public.rr_test_guests WHERE event_id=p_event)+(SELECT count(*) FROM public.event_registrations WHERE tournament_id=p_event))+p_count>128 THEN RAISE EXCEPTION 'Limite test 128'; END IF;
  FOR i IN 1..p_count LOOP
   tag:='DEMO-'||substr(gen_random_uuid()::text,1,8);
   code:=eligible[1+floor(random()*cardinality(eligible))::integer];
   picked:=public.rr_demo_deck(code,'Demo - '||code);
   PERFORM public.rr_test_guest_edit(p_event,'save',NULL,'BOT '||tag,tag,code,picked->'cards');
  END LOOP;
  RETURN;
 END IF;
 FOR g IN SELECT * FROM public.rr_test_guests WHERE event_id=p_event AND (p_guest IS NULL OR id=p_guest) LOOP
  opts:=g.deck_options;
  IF jsonb_array_length(opts)=0 AND p_choice IS NULL THEN
   opts:=jsonb_build_array(g.deck_snapshot);
   FOR code IN SELECT x FROM unnest(eligible) x WHERE x<>g.deck_snapshot->>'leader' ORDER BY random() LIMIT 3 LOOP
    opts:=opts||jsonb_build_array(public.rr_demo_deck(code,'Demo - '||code));
   END LOOP;
  END IF;
  picked:=g.deck_snapshot;
  IF p_choice IS NOT NULL THEN SELECT x INTO picked FROM jsonb_array_elements(opts) x WHERE x->>'id'=p_choice::text; IF NOT FOUND THEN RAISE EXCEPTION 'Mazzo non trovato'; END IF; END IF;
  UPDATE public.rr_test_guests SET deck_options=opts,deck_snapshot=picked WHERE event_id=p_event AND id=g.id;
 END LOOP;
 UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event;
END $function$
;

COMMIT;
