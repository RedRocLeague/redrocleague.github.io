BEGIN;
CREATE OR REPLACE FUNCTION public.rr_demo_deck(p_leader text,p_name text) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE cards jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_object('card_code',card_code,'quantity',CASE WHEN rn=13 THEN 2 ELSE 4 END) ORDER BY rn) INTO cards FROM (SELECT c.card_code,row_number() OVER(ORDER BY random()) rn FROM public.cards c JOIN public.cards l ON l.card_code=p_leader WHERE lower(c.category) IN ('character','event','stage') AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(c.colors)) x JOIN jsonb_array_elements_text(to_jsonb(l.colors)) y ON lower(x.value)=lower(y.value)) ORDER BY rn LIMIT 13) a;
 IF jsonb_array_length(cards) IS DISTINCT FROM 13 THEN RAISE EXCEPTION 'Catalogo insufficiente per %',p_leader; END IF;
 RETURN jsonb_build_object('id',gen_random_uuid(),'name',p_name,'leader',p_leader,'cards',cards,'updated_at',now());
END $$;

CREATE OR REPLACE FUNCTION public.rr_test_guest_edit(p_event uuid, p_action text, p_id uuid DEFAULT NULL::uuid, p_name text DEFAULT NULL::text, p_bandai text DEFAULT NULL::text, p_leader text DEFAULT NULL::text, p_cards jsonb DEFAULT NULL::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.rr_test_live%ROWTYPE; g record; gid uuid; deck jsonb; picked text; i integer; total integer; n integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND status IN ('registration','registration_closed','ongoing') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF FOUND AND (s.closed<>0 OR s.rounds<>'{}'::jsonb) THEN RAISE EXCEPTION 'Modifica partecipanti consentita prima dei pairing'; END IF;
 IF p_action='delete' THEN
  DELETE FROM public.rr_test_guests WHERE event_id=p_event AND id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partecipante non trovato'; END IF;
  UPDATE public.rr_test_live SET roster=(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM jsonb_array_elements(coalesce(s.roster,'[]'::jsonb)) x WHERE x->>'id'<>p_id::text),version=version+1 WHERE event_id=p_event;
  RETURN;
 END IF;
 IF p_action NOT IN ('seed','save') THEN RAISE EXCEPTION 'Azione sconosciuta'; END IF;
 FOR i IN 1..CASE WHEN p_action='seed' THEN 7 ELSE 1 END LOOP
  IF p_action='seed' THEN
   p_name:=(ARRAY['Maro ┬À Mario Rossi','Luk3 ┬À Luca Bianchi','Andrex ┬À Andrea Verdi','SimoN ┬À Simone Neri','Dado ┬À Davide Gallo','MatF ┬À Matteo Fabbri','Ricky ┬À Riccardo Costa'])[i];
   p_bandai:='TEST-'||i; p_id:=NULL; p_cards:=NULL;
   IF EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event AND bandai_id=p_bandai) THEN CONTINUE; END IF;
   SELECT card_code INTO p_leader FROM public.cards c WHERE lower(category)='leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL AND (SELECT count(*) FROM jsonb_array_elements_text(to_jsonb(c.colors)))=CASE WHEN i IN (1,3,5,7) THEN 2 ELSE 1 END ORDER BY md5(card_code||((i+1)/2)::text) LIMIT 1;
  END IF;
  IF coalesce(trim(p_name),'')='' OR coalesce(trim(p_bandai),'')='' OR length(p_name)>100 OR length(p_bandai)>50 THEN RAISE EXCEPTION 'Nome o ID non valido'; END IF;
  IF EXISTS(SELECT 1 FROM public.event_registrations WHERE tournament_id=p_event AND bandai_id=p_bandai) THEN RAISE EXCEPTION 'Bandai ID gi├á presente'; END IF;
  SELECT card_code INTO picked FROM public.cards WHERE card_code=p_leader AND lower(category)='leader';
  IF NOT FOUND THEN RAISE EXCEPTION 'Leader non valido: %',p_leader; END IF;
  IF p_cards IS NULL THEN
   SELECT jsonb_agg(jsonb_build_object('card_code',card_code,'quantity',CASE WHEN rn=13 THEN 2 ELSE 4 END) ORDER BY rn) INTO p_cards FROM (SELECT c.card_code,row_number() OVER(ORDER BY md5(c.card_code||p_leader)) rn FROM public.cards c JOIN public.cards l ON l.card_code=p_leader WHERE lower(c.category) IN ('character','event','stage') AND coalesce(c.deck_copy_limit,4)>=4 AND coalesce(c.image_storage_path,c.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(c.colors)) x JOIN jsonb_array_elements_text(to_jsonb(l.colors)) y ON lower(x.value)=lower(y.value)) ORDER BY rn LIMIT 13) a;
  END IF;
  IF jsonb_typeof(p_cards) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Mazzo non valido'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_cards) x LEFT JOIN public.cards c ON c.card_code=x->>'card_code' WHERE c.card_code IS NULL OR lower(c.category) NOT IN ('character','event','stage') OR coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$') THEN RAISE EXCEPTION 'Carte o quantit├á non valide'; END IF;
  SELECT sum((x->>'quantity')::integer),count(DISTINCT x->>'card_code') INTO total,n FROM jsonb_array_elements(p_cards) x;
  IF total IS DISTINCT FROM 50 OR n<>jsonb_array_length(p_cards) THEN RAISE EXCEPTION 'Servono 50 carte senza codici duplicati'; END IF;
  gid:=coalesce(p_id,gen_random_uuid());
  IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event AND id=p_id) THEN RAISE EXCEPTION 'Partecipante non trovato'; END IF;
  deck:=jsonb_build_object('id',gid,'name','Demo ┬À '||p_name,'leader',p_leader,'cards',p_cards,'updated_at',now());
  INSERT INTO public.rr_test_guests(event_id,id,name,bandai_id,deck_snapshot) VALUES(p_event,gid,p_name,p_bandai,deck) ON CONFLICT(event_id,id) DO UPDATE SET name=excluded.name,bandai_id=excluded.bandai_id,deck_snapshot=excluded.deck_snapshot;
  SELECT coalesce(jsonb_agg(x),'[]'::jsonb) INTO s.roster FROM jsonb_array_elements(coalesce(s.roster,'[]'::jsonb)) x WHERE x->>'id'<>gid::text;
  s.roster:=s.roster||jsonb_build_array(jsonb_build_object('id',gid,'name',p_name));
 END LOOP;
 UPDATE public.rr_test_live SET roster=s.roster,version=version+1 WHERE event_id=p_event;
