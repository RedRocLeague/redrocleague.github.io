BEGIN;
CREATE OR REPLACE FUNCTION public.rr_admin_delete_event(p_event uuid,p_expected_status text,p_confirmation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Evento non trovato'; END IF;
 IF ev.status IS DISTINCT FROM p_expected_status THEN RAISE EXCEPTION 'Stato evento cambiato: aggiorna e riprova'; END IF;
 IF p_confirmation IS DISTINCT FROM 'ELIMINA' THEN RAISE EXCEPTION 'Conferma non valida'; END IF;
 DELETE FROM public.event_registrations WHERE tournament_id=p_event;
 DELETE FROM public.matches WHERE tournament_id=p_event;
 DELETE FROM public.results WHERE tournament_id=p_event;
 DELETE FROM public.decklists WHERE tournament_id=p_event;
 DELETE FROM public.tournaments WHERE id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_admin_delete_event(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_admin_delete_event(uuid,text,text) TO authenticated;
COMMIT;
