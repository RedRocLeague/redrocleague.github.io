BEGIN;
CREATE OR REPLACE FUNCTION private.rr_publish_league_results() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.rr_test_live%ROWTYPE; expected integer; actual integer;
BEGIN
 IF NEW.week_id IS NULL OR NEW.tournament_type NOT IN ('tuesday','saturday') THEN RETURN NEW; END IF;
 IF NEW.status <> 'completed' THEN
   IF OLD.status='completed' THEN NEW.is_published:=false; END IF;
   RETURN NEW;
 END IF;
 IF OLD.status='completed' AND (OLD.is_published OR NOT NEW.is_published) THEN RETURN NEW; END IF;
 SELECT * INTO s FROM public.rr_test_live WHERE event_id=NEW.id FOR UPDATE;
 IF NOT FOUND THEN
   -- Preserve the existing manual import workflow for events without a live engine.
   RETURN NEW;
 END IF;
 IF s.closed<1 OR s.rounds ? ((s.closed+1)::text) OR EXISTS(SELECT 1 FROM public.rr_test_guests WHERE event_id=NEW.id) THEN RAISE EXCEPTION 'Classifica: torneo non valido o presenza di bot'; END IF;
 expected:=jsonb_array_length(s.roster);
 IF expected<1 THEN RAISE EXCEPTION 'Classifica: roster vuoto'; END IF;
 SELECT count(DISTINCT e.bandai_id) INTO actual FROM jsonb_array_elements(s.roster) r JOIN public.event_registrations e ON e.tournament_id=NEW.id AND e.user_id::text=r->>'id' WHERE e.deck_snapshot IS NOT NULL AND nullif(btrim(e.bandai_id),'') IS NOT NULL;
 IF actual<>expected THEN RAISE EXCEPTION 'Classifica: identita Bandai mancanti o duplicate'; END IF;
 IF EXISTS(SELECT 1 FROM generate_series(1,s.closed) n WHERE NOT (s.rounds ? n::text)) THEN RAISE EXCEPTION 'Classifica: round mancanti'; END IF;
 IF EXISTS(SELECT 1 FROM generate_series(1,s.closed) n CROSS JOIN LATERAL jsonb_array_elements(s.rounds->n::text) m WHERE coalesce(m->>'result','') NOT IN ('a','b','bye','draw') OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) r WHERE r->>'id'=m->>'a') OR (coalesce(m->>'b','')<>'' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) r WHERE r->>'id'=m->>'b'))) THEN RAISE EXCEPTION 'Classifica: pairing non validi'; END IF;
 INSERT INTO public.players(bandai_id,nickname)
 SELECT e.bandai_id,coalesce(nullif(d.nickname,''),r->>'name',e.bandai_id)
 FROM jsonb_array_elements(s.roster) r JOIN public.event_registrations e ON e.tournament_id=NEW.id AND e.user_id::text=r->>'id' LEFT JOIN public.player_details d ON d.user_id=e.user_id
 ON CONFLICT(bandai_id) DO UPDATE SET nickname=excluded.nickname;
 -- Rebuild from closed rounds, using the same scoring and opponent floors as tournamentRanking.ts.
 WITH matches AS (
 SELECT m->>'a' a, nullif(m->>'b','') b,m->>'result' outcome FROM generate_series(1,s.closed) n CROSS JOIN LATERAL jsonb_array_elements(s.rounds->n::text) m
 ), appearances AS (
 SELECT a id,b opponent,CASE outcome WHEN 'a' THEN 'win' WHEN 'b' THEN 'loss' WHEN 'bye' THEN 'bye' ELSE 'draw' END outcome FROM matches
 UNION ALL SELECT b,a,CASE outcome WHEN 'b' THEN 'win' WHEN 'a' THEN 'loss' ELSE 'draw' END FROM matches WHERE b IS NOT NULL
 ), base AS (
 SELECT r->>'id' id,count(*) FILTER(WHERE a.outcome='win')::int wins,count(*) FILTER(WHERE a.outcome='loss')::int losses,count(*) FILTER(WHERE a.outcome='draw')::int draws,count(*) FILTER(WHERE a.outcome='bye')::int byes FROM jsonb_array_elements(s.roster) r LEFT JOIN appearances a ON a.id=r->>'id' GROUP BY r->>'id'
 ), scores AS (
 SELECT *,3*(wins+byes)+draws points,coalesce((3*wins+draws)::numeric/nullif(3*(wins+losses+draws),0),0) amw FROM base
 ), opponents AS (
 SELECT p.*,coalesce((SELECT avg(greatest(.33,o.amw)) FROM appearances a JOIN scores o ON o.id=a.opponent WHERE a.id=p.id),0) omw FROM scores p
 ), final AS (
 SELECT p.*,coalesce((SELECT avg(greatest(.33,o.omw)) FROM appearances a JOIN opponents o ON o.id=a.opponent WHERE a.id=p.id),0) oomw FROM opponents p
 ), ranked AS (
 SELECT *,rank() OVER(ORDER BY points DESC,CASE WHEN s.mode='bandai' THEN 0 ELSE round(amw,10) END DESC,round(omw,10) DESC,round(oomw,10) DESC)::int ranking FROM final
 )
 INSERT INTO public.results(tournament_id,player_id,ranking,win_points,wins,losses,draws,byes,dropped,omw,oomw)
 SELECT NEW.id,p.id,r.ranking,r.points,r.wins,r.losses,r.draws,r.byes,false,r.omw,r.oomw FROM ranked r JOIN public.event_registrations e ON e.tournament_id=NEW.id AND e.user_id::text=r.id JOIN public.players p ON p.bandai_id=e.bandai_id
 ON CONFLICT(tournament_id,player_id) DO UPDATE SET ranking=excluded.ranking,win_points=excluded.win_points,wins=excluded.wins,losses=excluded.losses,draws=excluded.draws,byes=excluded.byes,dropped=false,omw=excluded.omw,oomw=excluded.oomw;
 DELETE FROM public.results r WHERE r.tournament_id=NEW.id AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(s.roster) x JOIN public.event_registrations e ON e.tournament_id=NEW.id AND e.user_id::text=x->>'id' JOIN public.players p ON p.bandai_id=e.bandai_id WHERE p.id=r.player_id);
 SELECT count(*) INTO actual FROM public.results WHERE tournament_id=NEW.id;
 IF actual<>expected THEN RAISE EXCEPTION 'Classifica: numero risultati non coerente'; END IF;
 NEW.is_published:=true;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.rr_publish_league_results() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS rr_auto_publish_league ON public.tournaments;
CREATE TRIGGER rr_auto_publish_league BEFORE UPDATE OF status,is_published ON public.tournaments FOR EACH ROW EXECUTE FUNCTION private.rr_publish_league_results();
-- Recover only the known first league event, without reopening it.
UPDATE public.tournaments SET is_published=true WHERE id='a81e59fc-594e-4614-8d1f-c6af5b96a6cb' AND status='completed' AND NOT is_published AND EXISTS(SELECT 1 FROM public.rr_test_live WHERE event_id=tournaments.id);
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tournaments WHERE id='a81e59fc-594e-4614-8d1f-c6af5b96a6cb' AND status='completed' AND is_published) OR NOT EXISTS(SELECT 1 FROM public.results WHERE tournament_id='a81e59fc-594e-4614-8d1f-c6af5b96a6cb') THEN RAISE EXCEPTION 'Recupero W01 non riuscito'; END IF;
END $$;
COMMIT;
