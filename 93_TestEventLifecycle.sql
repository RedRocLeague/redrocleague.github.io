BEGIN;
CREATE OR REPLACE FUNCTION public.rr_test_event_lifecycle(p_event uuid,p_reset boolean,p_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF p_reset IS NULL THEN RAISE EXCEPTION 'Operazione non valida'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL FOR UPDATE;
 IF NOT FOUND OR ev.status NOT IN ('ongoing','completed') THEN RAISE EXCEPTION 'Solo tornei di test in corso o conclusi'; END IF;
 IF NOT p_reset AND ev.status<>'completed' THEN RAISE EXCEPTION 'Evento non concluso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR s.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Dati cambiati: aggiorna'; END IF;
 UPDATE public.rr_test_live SET rounds=CASE WHEN p_reset THEN '{}'::jsonb ELSE rounds END,closed=CASE WHEN p_reset THEN 0 ELSE closed END,version=version+1 WHERE event_id=p_event;
 UPDATE public.tournaments SET status='ongoing',total_rounds=6,tournament_completed_at=NULL,is_published=false WHERE id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_test_event_lifecycle(uuid,boolean,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_test_event_lifecycle(uuid,boolean,integer) TO authenticated;
COMMIT;
