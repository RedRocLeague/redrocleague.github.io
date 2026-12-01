BEGIN;
ALTER TABLE public.tournaments ALTER COLUMN week_id DROP NOT NULL;
ALTER TABLE public.tournaments DROP CONSTRAINT tournaments_tournament_type_check;
ALTER TABLE public.tournaments ADD CONSTRAINT tournaments_tournament_type_check CHECK (tournament_type IN ('tuesday','saturday','standalone','test'));
ALTER TABLE public.tournaments ADD CONSTRAINT rr_event_week_scope CHECK ((tournament_type IN ('tuesday','saturday') AND week_id IS NOT NULL) OR (tournament_type IN ('standalone','test') AND week_id IS NULL));
CREATE VIEW public.v_independent_events AS
 SELECT NULL::uuid AS season_id,
    NULL::text AS season_name,
    NULL::integer AS week_number,
    t.id AS tournament_id,
    t.name,
    t.tournament_date,
    t.tournament_type,
    t.status,
    t.youtube_url,
    t.meeting_time,
    t.start_time,
    t.entry_fee,
    t.venue_name,
    t.venue_address,
    t.maps_url,
        CASE
            WHEN ((t.tournament_type IN ('standalone','test')) AND (t.status <> ALL (ARRAY['completed'::text, 'cancelled'::text]))) THEN t.youtube_live_url
            ELSE NULL::text
        END AS youtube_live_url,
        CASE
            WHEN ((t.tournament_type IN ('standalone','test')) AND (t.status <> ALL (ARRAY['completed'::text, 'cancelled'::text]))) THEN t.twitch_live_url
            ELSE NULL::text
        END AS twitch_live_url,
        CASE
            WHEN ((t.tournament_type IN ('standalone','test')) AND (t.status = 'completed'::text)) THEN t.youtube_url
            ELSE NULL::text
        END AS youtube_replay_url,
        CASE
            WHEN ((t.tournament_type IN ('standalone','test')) AND (t.status = 'completed'::text) AND (t.is_published = true)) THEN t.decklists_url
            ELSE NULL::text
        END AS decklists_url,
        CASE
            WHEN ((t.tournament_type IN ('standalone','test')) AND (t.status = 'completed'::text) AND (t.is_published = true)) THEN t.metareport_url
            ELSE NULL::text
        END AS metareport_url,
    (t.status = 'registration'::text) AS registration_is_open,
    t.is_published,
    t.registration_opened_at,
    t.registration_closed_at,
    t.tournament_started_at,
    t.tournament_completed_at
, t.bandai_url, t.date_tbd, t.event_warning
 FROM public.tournaments t WHERE t.week_id IS NULL AND (t.tournament_type = 'standalone' OR (t.tournament_type = 'test' AND auth.uid() IS NOT NULL));
