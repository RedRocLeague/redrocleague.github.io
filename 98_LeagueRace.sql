BEGIN;
CREATE OR REPLACE VIEW public.v_public_league_race AS
SELECT w.season_id,w.player_id,w.nickname,w.week_number,w.weekly_points,w.score_rank,w.weeks_played,
       a.tournament_id AS tuesday_id,a.league_points AS tuesday_points,a.wins AS tuesday_wins,a.losses AS tuesday_losses,a.byes AS tuesday_byes,a.participation_bonus AS tuesday_bonus,
       b.tournament_id AS saturday_id,b.league_points AS saturday_points,b.wins AS saturday_wins,b.losses AS saturday_losses,b.byes AS saturday_byes,b.participation_bonus AS saturday_bonus
FROM public.v_ranked_weeks w
LEFT JOIN LATERAL (SELECT t.* FROM public.v_tournament_scores t WHERE t.season_id=w.season_id AND t.week_id=w.week_id AND t.player_id=w.player_id AND t.tournament_type='tuesday' ORDER BY t.league_points DESC,t.tournament_id LIMIT 1) a ON true
LEFT JOIN LATERAL (SELECT t.* FROM public.v_tournament_scores t WHERE t.season_id=w.season_id AND t.week_id=w.week_id AND t.player_id=w.player_id AND t.tournament_type='saturday' ORDER BY t.league_points DESC,t.tournament_id LIMIT 1) b ON true;
REVOKE ALL ON public.v_public_league_race FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.v_public_league_race TO anon,authenticated;
COMMIT;
