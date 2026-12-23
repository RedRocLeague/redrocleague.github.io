export type RaceWeek = {season_id:string;player_id:string;nickname:string;week_number:number;weekly_points:number;score_rank:number;weeks_played:number;tuesday_id:string|null;saturday_id:string|null;tuesday_points:number|null;saturday_points:number|null;tuesday_wins:number|null;saturday_wins:number|null;tuesday_losses:number|null;saturday_losses:number|null;tuesday_byes:number|null;saturday_byes:number|null;tuesday_bonus:number|null;saturday_bonus:number|null}
export function weekBonus(w:RaceWeek){return Number(w.tuesday_bonus??0)+Number(w.saturday_bonus??0)}
export function competitivePoints(w:RaceWeek){return Number(w.weekly_points)-weekBonus(w)}
function competitiveOrder(rows:RaceWeek[]){return [...rows].sort((a,b)=>competitivePoints(b)-competitivePoints(a)||a.week_number-b.week_number)}
export function discardedWeeks(rows:RaceWeek[],drop:number){return new Set(competitiveOrder(rows).slice(Math.max(0,rows.length-Math.max(0,drop))).map(w=>w.week_number))}
export function officialTotal(rows:RaceWeek[],drop:number){
 const discarded=discardedWeeks(rows,drop)
 return rows.reduce((sum,w)=>sum+weekBonus(w)+(discarded.has(w.week_number)?0:competitivePoints(w)),0)
}
export function raceTotal(rows:RaceWeek[],official:boolean,drop:number){return official?officialTotal(rows,drop):rows.reduce((s,w)=>s+Number(w.weekly_points),0)}
export function bestSide(w:RaceWeek):'tuesday'|'saturday'|null {
 const tue=Number(w.tuesday_points??0)-Number(w.tuesday_bonus??0)
 const sat=Number(w.saturday_points??0)-Number(w.saturday_bonus??0)
 if(w.tuesday_id&&(!w.saturday_id||tue>=sat))return 'tuesday'
 if(w.saturday_id)return 'saturday'
 return null
}
