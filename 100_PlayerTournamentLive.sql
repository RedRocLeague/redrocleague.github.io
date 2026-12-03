BEGIN;
CREATE OR REPLACE FUNCTION public.rr_player_live(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; r public.event_registrations%ROWTYPE; roster jsonb; rounds jsonb; uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO r FROM public.event_registrations WHERE tournament_id=p_event AND user_id=uid;
 IF NOT FOUND THEN RAISE EXCEPTION 'Iscrizione richiesta'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event;
 IF NOT FOUND THEN RAISE EXCEPTION 'Evento non disponibile'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event;
 IF ev.status IN ('ongoing','completed') THEN
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','name',x->>'name')),'[]'::jsonb) INTO roster FROM jsonb_array_elements(coalesce(s.roster,'[]'::jsonb)) x;
 ELSE
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(nullif(d.nickname,''),'Player')) ORDER BY e.user_id),'[]'::jsonb) INTO roster FROM public.event_registrations e LEFT JOIN public.player_details d ON d.user_id=e.user_id WHERE e.tournament_id=p_event;
 END IF;
 SELECT coalesce(jsonb_object_agg(k,rows),'{}'::jsonb) INTO rounds FROM (SELECT k,(SELECT coalesce(jsonb_agg(jsonb_build_object('table',x->'table','a',x->>'a','b',x->>'b','result',coalesce(x->>'result','')) ORDER BY (x->>'table')::integer),'[]'::jsonb) FROM jsonb_array_elements(v) x) rows FROM jsonb_each(coalesce(s.rounds,'{}'::jsonb)) AS j(k,v) WHERE ev.status IN ('ongoing','completed')) q;
 RETURN jsonb_build_object('status',ev.status,'roster',roster,'rounds',rounds,'closed',coalesce(s.closed,0),'mode',s.mode,'me',uid,'deck',r.deck_snapshot,'confirmed',r.confirmed);
END; $$;
REVOKE ALL ON FUNCTION public.rr_player_live(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rr_player_live(uuid) TO authenticated;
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
 RETURN jsonb_build_object('status',st,'roster',coalesce(s.roster,CASE WHEN private.is_admin() AND st IN ('registration','registration_closed') THEN (SELECT jsonb_agg(jsonb_build_object('id',e.user_id,'name',coalesce(d.nickname,e.bandai_id))) FROM public.event_registrations e LEFT JOIN public.player_details d ON d.user_id=e.user_id WHERE e.tournament_id=p_event AND e.confirmed AND e.deck_snapshot IS NOT NULL) END,'[]'::jsonb),'rounds',visible_rounds,'closed',coalesce(s.closed,0),'version',coalesce(s.version,0),'me',auth.uid(),'mode',s.mode,'planned_rounds',coalesce(s.planned_rounds,6),'links',(SELECT jsonb_build_object('bandai_url',bandai_url,'youtube_live_url',youtube_live_url,'twitch_live_url',twitch_live_url,'youtube_url',youtube_url) FROM public.tournaments WHERE id=p_event));
END $function$
;

COMMIT;
