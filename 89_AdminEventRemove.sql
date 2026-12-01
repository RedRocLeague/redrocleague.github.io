BEGIN;
CREATE OR REPLACE FUNCTION public.rr_admin_event_remove(p_event uuid,p_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; removed integer;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status NOT IN ('scheduled','registration','registration_closed','ongoing') THEN RAISE EXCEPTION 'Evento non modificabile'; END IF;
 IF ev.status='ongoing' THEN
  IF ev.tournament_type IS DISTINCT FROM 'test' THEN RAISE EXCEPTION 'Per tornei reali in corso serve la gestione ritiri'; END IF;
  SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
  IF NOT FOUND OR s.closed<>0 OR s.rounds<>'{}'::jsonb THEN RAISE EXCEPTION 'Pairing già salvati: non cancellare il partecipante'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x WHERE x->>'id'=p_user::text) AND jsonb_array_length(s.roster)<=1 THEN RAISE EXCEPTION 'La lobby deve mantenere almeno un partecipante'; END IF;
  UPDATE public.rr_test_live SET roster=coalesce((SELECT jsonb_agg(x.value ORDER BY x.ord) FROM jsonb_array_elements(s.roster) WITH ORDINALITY x(value,ord) WHERE x.value->>'id'<>p_user::text),'[]'::jsonb),version=version+1 WHERE event_id=p_event;
 END IF;
 DELETE FROM public.event_registrations WHERE tournament_id=p_event AND user_id=p_user;
 GET DIAGNOSTICS removed=ROW_COUNT;
 IF removed=0 THEN RAISE EXCEPTION 'Iscrizione non trovata'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.rr_admin_event_remove(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_admin_event_remove(uuid,uuid) TO authenticated;
COMMIT;