END $function$
;
CREATE OR REPLACE FUNCTION public.rr_demo_manage(p_event uuid, p_count integer, p_guest uuid, p_choice uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.rr_test_live%ROWTYPE; g public.rr_test_guests%ROWTYPE; i integer; tag text; code text; opts jsonb; picked jsonb;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 PERFORM 1 FROM public.tournaments WHERE id=p_event AND status IN ('registration','registration_closed','ongoing') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF FOUND AND (s.closed<>0 OR s.rounds<>'{}'::jsonb) THEN RAISE EXCEPTION 'Pairing gia salvati'; END IF;
 IF p_count IS NULL OR p_count NOT IN (0,1,3,7,15) THEN RAISE EXCEPTION 'Quantit├á non valida'; END IF;
 IF p_count>0 THEN
  IF s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Pairing gi├á salvati'; END IF;
  IF greatest(coalesce(jsonb_array_length(s.roster),0),(SELECT count(*) FROM public.rr_test_guests WHERE event_id=p_event)+(SELECT count(*) FROM public.event_registrations WHERE tournament_id=p_event))+p_count>128 THEN RAISE EXCEPTION 'Limite test 128'; END IF;
  FOR i IN 1..p_count LOOP
   tag:='DEMO-'||substr(gen_random_uuid()::text,1,8);
   SELECT card_code INTO code FROM public.cards WHERE lower(category)='leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL AND (SELECT count(*) FROM public.cards cc WHERE lower(cc.category) IN ('character','event','stage') AND coalesce(cc.deck_copy_limit,4)>=4 AND coalesce(cc.image_storage_path,cc.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(cc.colors)) x JOIN jsonb_array_elements_text(to_jsonb(public.cards.colors)) y ON lower(x.value)=lower(y.value)))>=13 ORDER BY random() LIMIT 1;
   picked:=public.rr_demo_deck(code,'Demo ┬À '||code);
   PERFORM public.rr_test_guest_edit(p_event,'save',NULL,'BOT '||tag,tag,code,picked->'cards');
  END LOOP;
 END IF;
 FOR g IN SELECT * FROM public.rr_test_guests WHERE event_id=p_event AND (p_guest IS NULL OR id=p_guest) LOOP
  opts:=g.deck_options;
  IF jsonb_array_length(opts)=0 THEN
   opts:=jsonb_build_array(g.deck_snapshot);
   FOR code IN SELECT card_code FROM public.cards WHERE lower(category)='leader' AND card_code<>g.deck_snapshot->>'leader' AND coalesce(image_storage_path,thumbnail_storage_path) IS NOT NULL AND (SELECT count(*) FROM public.cards cc WHERE lower(cc.category) IN ('character','event','stage') AND coalesce(cc.deck_copy_limit,4)>=4 AND coalesce(cc.image_storage_path,cc.thumbnail_storage_path) IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements_text(to_jsonb(cc.colors)) x JOIN jsonb_array_elements_text(to_jsonb(public.cards.colors)) y ON lower(x.value)=lower(y.value)))>=13 ORDER BY random() LIMIT 3 LOOP
    opts:=opts||jsonb_build_array(public.rr_demo_deck(code,'Demo ┬À '||code));
   END LOOP;
  END IF;
  picked:=g.deck_snapshot;
  IF p_choice IS NOT NULL THEN SELECT x INTO picked FROM jsonb_array_elements(opts) x WHERE x->>'id'=p_choice::text; IF NOT FOUND THEN RAISE EXCEPTION 'Mazzo non trovato'; END IF; END IF;
  UPDATE public.rr_test_guests SET deck_options=opts,deck_snapshot=picked WHERE event_id=p_event AND id=g.id;
 END LOOP;
 UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event;
