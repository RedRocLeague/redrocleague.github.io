BEGIN;
CREATE OR REPLACE FUNCTION public.rr_intelligence_events() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'date',t.tournament_date,'venue',t.venue_name,'players',jsonb_array_length(s.roster),'closed',s.closed,'kind',t.tournament_type) ORDER BY t.tournament_date DESC) FROM public.tournaments t JOIN public.rr_test_live s ON s.event_id=t.id WHERE t.status='completed' AND t.is_published AND t.tournament_type IN ('tuesday','saturday','standalone') AND s.closed>0 AND NOT EXISTS(SELECT 1 FROM public.rr_test_guests g WHERE g.event_id=t.id)),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.rr_intelligence_report(p_event uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; s public.rr_test_live%ROWTYPE; roster jsonb; decks jsonb; rounds jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event AND status='completed' AND is_published AND tournament_type IN ('tuesday','saturday','standalone') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Report non pubblicato'; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=p_event FOR SHARE;
 IF NOT FOUND OR s.closed<1 OR EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=p_event) THEN RAISE EXCEPTION 'Report non disponibile'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r->>'id','name',coalesce(nullif(d.nickname,''),r->>'name'),'avatar',d.avatar_path)),'[]') INTO roster FROM jsonb_array_elements(s.roster) r LEFT JOIN public.player_details d ON d.user_id::text=r->>'id';
 SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',e.user_id,'bandai_id','','confirmed',true,'deck_snapshot',e.deck_snapshot)),'[]') INTO decks FROM public.event_registrations e WHERE e.tournament_id=p_event AND e.deck_snapshot IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) r WHERE r->>'id'=e.user_id::text);
 SELECT coalesce(jsonb_object_agg(k,(SELECT coalesce(jsonb_agg(jsonb_build_object('a',m->>'a','b',m->>'b','result',m->>'result','table',m->'table')),'[]') FROM jsonb_array_elements(v) m)),'{}') INTO rounds FROM jsonb_each(s.rounds) j(k,v) WHERE k::integer BETWEEN 1 AND s.closed;
 RETURN jsonb_build_object('id',ev.id,'name',ev.name,'date',ev.tournament_date,'venue',ev.venue_name,'kind',ev.tournament_type,'roster',roster,'decks',decks,'rounds',rounds,'closed',s.closed,'mode',s.mode,'canExport',private.is_admin());
END $$;
CREATE OR REPLACE FUNCTION public.rr_admin_update_profile(p_user uuid,p_first text,p_last text,p_nick text,p_bandai text,p_avatar text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_id text;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(private.is_admin(),false) THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 IF least(length(btrim(p_first)),length(btrim(p_last)),length(btrim(p_nick)),length(btrim(p_bandai)))<1 OR p_first IS NULL OR p_last IS NULL OR p_nick IS NULL OR p_bandai IS NULL THEN RAISE EXCEPTION 'Campi obbligatori'; END IF;
 SELECT bandai_id INTO old_id FROM public.player_details WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profilo inesistente'; END IF;
 IF p_avatar IS NOT NULL AND (split_part(p_avatar,'/',1)<>p_user::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='player-avatars' AND name=p_avatar)) THEN RAISE EXCEPTION 'Avatar non valido'; END IF;
 IF btrim(p_bandai)<>old_id AND (EXISTS(SELECT 1 FROM public.player_details WHERE bandai_id=btrim(p_bandai) AND user_id<>p_user) OR EXISTS(SELECT 1 FROM public.players WHERE bandai_id=btrim(p_bandai))) THEN RAISE EXCEPTION 'Bandai ID gia utilizzato'; END IF;
 IF btrim(p_bandai)<>old_id AND EXISTS(SELECT 1 FROM public.event_registrations WHERE user_id=p_user) THEN RAISE EXCEPTION 'Bandai ID con storico: richiede migrazione dedicata'; END IF;
 UPDATE public.player_details SET first_name=btrim(p_first),last_name=btrim(p_last),nickname=btrim(p_nick),bandai_id=btrim(p_bandai),avatar_path=p_avatar WHERE user_id=p_user;
 UPDATE public.players SET nickname=btrim(p_nick),bandai_id=btrim(p_bandai) WHERE bandai_id=old_id;

END $$;
DROP POLICY IF EXISTS rr_admin_upload_avatar ON storage.objects;
CREATE POLICY rr_admin_upload_avatar ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='player-avatars' AND private.is_admin());
REVOKE ALL ON FUNCTION public.rr_intelligence_events(),public.rr_intelligence_report(uuid),public.rr_admin_update_profile(uuid,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_intelligence_events(),public.rr_intelligence_report(uuid),public.rr_admin_update_profile(uuid,text,text,text,text,text) TO authenticated;
COMMIT;
