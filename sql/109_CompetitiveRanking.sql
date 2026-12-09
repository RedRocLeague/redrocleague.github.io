begin;
create or replace view public.v_league_standings as
with totals as (
 select rw.season_id,rw.player_id,rw.nickname,count(*) as evaluated_weeks,sum(rw.tournaments_played) as tournaments_played,sum(rw.weekly_points) as total_points,
 coalesce(sum(rw.weekly_points) filter(where rw.score_rank <= greatest(rw.weeks_played-(s.total_weeks-s.counted_weeks),0)),0::bigint) as adjusted_points,
 coalesce(sum(rw.weekly_points) filter(where rw.score_rank <= s.counted_weeks),0::bigint) as official_points
 from public.v_ranked_weeks rw join public.seasons s on s.id=rw.season_id group by rw.season_id,rw.player_id,rw.nickname
), stats as (
 select ts.season_id,ts.player_id,
 (sum(3::numeric*r.wins+coalesce(r.draws,0))/nullif(3*sum(r.wins+r.losses+coalesce(r.draws,0)),0)) as amw,
 avg(r.omw) as omw,avg(r.oomw) as oomw
 from public.v_tournament_scores ts join public.results r on r.tournament_id=ts.tournament_id and r.player_id=ts.player_id
 where ts.tournament_type in ('tuesday','saturday') group by ts.season_id,ts.player_id
)
select t.season_id,t.player_id,t.nickname,t.evaluated_weeks,t.tournaments_played,t.total_points,t.adjusted_points,t.official_points,
(t.total_points-t.adjusted_points) as discarded_points,
rank() over(partition by t.season_id order by t.total_points desc,st.omw desc nulls last,st.oomw desc nulls last) as full_rank,
rank() over(partition by t.season_id order by t.adjusted_points desc,st.omw desc nulls last,st.oomw desc nulls last) as adjusted_rank,
rank() over(partition by t.season_id order by t.official_points desc,st.omw desc nulls last,st.oomw desc nulls last) as official_rank,
st.amw,st.omw,st.oomw
from totals t left join stats st using(season_id,player_id);
create or replace view public.v_public_standings as select season_id,player_id,nickname,evaluated_weeks,tournaments_played,total_points,adjusted_points,official_points,discarded_points,full_rank,adjusted_rank,official_rank,amw,omw,oomw from public.v_league_standings;
commit;