END $function$
;
CREATE OR REPLACE FUNCTION public.rr_test_live_action(p_event uuid, p_action text, p_round integer, p_rows jsonb, p_version integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; roster jsonb; r jsonb; ids text[]; n integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo eventi test'; END IF;
 IF p_action='start' THEN
  IF ev.status NOT IN ('registration','registration_closed') THEN RAISE EXCEPTION 'Stato non valido'; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(d.nickname,e.bandai_id)) ORDER BY e.user_id) INTO roster FROM public.event_registrations e LEFT JOIN public.player_details d ON d.user_id=e.user_id WHERE e.tournament_id=p_event AND e.confirmed AND e.deck_snapshot IS NOT NULL;
  roster:=coalesce(roster,'[]'::jsonb)||coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name)) FROM public.rr_test_guests WHERE event_id=p_event),'[]'::jsonb);
  IF jsonb_array_length(roster)=0 THEN RAISE EXCEPTION 'Nessun partecipante confermato'; END IF;
  UPDATE public.event_registrations SET confirmed=false WHERE tournament_id=p_event AND deck_snapshot IS NULL;
  INSERT INTO public.rr_test_live(event_id,roster) VALUES(p_event,roster);
  UPDATE public.tournaments SET status='ongoing',registration_closed_at=coalesce(registration_closed_at,now()),tournament_started_at=now() WHERE id=p_event;
  RETURN;
 END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status<>'ongoing' OR s.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Evento non modificabile o dati cambiati: aggiorna'; END IF;
 IF p_action='finish' THEN
  IF ev.tournament_type<>'test' AND EXISTS (SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event) THEN RAISE EXCEPTION 'Rimuovi i partecipanti fittizi prima di concludere un evento ufficiale'; END IF;
  IF s.closed<1 OR s.rounds ? ((s.closed+1)::text) THEN RAISE EXCEPTION 'Chiudi il turno in corso prima di terminare'; END IF;
  UPDATE public.tournaments SET status='completed',total_rounds=s.closed,tournament_completed_at=now(),is_published=false WHERE id=p_event;
  UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event;
  RETURN;
 END IF;
 IF s.mode IS NULL THEN RAISE EXCEPTION 'Configura prima il torneo'; END IF;
 IF p_action='close' AND NOT s.rounds ? p_round::text THEN RAISE EXCEPTION 'Conferma prima i pairing'; END IF;
 IF s.rounds ? p_round::text AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s.rounds->p_round::text) y WHERE x->>'table'=y->>'table' AND x->>'a'=y->>'a' AND coalesce(x->>'b','')=coalesce(y->>'b',''))) THEN RAISE EXCEPTION 'Pairing confermati non modificabili'; END IF;
 IF p_round NOT BETWEEN 1 AND s.planned_rounds OR p_round<>s.closed+1 THEN RAISE EXCEPTION 'Turno non modificabile'; END IF;
 IF p_action NOT IN ('save','close') OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows)<1 THEN RAISE EXCEPTION 'Pairing mancanti'; END IF;
 ids:=ARRAY[]::text[];
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  IF coalesce(r->>'table','') !~ '^[1-9][0-9]{0,3}$' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=r->>'a') THEN RAISE EXCEPTION 'Tavolo o giocatore non valido'; END IF;
  IF r->>'a'=ANY(ids) THEN RAISE EXCEPTION 'Giocatore duplicato'; END IF;
  ids:=array_append(ids,r->>'a');
  IF coalesce(r->>'b','')<>'' THEN
   IF r->>'b'=ANY(ids) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=r->>'b') OR coalesce(r->>'result','') NOT IN ('','a','b') THEN RAISE EXCEPTION 'Avversario o risultato non valido'; END IF;
   ids:=array_append(ids,r->>'b');
  ELSIF coalesce(r->>'result','')<>'bye' THEN RAISE EXCEPTION 'BYE non valido'; END IF;
  IF p_action='close' AND coalesce(r->>'result','')='' THEN RAISE EXCEPTION 'Risultati mancanti'; END IF;
 END LOOP;
 SELECT count(DISTINCT x->>'table') INTO n FROM jsonb_array_elements(p_rows) x;
 IF n<>jsonb_array_length(p_rows) OR cardinality(ids)<>jsonb_array_length(s.roster) THEN RAISE EXCEPTION 'Tavoli duplicati o partecipanti mancanti'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(p_rows) x WHERE x->>'result'='bye')>1 THEN RAISE EXCEPTION 'Troppi BYE'; END IF;
 UPDATE public.rr_test_live SET rounds=jsonb_set(rounds,ARRAY[p_round::text],p_rows,true),closed=CASE WHEN p_action='close' THEN p_round ELSE closed END,version=version+1 WHERE event_id=p_event;
