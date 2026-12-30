export type HistoryResult = {week_number:number;win_points:number;participation_bonus:number}
type Params={playedWeeks:readonly number[];results:readonly HistoryResult[];seasonWeeks:number;countedWeeks:number;overall:number;official:number;evaluatedWeeks:number}
export function historyDiscardedWeeks({playedWeeks,results,seasonWeeks,countedWeeks,overall,official,evaluatedWeeks}:Params){
 const weeks=[...new Set(playedWeeks.map(Number))].sort((a,b)=>a-b);
 const byWeek=new Map(weeks.map(w=>[w,{week:w,competitive:0,bonus:0}]));
 for(const r of results){const w=byWeek.get(Number(r.week_number));if(!w)return {verified:false,discarded:new Set<number>()};w.competitive=Math.max(w.competitive,Number(r.win_points)||0);w.bonus+=Number(r.participation_bonus)||0}
 if(weeks.length!==Number(evaluatedWeeks))return {verified:false,discarded:new Set<number>()};
 const scores=[...byWeek.values()].sort((a,b)=>b.competitive-a.competitive||a.week-b.week);
 const bonus=scores.reduce((n,w)=>n+w.bonus,0);
 const total=bonus+scores.reduce((n,w)=>n+w.competitive,0);
 if(total!==Number(overall))return {verified:false,discarded:new Set<number>()};
 const dropCount=Math.max(0,seasonWeeks-countedWeeks);
 const progressive=Math.max(0,Math.min(countedWeeks,scores.length-dropCount));
 const finalCount=Math.min(countedWeeks,scores.length);
 const totalAt=(k:number)=>bonus+scores.slice(0,k).reduce((n,w)=>n+w.competitive,0);
 // The live official total is authoritative. Prefer the progressive rule used by RedRoc.
 const keep=totalAt(progressive)===Number(official)?progressive:totalAt(finalCount)===Number(official)?finalCount:null;
 if(keep===null)return {verified:false,discarded:new Set<number>()};
 return {verified:true,discarded:new Set(scores.slice(keep).map(w=>w.week))};
}
