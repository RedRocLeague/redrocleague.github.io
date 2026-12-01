export type LeaderArtworkOption={id:string;url:string;label:string;alt:boolean;sampleHint?:boolean}
export type ArtworkStatus='clean'|'sample'|'unknown'
const STORAGE='rr-leader-artwork-v1';export const ARTWORK_CHANGED='rr-leader-artwork-changed';
type Settings={status:Record<string,ArtworkStatus>;preferred:Record<string,string>}
function read():Settings{try{const v=JSON.parse(localStorage.getItem(STORAGE)||'{}');return {status:v.status??{},preferred:v.preferred??{}}}catch{return {status:{},preferred:{}}}}
function write(v:Settings){try{localStorage.setItem(STORAGE,JSON.stringify(v));window.dispatchEvent(new Event(ARTWORK_CHANGED))}catch{/* storage unavailable */}}
export function artworkStatus(a:LeaderArtworkOption):ArtworkStatus{return read().status[a.id]??(a.sampleHint?'sample':'unknown')}
export function markArtwork(id:string,status:ArtworkStatus){const v=read();if(status==='unknown')delete v.status[id];else v.status[id]=status;if(status==='sample')for(const code of Object.keys(v.preferred))if(v.preferred[code]===id)delete v.preferred[code];write(v)}
export function preferArtwork(code:string,id:string){const v=read();if(id) v.preferred[code]=id;else delete v.preferred[code];write(v)}
export function preferredArtwork(code:string){return read().preferred[code]??''}
export function chooseArtwork(code:string,options:LeaderArtworkOption[],submitted?:string){const rank=(a:LeaderArtworkOption)=>{const s=artworkStatus(a);return (s==='clean'?0:s==='unknown'?2:4)+(a.alt?0:1)};const manual=options.find(a=>a.id===preferredArtwork(code)&&artworkStatus(a)!=='sample');if(manual)return manual;return [...options].sort((a,b)=>rank(a)-rank(b)||Number(b.id===submitted)-Number(a.id===submitted)||a.id.localeCompare(b.id))[0]}
