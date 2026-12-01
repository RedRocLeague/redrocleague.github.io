export type PortraitFocus={x:number;y:number;zoom:number}
const defaults:Record<string,{x:number;y:number}>={'OP18-021':{x:.57,y:.22},'OP13-001':{x:.7,y:.29}};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function portraitFocus(code?:string):PortraitFocus{try{const v=JSON.parse(localStorage.getItem('rr-meta-focus-v3')||'{}')[code??''];if(v&&Number.isFinite(v.x)&&Number.isFinite(v.y))return {x:clamp(v.x,-.5,1.5),y:clamp(v.y,-.5,1.5),zoom:Number.isFinite(v.zoom)?clamp(v.zoom,.35,3):1}}catch{/* fallback */}return {...(defaults[code??'']??{x:.5,y:.25}),zoom:1}}
export function savePortraitFocus(code:string,x:number,y:number,zoom=portraitFocus(code).zoom){try{const old=JSON.parse(localStorage.getItem('rr-meta-focus-v3')||'{}');localStorage.setItem('rr-meta-focus-v3',JSON.stringify({...old,[code]:{x:clamp(x,-.5,1.5),y:clamp(y,-.5,1.5),zoom:clamp(zoom,.35,3)}}))}catch{/* storage unavailable */}}
export function resetPortraitFocus(code:string){try{const old=JSON.parse(localStorage.getItem('rr-meta-focus-v3')||'{}');delete old[code];localStorage.setItem('rr-meta-focus-v3',JSON.stringify(old))}catch{/* storage unavailable */}}
export function sectorPortrait(cx:number,cy:number,r:number,a:number,b:number){const span=b-a,mid=(a+b)/2,dist=span>=Math.PI*1.9?0:r*.68;const size=span>=Math.PI*1.9?2*r:Math.max(r*1.05,2*r*Math.sin(Math.min(span,Math.PI)/2)*1.6);return {x:cx+Math.cos(mid)*dist-size/2,y:cy+Math.sin(mid)*dist-size/2,w:size,h:size}}
export function portraitBox(f:PortraitFocus){const w=98/f.zoom;return {x:f.x*100-w/2,y:f.y*140-w/2,w,h:w}}
export function percentage(n:number,total:number){return total?Number((n*100/total).toFixed(1)).toLocaleString('it-IT'):'0'}

export function autoCenterPortrait(code:string){const d=defaults[code.split(":")[0]]??{x:.5,y:.28};savePortraitFocus(code,d.x,d.y,1)}
