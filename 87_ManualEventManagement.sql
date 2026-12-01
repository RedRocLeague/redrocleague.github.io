BEGIN;
ALTER TABLE public.rr_test_guests ADD COLUMN IF NOT EXISTS deck_options jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE TABLE IF NOT EXISTS public.rr_event_deck_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,user_id uuid NOT NULL,changed_by uuid NOT NULL,old_deck jsonb,new_deck jsonb NOT NULL,changed_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.rr_event_deck_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_event_deck_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.rr_event_deck_audit TO authenticated;
DROP POLICY IF EXISTS rr_event_deck_audit_admin ON public.rr_event_deck_audit;
CREATE POLICY rr_event_deck_audit_admin ON public.rr_event_deck_audit FOR SELECT TO authenticated USING(private.is_admin());
CREATE OR REPLACE FUNCTION public.rr_admin_event_choices(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tournaments WHERE id=p_event) THEN RAISE EXCEPTION 'Evento non trovato'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.user_id,'name',concat_ws(' · ',d.nickname,concat_ws(' ',d.first_name,d.last_name)),'registered',EXISTS(SELECT 1 FROM public.event_registrations r WHERE r.tournament_id=p_event AND r.user_id=d.user_id)) ORDER BY d.nickname) FROM public.player_details d WHERE nullif(trim(d.bandai_id),'') IS NOT NULL),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.rr_admin_deck_choices(p_event uuid,p_user uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tournaments WHERE id=p_event AND status IN ('scheduled','registration','registration_closed','ongoing')) THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'leader',d.leader_code) ORDER BY d.updated_at DESC) FROM public.saved_decks d WHERE d.user_id=p_user),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.rr_admin_event_assign(p_event uuid,p_user uuid,p_deck uuid,p_manual jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; p public.player_details%ROWTYPE; d public.saved_decks%ROWTYPE; s public.rr_test_live%ROWTYPE; snap jsonb; old jsonb; exists_reg boolean; total integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status NOT IN ('scheduled','registration','registration_closed','ongoing') THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 SELECT * INTO p FROM public.player_details WHERE user_id=p_user;
 IF NOT FOUND OR nullif(trim(p.bandai_id),'') IS NULL THEN RAISE EXCEPTION 'Profilo Bandai mancante'; END IF;
 SELECT deck_snapshot INTO old FROM public.event_registrations WHERE tournament_id=p_event AND user_id=p_user; exists_reg:=FOUND;
 IF ev.status='ongoing' THEN
  IF ev.tournament_type<>'test' THEN RAISE EXCEPTION 'Modifica live eventi reali non ancora supportata'; END IF;
  SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lobby non trovata'; END IF;
  IF NOT exists_reg AND (s.closed<>0 OR s.rounds<>'{}'::jsonb) THEN RAISE EXCEPTION 'Non puoi aggiungere giocatori dopo i pairing'; END IF;
 END IF;
 IF p_deck IS NOT NULL THEN
  SELECT * INTO d FROM public.saved_decks WHERE id=p_deck AND user_id=p_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Mazzo non trovato'; END IF;
  snap:=jsonb_build_object('id',d.id,'name',d.name,'leader',d.leader_code,'leader_printing_id',d.leader_printing_id,'cards',d.cards,'format',d.format,'updated_at',d.updated_at);
 ELSE snap:=p_manual||jsonb_build_object('id',gen_random_uuid(),'updated_at',now()); END IF;
 IF snap IS NULL OR jsonb_typeof(snap->'cards') IS DISTINCT FROM 'array' OR nullif(trim(snap->>'name'),'') IS NULL OR NOT EXISTS(SELECT 1 FROM public.cards WHERE card_code=snap->>'leader' AND lower(category)='leader') THEN RAISE EXCEPTION 'Mazzo o Leader non valido'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'cards') x LEFT JOIN public.cards c ON c.card_code=x->>'card_code' WHERE c.card_code IS NULL OR lower(c.category) NOT IN ('character','event','stage') OR coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$') THEN RAISE EXCEPTION 'Carte non valide'; END IF;
 SELECT sum((x->>'quantity')::integer) INTO total FROM jsonb_array_elements(snap->'cards') x;
 IF total IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Servono 50 carte'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'cards') x GROUP BY x->>'card_code' HAVING count(*)>1) THEN RAISE EXCEPTION 'Codici duplicati'; END IF;
 INSERT INTO public.event_registrations(tournament_id,user_id,bandai_id,deck_snapshot,confirmed) VALUES(p_event,p_user,p.bandai_id,snap,false) ON CONFLICT(tournament_id,user_id) DO UPDATE SET deck_snapshot=excluded.deck_snapshot,submitted_at=now();
 IF ev.status='ongoing' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=p_user::text) THEN
  IF s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Partecipante non in lobby'; END IF;
  UPDATE public.event_registrations SET confirmed=true WHERE tournament_id=p_event AND user_id=p_user;
  UPDATE public.rr_test_live SET roster=roster||jsonb_build_array(jsonb_build_object('id',p_user,'name',p.nickname)),version=version+1 WHERE event_id=p_event;
 ELSIF ev.status='ongoing' THEN UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event; END IF;
 INSERT INTO public.rr_event_deck_audit(tournament_id,user_id,changed_by,old_deck,new_deck) VALUES(p_event,p_user,auth.uid(),old,snap);
