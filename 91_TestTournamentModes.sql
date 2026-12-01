BEGIN;
ALTER TABLE public.rr_test_live ADD COLUMN IF NOT EXISTS mode text CHECK (mode IN ('internal','bandai'));
CREATE OR REPLACE FUNCTION public.rr_test_live_read(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.rr_test_live%ROWTYPE; st text; visible_rounds jsonb;
BEGIN
 IF auth.uid() IS NULL OR (private.is_admin() IS DISTINCT FROM true AND NOT EXISTS(SELECT 1 FROM public.event_registrations WHERE tournament_id=p_event AND user_id=auth.uid() AND confirmed)) THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT status INTO st FROM public.tournaments WHERE id=p_event AND tournament_type='test';
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo eventi test'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event;
 visible_rounds:=coalesce(s.rounds,'{}'::jsonb);
 IF private.is_admin() IS DISTINCT FROM true AND visible_rounds ? ((coalesce(s.closed,0)+1)::text) THEN
  visible_rounds:=jsonb_set(visible_rounds,ARRAY[(coalesce(s.closed,0)+1)::text],(SELECT jsonb_agg(x - 'result') FROM jsonb_array_elements(visible_rounds->((coalesce(s.closed,0)+1)::text)) x));
 END IF;
 RETURN jsonb_build_object('status',st,'roster',coalesce(s.roster,'[]'::jsonb),'rounds',visible_rounds,'closed',coalesce(s.closed,0),'version',coalesce(s.version,0),'me',auth.uid(),'mode',s.mode);
END $$;
CREATE OR REPLACE FUNCTION public.rr_test_live_action(p_event uuid,p_action text,p_round integer,p_rows jsonb,p_version integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; roster jsonb; r jsonb; ids text[]; n integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo eventi test'; END IF;
 IF p_action='start' THEN
  IF ev.status NOT IN ('registration','registration_closed') THEN RAISE EXCEPTION 'Stato non valido'; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(d.nickname,e.bandai_id)) ORDER BY e.user_id) INTO roster FROM public.event_registrations e LEFT JOIN public.player_details d ON d.user_id=e.user_id WHERE e.tournament_id=p_event AND e.confirmed;
  IF roster IS NULL THEN RAISE EXCEPTION 'Nessun partecipante confermato'; END IF;
  INSERT INTO public.rr_test_live(event_id,roster) VALUES(p_event,roster);
  UPDATE public.tournaments SET status='ongoing',registration_closed_at=coalesce(registration_closed_at,now()),tournament_started_at=now() WHERE id=p_event;
  RETURN;
 END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status<>'ongoing' OR s.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Evento non modificabile o dati cambiati: aggiorna'; END IF;
 IF p_action='finish' THEN
  IF s.closed<1 OR s.rounds ? ((s.closed+1)::text) THEN RAISE EXCEPTION 'Chiudi il turno in corso prima di terminare'; END IF;
  UPDATE public.tournaments SET status='completed',total_rounds=s.closed,tournament_completed_at=now(),is_published=false WHERE id=p_event;
  UPDATE public.rr_test_live SET version=version+1 WHERE event_id=p_event;
  RETURN;
 END IF;
 IF s.mode IS NULL THEN RAISE EXCEPTION 'Configura prima il torneo'; END IF;
 IF p_action='close' AND NOT s.rounds ? p_round::text THEN RAISE EXCEPTION 'Conferma prima i pairing'; END IF;
 IF s.rounds ? p_round::text AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(s.rounds->p_round::text) y WHERE x->>'table'=y->>'table' AND x->>'a'=y->>'a' AND coalesce(x->>'b','')=coalesce(y->>'b',''))) THEN RAISE EXCEPTION 'Pairing confermati non modificabili'; END IF;
 IF p_round NOT BETWEEN 1 AND 6 OR p_round<>s.closed+1 THEN RAISE EXCEPTION 'Turno non modificabile'; END IF;
 IF p_action NOT IN ('save','close') OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows)<1 THEN RAISE EXCEPTION 'Pairing mancanti'; END IF;
 ids:=ARRAY[]::text[];
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  IF coalesce(r->>'table','') !~ '^[1-9][0-9]{0,3}$' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=r->>'a') THEN RAISE EXCEPTION 'Tavolo o giocatore non valido'; END IF;
  IF r->>'a'=ANY(ids) THEN RAISE EXCEPTION 'Giocatore duplicato'; END IF;
  ids:=array_append(ids,r->>'a');
  IF coalesce(r->>'b','')<>'' THEN
   IF r->>'b'=ANY(ids) OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=r->>'b') OR coalesce(r->>'result','') NOT IN ('','a','b','draw') THEN RAISE EXCEPTION 'Avversario o risultato non valido'; END IF;
   ids:=array_append(ids,r->>'b');
  ELSIF coalesce(r->>'result','')<>'bye' THEN RAISE EXCEPTION 'BYE non valido'; END IF;
  IF p_action='close' AND coalesce(r->>'result','')='' THEN RAISE EXCEPTION 'Risultati mancanti'; END IF;
 END LOOP;
 SELECT count(DISTINCT x->>'table') INTO n FROM jsonb_array_elements(p_rows) x;
 IF n<>jsonb_array_length(p_rows) OR cardinality(ids)<>jsonb_array_length(s.roster) THEN RAISE EXCEPTION 'Tavoli duplicati o partecipanti mancanti'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(p_rows) x WHERE x->>'result'='bye')>1 THEN RAISE EXCEPTION 'Troppi BYE'; END IF;
 UPDATE public.rr_test_live SET rounds=jsonb_set(rounds,ARRAY[p_round::text],p_rows,true),closed=CASE WHEN p_action='close' THEN p_round ELSE closed END,version=version+1 WHERE event_id=p_event;
END $$;
CREATE OR REPLACE FUNCTION public.rr_test_configure(p_event uuid,p_mode text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true OR p_mode NOT IN ('internal','bandai') OR p_mode IS NULL THEN RAISE EXCEPTION 'Accesso negato o modalità non valida'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solo eventi test'; END IF;
 IF ev.status IN ('registration','registration_closed') THEN PERFORM public.rr_test_live_action(p_event,'start',0,'[]'::jsonb,0); ELSIF ev.status<>'ongoing' THEN RAISE EXCEPTION 'Stato non valido'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR s.rounds<>'{}'::jsonb OR s.closed<>0 THEN RAISE EXCEPTION 'Pairing già confermati'; END IF;
 UPDATE public.rr_test_live SET mode=p_mode,version=version+1 WHERE event_id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_test_configure(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_test_configure(uuid,text) TO authenticated;
COMMIT;
