BEGIN;
CREATE OR REPLACE VIEW public.v_weekly_scores AS
 WITH participants AS (
         SELECT DISTINCT v_tournament_scores.season_id,
            v_tournament_scores.player_id,
            v_tournament_scores.nickname
           FROM v_tournament_scores
        ), played_weeks AS (
         SELECT DISTINCT w_1.id AS week_id,
            w_1.season_id,
            w_1.week_number,
            w_1.end_date
           FROM (weeks w_1
             JOIN tournaments t ON ((t.week_id = w_1.id)))
          WHERE ((t.status = 'completed'::text) AND (t.is_published = true))
        )
 SELECT p.season_id,
    w.week_id,
    w.week_number,
    w.end_date,
    p.player_id,
    p.nickname,
    COALESCE(max(ts.league_points) FILTER (WHERE (ts.tournament_type = 'tuesday'::text)), 0) AS tuesday_points,
    COALESCE(max(ts.league_points) FILTER (WHERE (ts.tournament_type = 'saturday'::text)), 0) AS saturday_points,
    (COALESCE(max(ts.win_points), 0) + COALESCE(sum(ts.participation_bonus), 0))::integer AS weekly_points,
    count(ts.tournament_id) AS tournaments_played
   FROM ((participants p
     JOIN played_weeks w ON ((w.season_id = p.season_id)))
     LEFT JOIN v_tournament_scores ts ON (((ts.week_id = w.week_id) AND (ts.player_id = p.player_id))))
  GROUP BY p.season_id, w.week_id, w.week_number, w.end_date, p.player_id, p.nickname;
CREATE OR REPLACE VIEW public.v_public_league_history AS
SELECT season_id, week_number, tournament_id, player_id, win_points, wins, losses, byes, participation_bonus FROM public.v_tournament_scores WHERE tournament_type IN ('tuesday','saturday');
REVOKE ALL ON public.v_public_league_history FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_public_league_history TO anon,authenticated;
COMMIT;
