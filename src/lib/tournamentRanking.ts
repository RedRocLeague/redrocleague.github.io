/* RR-7.43 */
/* RR-7.40 */
export type Match={table:number;a:string;b:string;result:string}
export type Competitor={id:string;name:string;drop_from?:number|null}
export function tournamentRanking(roster:Competitor[],rounds:Record<string,Match[]>,closed:number,mode='internal'){
 const scores=roster.map(p=>({...p,wins:0,losses:0,draws:0,byes:0,points:0,amw:0,omw:0,oomw:0,opponents:[] as string[],rank:0,tied:false}));
 const byId=new Map(scores.map(p=>[p.id,p]));
 for(let n=1;n<=closed;n++)for(const m of rounds[String(n)]??[]){const a=byId.get(m.a),b=byId.get(m.b);if(!a)continue;if(m.result==='drop'&&!m.b){a.losses++;continue}if(m.result==='double_drop'&&b){a.losses++;b.losses++;continue}if(m.result==='bye'&&!m.b){a.byes++;continue}if(!b||!['a','b','draw'].includes(m.result))continue;const forfeit=(a.drop_from!=null&&a.drop_from<=n)||(b.drop_from!=null&&b.drop_from<=n);if(!forfeit){a.opponents.push(b.id);b.opponents.push(a.id);}if(m.result==='draw'){a.draws++;b.draws++}else if(m.result==='a'){a.wins++;b.losses++}else{b.wins++;a.losses++}}
 const mean=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
 for(const p of scores){p.points=3*(p.wins+p.byes)+p.draws;const n=p.wins+p.losses+p.draws;p.amw=n?(3*p.wins+p.draws)/(3*n):0}
 for(const p of scores)p.omw=mean(p.opponents.map(id=>Math.max(.33,byId.get(id)?.amw??0)));
 for(const p of scores)p.oomw=mean(p.opponents.map(id=>Math.max(.33,byId.get(id)?.omw??0)));
 const diff=(a:number,b:number)=>Math.abs(a-b)<1e-10?0:a-b;
 const compare=(a:typeof scores[number],b:typeof scores[number])=>b.points-a.points|| (mode==='bandai'?0:diff(b.amw,a.amw))||diff(b.omw,a.omw)||diff(b.oomw,a.oomw);
 const same=(a:typeof scores[number],b:typeof scores[number])=>Math.abs(compare(a,b))<1e-10;
 scores.sort((a,b)=>compare(a,b)||a.id.localeCompare(b.id));
 for(let i=0;i<scores.length;){let j=i+1;while(j<scores.length&&same(scores[i],scores[j]))j++;for(let k=i;k<j;k++){scores[k].rank=i+1;scores[k].tied=j-i>1}i=j}
 return scores;
}
export const pct=(n:number)=>new Intl.NumberFormat('it-IT',{maximumFractionDigits:1}).format(n*100)+'%';
export const podium=(rank:number,tied:boolean)=>tied?'':(['','WINNER','2ND PLACE','3RD PLACE','4TH PLACE'][rank]??'');