END $$;
CREATE OR REPLACE FUNCTION public.rr_demo_deck(p_leader text,p_name text) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE cards jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_object('card_code',card_code,'quantity',CASE WHEN rn=13 THEN 2 ELSE 4 END) ORDER BY rn) INTO cards FROM (SELECT c.card_code,row_number() OVER(ORDER BY md5(c.card_code||p_leader)) rn FROM public.cards c JOIN public.cards l ON l.card_code=p_leader WHERE lower(c.category) IN ('character','event','stage') AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(c.colors)) x JOIN jsonb_array_elements_text(to_jsonb(l.colors)) y ON lower(x.value)=lower(y.value)) ORDER BY rn LIMIT 13) a;
 IF jsonb_array_length(cards) IS DISTINCT FROM 13 THEN RAISE EXCEPTION 'Catalogo insufficiente per %',p_leader; END IF;
 RETURN jsonb_build_object('id',gen_random_uuid(),'name',p_name,'leader',p_leader,'cards',cards,'updated_at',now());
END $$;
CREATE OR REPLACE FUNCTION public.rr_demo_manage(p_event uuid,p_count integer,p_guest uuid,p_choice uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.rr_test_live%ROWTYPE; g public.rr_test_guests%ROWTYPE; i integer; tag text; code text; opts jsonb; picked jsonb;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL AND status='ongoing' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lobby non trovata'; END IF;
 IF p_count NOT IN (0,3,7,15) THEN RAISE EXCEPTION 'Quantità non valida'; END IF;
 IF p_count>0 THEN
  IF s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Pairing già salvati'; END IF;
  IF jsonb_array_length(s.roster)+p_count>128 THEN RAISE EXCEPTION 'Limite test 128'; END IF;
  FOR i IN 1..p_count LOOP
   tag:='DEMO-'||substr(gen_random_uuid()::text,1,8);
   SELECT card_code INTO code FROM public.cards WHERE lower(category)='leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL ORDER BY random() LIMIT 1;
   picked:=public.rr_demo_deck(code,'Demo · '||code);
   PERFORM public.rr_test_guest_edit(p_event,'save',NULL,'Player '||tag,tag,code,picked->'cards');
  END LOOP;
 END IF;
 FOR g IN SELECT * FROM public.rr_test_guests WHERE event_id=p_event AND (p_guest IS NULL OR id=p_guest) LOOP
  opts:=g.deck_options;
  IF jsonb_array_length(opts)=0 THEN
   opts:=jsonb_build_array(g.deck_snapshot);
   FOR code IN SELECT card_code FROM public.cards WHERE lower(category)='leader' AND card_code<>g.deck_snapshot->>'leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL ORDER BY random() LIMIT 3 LOOP
    opts:=opts||jsonb_build_array(public.rr_demo_deck(code,'Demo · '||code));
   END LOOP;
  END IF;
  picked:=g.deck_snapshot;
  IF p_choice IS NOT NULL THEN SELECT x INTO picked FROM jsonb_array_elements(opts) x WHERE x->>'id'=p_choice::text; IF NOT FOUND THEN RAISE EXCEPTION 'Mazzo non trovato'; END IF; END IF;
  UPDATE public.rr_test_guests SET deck_options=opts,deck_snapshot=picked WHERE event_id=p_event AND id=g.id;
 END LOOP;
 UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_admin_event_choices(uuid),public.rr_admin_deck_choices(uuid,uuid),public.rr_admin_event_assign(uuid,uuid,uuid,jsonb),public.rr_demo_deck(text,text),public.rr_demo_manage(uuid,integer,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rr_admin_event_choices(uuid),public.rr_admin_deck_choices(uuid,uuid),public.rr_admin_event_assign(uuid,uuid,uuid,jsonb),public.rr_demo_manage(uuid,integer,uuid,uuid) TO authenticated;
COMMIT;
