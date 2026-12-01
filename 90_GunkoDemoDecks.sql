-- Run only in Supabase SQL Editor. Isolated test event; existing decks preserved.
BEGIN;
DO $$
DECLARE ev uuid; s public.rr_test_live%ROWTYPE; lc text; lp text; deck_cards jsonb; g public.rr_test_guests%ROWTYPE; d jsonb; opts jsonb; n integer:=0; matches integer;
BEGIN
 SELECT count(*) INTO matches FROM public.tournaments WHERE name='RedRoc Test Tournament' AND tournament_type='test' AND week_id IS NULL AND status='ongoing';
 IF matches<>1 THEN RAISE EXCEPTION 'Atteso un solo RedRoc Test Tournament in corso, trovati %',matches; END IF;
 SELECT id INTO ev FROM public.tournaments WHERE name='RedRoc Test Tournament' AND tournament_type='test' AND week_id IS NULL AND status='ongoing' FOR UPDATE;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=ev FOR UPDATE;
 IF NOT FOUND OR s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Lobby assente o pairing già iniziati'; END IF;
 SELECT c.card_code,p.printing_id INTO lc,lp FROM public.cards c JOIN public.card_printings p ON p.card_code=c.card_code WHERE lower(c.category)='leader' AND lower(c.name) LIKE '%gunko%' AND NOT p.is_default AND lower(p.artwork_type)<>'standard' AND coalesce(p.image_storage_path,p.thumbnail_storage_path) IS NOT NULL ORDER BY c.card_code,p.printing_id LIMIT 1;
 IF lc IS NULL THEN RAISE EXCEPTION 'Nessun Leader Gunko ALT disponibile nel catalogo'; END IF;
 WITH candidates AS (
 SELECT c.card_code,c.cost, p.printing_id FROM public.cards c JOIN public.cards l ON l.card_code=lc LEFT JOIN LATERAL (SELECT cp.printing_id FROM public.card_printings cp WHERE cp.card_code=c.card_code AND NOT cp.is_default AND lower(cp.artwork_type)<>'standard' AND coalesce(cp.image_storage_path,cp.thumbnail_storage_path) IS NOT NULL ORDER BY cp.printing_id LIMIT 1) p ON true
 WHERE lower(c.category)='character' AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(c.colors)) x JOIN jsonb_array_elements_text(to_jsonb(l.colors)) y ON lower(x.value)=lower(y.value))
 ORDER BY (p.printing_id IS NOT NULL) DESC,md5(c.card_code||lc) LIMIT 13
 ), numbered AS (SELECT *,row_number() OVER(ORDER BY cost NULLS LAST,card_code) rn FROM candidates)
 SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('card_code',card_code,'quantity',CASE WHEN rn=13 THEN 2 ELSE 4 END,'printing_id',printing_id)) ORDER BY rn) INTO deck_cards FROM numbered;
 IF jsonb_array_length(deck_cards) IS DISTINCT FROM 13 THEN RAISE EXCEPTION 'Catalogo Character insufficiente per Gunko'; END IF;
 FOR g IN SELECT * FROM public.rr_test_guests WHERE event_id=ev FOR UPDATE LOOP
  opts:=coalesce(g.deck_options,'[]'::jsonb);
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(opts) x WHERE x->>'id'=g.deck_snapshot->>'id') THEN opts:=opts||jsonb_build_array(g.deck_snapshot); END IF;
  SELECT x INTO d FROM jsonb_array_elements(opts) x WHERE x->>'name'='Gunko ALT · Stress Test' LIMIT 1;
  d:=jsonb_build_object('id',coalesce(d->>'id',gen_random_uuid()::text),'name','Gunko ALT · Stress Test','leader',lc,'leader_printing_id',lp,'cards',deck_cards,'updated_at',now());
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO opts FROM jsonb_array_elements(opts) x WHERE x->>'name' IS DISTINCT FROM 'Gunko ALT · Stress Test';
  UPDATE public.rr_test_guests SET deck_options=opts||jsonb_build_array(d),deck_snapshot=CASE WHEN deck_snapshot->>'name'='Gunko ALT · Stress Test' THEN d ELSE deck_snapshot END WHERE id=g.id AND event_id=ev;
  n:=n+1;
 END LOOP;
 UPDATE public.rr_test_live SET version=version+1 WHERE event_id=ev;
 RAISE NOTICE 'Gunko % ALT % aggiunta a % demo. Mazzi attivi invariati.',lc,lp,n;
END $$;
SELECT g.name, x->>'leader' AS leader, x->>'leader_printing_id' AS alt_printing, (SELECT sum((c->>'quantity')::int) FROM jsonb_array_elements(x->'cards') c) AS carte FROM public.rr_test_guests g JOIN public.tournaments t ON t.id=g.event_id CROSS JOIN LATERAL jsonb_array_elements(g.deck_options) x WHERE t.name='RedRoc Test Tournament' AND t.tournament_type='test' AND t.week_id IS NULL AND t.status='ongoing' AND x->>'name'='Gunko ALT · Stress Test' ORDER BY g.name;
COMMIT;