END $function$
;
CREATE OR REPLACE FUNCTION public.rr_test_live_read(p_event uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.rr_test_live%ROWTYPE; st text; visible_rounds jsonb;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT status INTO st FROM public.tournaments WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo eventi test'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event;
 visible_rounds:=coalesce(s.rounds,'{}'::jsonb);
 IF private.is_admin() IS DISTINCT FROM true AND visible_rounds ? ((coalesce(s.closed,0)+1)::text) THEN
  visible_rounds:=jsonb_set(visible_rounds,ARRAY[(coalesce(s.closed,0)+1)::text],(SELECT jsonb_agg(x - 'result') FROM jsonb_array_elements(visible_rounds->((coalesce(s.closed,0)+1)::text)) x));
 END IF;
 RETURN jsonb_build_object('status',st,'roster',coalesce(s.roster,CASE WHEN private.is_admin() AND st IN ('registration','registration_closed') THEN (SELECT jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(d.nickname,e.bandai_id))) FROM public.event_registrations e LEFT JOIN public.player_details d ON d.user_id=e.user_id WHERE e.tournament_id=p_event AND e.confirmed AND e.deck_snapshot IS NOT NULL) END,'[]'::jsonb)||CASE WHEN st IN ('registration','registration_closed') THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name)) FROM public.rr_test_guests WHERE event_id=p_event),'[]'::jsonb) ELSE '[]'::jsonb END,'rounds',visible_rounds,'closed',coalesce(s.closed,0),'version',coalesce(s.version,0),'me',auth.uid(),'mode',s.mode,'planned_rounds',coalesce(s.planned_rounds,6),'links',(SELECT jsonb_build_object('bandai_url',bandai_url,'youtube_live_url',youtube_live_url,'twitch_live_url',twitch_live_url,'youtube_url',youtube_url) FROM public.tournaments WHERE id=p_event));
END $function$
;
CREATE OR REPLACE FUNCTION private.rr_guard_demo_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.tournament_type IS DISTINCT FROM 'test' AND (NEW.status='completed' OR NEW.is_published) AND EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=NEW.id) THEN RAISE EXCEPTION 'Evento con bot: reset e rimozione obbligatori'; END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS rr_guard_demo_completion ON public.tournaments;
CREATE TRIGGER rr_guard_demo_completion BEFORE UPDATE ON public.tournaments FOR EACH ROW EXECUTE FUNCTION private.rr_guard_demo_completion();
CREATE OR REPLACE FUNCTION public.rr_demo_clear(p_event uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status NOT IN ('registration','registration_closed','ongoing') THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF FOUND AND (s.closed<>0 OR s.rounds<>'{}'::jsonb) THEN RAISE EXCEPTION 'Prima esegui Reset torneo'; END IF;
 UPDATE public.rr_test_live SET roster=coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(s.roster) x WHERE NOT EXISTS(SELECT 1 FROM public.rr_test_guests g WHERE g.event_id=p_event AND g.id::text=x->>'id')),'[]'::jsonb),version=version+1 WHERE event_id=p_event;
 DELETE FROM public.rr_test_guests WHERE event_id=p_event;
END; $$;
REVOKE ALL ON FUNCTION public.rr_demo_clear(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_demo_clear(uuid) TO authenticated;

COMMIT;
