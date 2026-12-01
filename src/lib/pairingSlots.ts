export type SlotPair={table:number;a:string;b:string;result:string}
export type Side='a'|'b'
export function locatePlayer(rows:SlotPair[],id:string){if(!id)return undefined;for(let index=0;index<rows.length;index++){for(const side of ['a','b'] as const){if(rows[index][side]===id)return {index,side,table:rows[index].table}}}return undefined}
export function assignSlot(rows:SlotPair[],index:number,side:Side,id:string):SlotPair[]{
 if(!rows[index]||rows[index][side]===id)return rows;
 const next=rows.map(r=>({...r}));const old=next[index][side];const source=locatePlayer(rows,id);
 next[index][side]=id;
 if(source){next[source.index][source.side]=old;}
 for(const j of new Set([index,...(source?[source.index]:[])])){const r=next[j];r.result=r.a&&!r.b&&(rows[j].result==='bye'||(j===index&&side==='b'&&!id))?'bye':'';}
 return next;
}
