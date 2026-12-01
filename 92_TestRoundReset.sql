BEGIN;
CREATE OR REPLACE FUNCTION public.rr_test_round_reset(p_event uuid,p_round integer,p_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; kept jsonb;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF p_round IS NULL OR p_round NOT BETWEEN 1 AND 6 THEN RAISE EXCEPTION 'Turno non valido'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL FOR UPDATE;
 IF NOT FOUND OR ev.status IS DISTINCT FROM 'ongoing' THEN RAISE EXCEPTION 'Solo tornei di test in corso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR UPDATE;
 IF NOT FOUND OR s.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'Dati cambiati: aggiorna prima di resettare'; END IF;
 IF p_round>s.closed+1 THEN RAISE EXCEPTION 'Turno non ancora avviato'; END IF;
 SELECT coalesce(jsonb_object_agg(key,value),'{}'::jsonb) INTO kept FROM jsonb_each(s.rounds) WHERE key::integer<p_round;
 UPDATE public.rr_test_live SET rounds=kept,closed=least(s.closed,p_round-1),version=version+1 WHERE event_id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_test_round_reset(uuid,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_test_round_reset(uuid,integer,integer) TO authenticated;
COMMIT;
