/* RR-7.40 */
export type Pair={table:number;a:string;b:string;result:string}
export type Ranked={id:string;points:number;byes:number;name:string}
export function proposePairings(players:Ranked[],rounds:Record<string,Pair[]>,closed:number):Pair[]{
 const seen=new Set<string>();const key=(a:string,b:string)=>[a,b].sort().join('|');for(let r=1;r<=closed;r++)for(const p of rounds[String(r)]??[])if(p.b)seen.add(key(p.a,p.b));
 const pool=[...players];if(!closed){for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}}else pool.sort((a,b)=>b.points-a.points); // stable: retain tie-break order supplied by tournamentRanking
 const bye=pool.length%2?pool.splice(pool.map((p,i)=>({p,i})).sort((a,b)=>a.p.byes-b.p.byes||a.p.points-b.p.points||b.i-a.i)[0].i,1)[0]:undefined;
 // Bounded backtracking: prefer equal score, avoid rematches whenever feasible.
 let nodes=0;function match(left:Ranked[]):Pair[]|null{if(!left.length)return [];if(++nodes>20000)return null;const [a,...rest]=left;for(const b of [...rest].filter(b=>!seen.has(key(a.id,b.id))).sort((b,c)=>Math.abs(a.points-b.points)-Math.abs(a.points-c.points))){const tail=match(rest.filter(p=>p.id!==b.id));if(tail)return [{table:0,a:a.id,b:b.id,result:''},...tail]}return null}
 let pairs=match(pool);if(!pairs){pairs=[];while(pool.length){const a=pool.shift()!;const idx=pool.findIndex(b=>!seen.has(key(a.id,b.id)));const b=pool.splice(idx<0?0:idx,1)[0];pairs.push({table:0,a:a.id,b:b.id,result:''})}}
 if(bye)pairs.push({table:0,a:bye.id,b:'',result:'bye'});return pairs.map((p,i)=>({...p,table:i+1}));
}
export function importPairings(text:string,people:{id:string;membership:string}[]):Pair[]{
 const map=new Map<string,string>();const norm=(s:string)=>s.trim().replace(/^0+(?=\d)/,'').toUpperCase();for(const p of people){if(!p.membership)continue;const k=norm(p.membership);if(map.has(k))throw Error('Membership Number duplicato in lobby: '+p.membership);map.set(k,p.id)}
 const lines=text.trim().split(/\r?\n/).filter(Boolean);const split=(s:string)=>s.split(/\t|,|;/).map(x=>x.trim().replace(/^"|"$/g,''));const result:Pair[]=[];for(let i=0;i<lines.length;i++){const [t,a,b]=split(lines[i]);if(i===0&&/^(table|tavolo)$/i.test(t))continue;if(!/^\d+$/.test(t)||!a||!b)throw Error(`Riga ${i+1}: usa Tavolo,Membership A,Membership B (oppure BYE)`);const pa=map.get(norm(a)),pb=/^bye$/i.test(b)?'':map.get(norm(b));if(!pa||pb===undefined)throw Error(`Riga ${i+1}: Membership Number non trovato`);result.push({table:Number(t),a:pa,b:pb,result:pb?'':'bye'})}if(!result.length)throw Error('Nessun pairing trovato');return result;
}
export function validatePairings(rows:Pair[],ids:string[]){const players=rows.flatMap(r=>r.b?[r.a,r.b]:[r.a]);if(rows.some(r=>!Number.isInteger(r.table)||r.table<1||!r.a)||new Set(rows.map(r=>r.table)).size!==rows.length||new Set(players).size!==players.length||players.length!==ids.length||players.some(p=>!ids.includes(p))||rows.filter(r=>!r.b&&r.result!=='drop').length!==(ids.length-rows.filter(r=>!r.b&&r.result==='drop').length)%2)throw Error('Controlla tavoli, duplicati, partecipanti mancanti e BYE.');}
