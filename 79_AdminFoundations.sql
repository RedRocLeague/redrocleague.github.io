BEGIN;
ALTER TABLE public.tournaments
 ADD COLUMN IF NOT EXISTS bandai_url text,
 ADD COLUMN IF NOT EXISTS date_tbd boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS event_warning text;
CREATE OR REPLACE VIEW public.v_public_calendar AS
 SELECT s.id AS season_id,
    s.name AS season_name,
    w.week_number,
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
            WHEN ((t.tournament_type = 'tuesday'::text) AND (t.status <> ALL (ARRAY['completed'::text, 'cancelled'::text]))) THEN t.youtube_live_url
            ELSE NULL::text
        END AS youtube_live_url,
        CASE
            WHEN ((t.tournament_type = 'tuesday'::text) AND (t.status <> ALL (ARRAY['completed'::text, 'cancelled'::text]))) THEN t.twitch_live_url
            ELSE NULL::text
        END AS twitch_live_url,
        CASE
            WHEN ((t.tournament_type = 'tuesday'::text) AND (t.status = 'completed'::text)) THEN t.youtube_url
            ELSE NULL::text
        END AS youtube_replay_url,
        CASE
            WHEN ((t.tournament_type = 'saturday'::text) AND (t.status = 'completed'::text) AND (t.is_published = true)) THEN t.decklists_url
            ELSE NULL::text
        END AS decklists_url,
        CASE
            WHEN ((t.tournament_type = 'saturday'::text) AND (t.status = 'completed'::text) AND (t.is_published = true)) THEN t.metareport_url
            ELSE NULL::text
        END AS metareport_url,
    (t.status = 'registration'::text) AS registration_is_open,
    t.is_published,
    t.registration_opened_at,
    t.registration_closed_at,
    t.tournament_started_at,
    t.tournament_completed_at,
    t.bandai_url,
    t.date_tbd,
    t.event_warning
   FROM ((tournaments t
     JOIN weeks w ON ((w.id = t.week_id)))
     JOIN seasons s ON ((s.id = w.season_id)));
-- Admin access to registered player details only; existing self policies remain.
DROP POLICY IF EXISTS rr_admin_read_player_details ON public.player_details;
CREATE POLICY rr_admin_read_player_details ON public.player_details
 FOR SELECT TO authenticated USING (private.is_admin());
-- Keep the provisional date for ordering and week association.
UPDATE public.tournaments SET date_tbd=true, event_warning='Data da definirsi'
 WHERE tournament_date=DATE '2026-12-26' AND tournament_type='saturday' AND status='scheduled';
COMMIT;
