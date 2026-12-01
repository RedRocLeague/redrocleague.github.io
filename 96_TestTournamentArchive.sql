BEGIN;
-- Read-only archive: no membership numbers, email addresses, other saved decks or draft results exposed.
CREATE OR REPLACE FUNCTION public.rr_completed_test_events() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'date',t.tournament_date,'venue',t.venue_name,'players',jsonb_array_length(s.roster),'closed',s.closed) ORDER BY t.tournament_date DESC) FROM public.tournaments t JOIN public.rr_test_live s ON s.event_id=t.id WHERE t.tournament_type='test' AND t.week_id IS NULL AND t.status='completed' AND s.closed>0),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.rr_completed_test_report(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.rr_test_live%ROWTYPE; ev public.tournaments%ROWTYPE; decks jsonb; safe_rounds jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND tournament_type='test' AND week_id IS NULL AND status='completed' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Report disponibile solo a torneo concluso'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR SHARE;
 IF NOT FOUND OR s.closed<1 THEN RAISE EXCEPTION 'Report non disponibile'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',d.id,'bandai_id','','confirmed',true,'deck_snapshot',d.deck)), '[]'::jsonb) INTO decks FROM (
 SELECT e.user_id::text id,e.deck_snapshot deck FROM public.event_registrations e WHERE e.tournament_id=p_event AND e.confirmed
 UNION ALL SELECT g.id::text,g.deck_snapshot FROM public.rr_test_guests g WHERE g.event_id=p_event
 ) d WHERE d.deck IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) r WHERE r->>'id'=d.id);
 SELECT coalesce(jsonb_object_agg(key,value),'{}'::jsonb) INTO safe_rounds FROM jsonb_each(s.rounds) WHERE key::integer BETWEEN 1 AND s.closed;
 RETURN jsonb_build_object('id',ev.id,'name',ev.name,'date',ev.tournament_date,'venue',ev.venue_name,'roster',s.roster,'rounds',safe_rounds,'closed',s.closed,'mode',s.mode,'decks',decks,'canExport',coalesce(private.is_admin(),false));
END $$;
REVOKE ALL ON FUNCTION public.rr_completed_test_events(),public.rr_completed_test_report(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_completed_test_events(),public.rr_completed_test_report(uuid) TO authenticated;
COMMIT;