GRANT SELECT ON public.v_independent_events TO anon, authenticated;
CREATE OR REPLACE FUNCTION public.rr_submit_registration(p_event uuid,p_deck uuid,p_bandai_confirmed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE; d public.saved_decks%ROWTYPE; p public.player_details%ROWTYPE; total numeric; uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL OR p_bandai_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Conferma iscrizione Bandai richiesta'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.status<>'registration' OR ev.date_tbd OR (ev.tournament_type <> 'test' AND coalesce(ev.bandai_url,'') !~ '^https://') THEN RAISE EXCEPTION 'Registrazioni non disponibili'; END IF;
 SELECT * INTO p FROM public.player_details WHERE user_id=uid;
 IF NOT FOUND OR least(length(trim(p.first_name)),length(trim(p.last_name)),length(trim(p.nickname)),length(trim(p.bandai_id)),length(trim(p.avatar_path)))<1 THEN RAISE EXCEPTION 'Completa il profilo'; END IF;
 SELECT * INTO d FROM public.saved_decks WHERE id=p_deck AND user_id=uid;
 IF NOT FOUND OR coalesce(d.leader_code,'')='' OR jsonb_typeof(d.cards)<>'array' THEN RAISE EXCEPTION 'Mazzo non valido'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.cards) x WHERE coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$' OR coalesce(x->>'card_code','')='') THEN RAISE EXCEPTION 'Quantità non valide'; END IF;
 SELECT sum((x->>'quantity')::numeric) INTO total FROM jsonb_array_elements(d.cards) x;
 IF total IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'Servono esattamente 50 carte'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.cards c WHERE c.card_code=d.leader_code AND lower(c.category)='leader') THEN RAISE EXCEPTION 'Leader non valido'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.cards) x LEFT JOIN public.cards c ON c.card_code=x->>'card_code' WHERE c.card_code IS NULL OR lower(c.category) NOT IN ('character','event','stage')) THEN RAISE EXCEPTION 'Carte non valide'; END IF;
 INSERT INTO public.event_registrations(tournament_id,user_id,bandai_id,deck_snapshot) VALUES(p_event,uid,p.bandai_id,jsonb_build_object('id',d.id,'name',d.name,'leader',d.leader_code,'leader_printing_id',d.leader_printing_id,'cards',d.cards,'format',d.format,'updated_at',d.updated_at))
 ON CONFLICT(tournament_id,user_id) DO UPDATE SET deck_snapshot=excluded.deck_snapshot,bandai_id=excluded.bandai_id,confirmed=false,submitted_at=now();
END $$;
REVOKE ALL ON FUNCTION public.rr_submit_registration(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_submit_registration(uuid,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.rr_close_test_event(p_event uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 UPDATE public.tournaments SET status='cancelled',is_published=false,registration_closed_at=now() WHERE id=p_event AND tournament_type='test' AND week_id IS NULL AND status IN ('scheduled','registration','registration_closed');
 IF NOT FOUND THEN RAISE EXCEPTION 'Test non chiudibile con questa funzione'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.rr_delete_independent_event(p_event uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ev public.tournaments%ROWTYPE;
BEGIN
 IF private.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Accesso negato'; END IF;
 SELECT * INTO ev FROM public.tournaments WHERE id=p_event FOR UPDATE;
 IF NOT FOUND OR ev.week_id IS NOT NULL OR ev.tournament_type NOT IN ('test','standalone') OR (ev.tournament_type='test' AND ev.status NOT IN ('cancelled','completed')) OR (ev.tournament_type='standalone' AND ev.status NOT IN ('scheduled','cancelled')) THEN RAISE EXCEPTION 'Evento non eliminabile'; END IF;
 IF ev.tournament_type='standalone' AND (EXISTS(SELECT 1 FROM public.results WHERE tournament_id=p_event) OR EXISTS(SELECT 1 FROM public.matches WHERE tournament_id=p_event) OR EXISTS(SELECT 1 FROM public.decklists WHERE tournament_id=p_event) OR EXISTS(SELECT 1 FROM public.event_registrations WHERE tournament_id=p_event)) THEN RAISE EXCEPTION 'Evento con storico: eliminazione bloccata'; END IF;
 DELETE FROM public.event_registrations WHERE tournament_id=p_event;
 DELETE FROM public.matches WHERE tournament_id=p_event;
 DELETE FROM public.results WHERE tournament_id=p_event;
 DELETE FROM public.decklists WHERE tournament_id=p_event;
 DELETE FROM public.tournaments WHERE id=p_event;
END $$;
REVOKE ALL ON FUNCTION public.rr_close_test_event(uuid),public.rr_delete_independent_event(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_close_test_event(uuid),public.rr_delete_independent_event(uuid) TO authenticated;
CREATE OR REPLACE VIEW public.v_public_results AS
 SELECT t.id AS tournament_id,
    p.id AS player_id,
    p.nickname,
    r.ranking,
    r.win_points,
    r.wins,
    r.losses,
    r.omw,
    r.oomw
   FROM ((results r
     JOIN players p ON ((p.id = r.player_id)))
     JOIN tournaments t ON ((t.id = r.tournament_id)))
  WHERE ((t.status = 'completed'::text) AND (t.is_published = true)) AND t.tournament_type <> 'test';
COMMIT;
