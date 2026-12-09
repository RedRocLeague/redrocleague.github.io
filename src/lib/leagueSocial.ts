import {drawSocialFooter} from "./socialFooter"
export type SocialRow={rank:number;name:string;avatar?:string;points:number;played:number;discarded:number}
export type SocialLine={name:string;avatar?:string;color:string;points:number[]}
export type SocialWeek={week:number;tuesday:string;saturday:string;best:'tuesday'|'saturday'|null;discarded:boolean;total:number}
export type LeagueSocialData={title:string;subtitle:string;rows?:SocialRow[];lines?:SocialLine[];weeks?:number[];seasonWeeks?:number;journey?:SocialWeek[];player?:string}
const W=1080
const palette=['#f3d17b','#d8e3ed','#d89970']
async function load(path:string){const i=new Image();i.src=import.meta.env.BASE_URL+path;await i.decode();return i}
export async function exportLeague(data:LeagueSocialData,height:number,limit:number){
 const [frame,logo,partner]=await Promise.all(['redroc-fire-frame.png','redroc-logo.png','larocca-logo.png'].map(load));await document.fonts.ready;
 const rows=data.rows?.slice(0,limit||undefined)??[], lines=data.lines??[], journey=data.journey??[];
 const portraits=new Map<string,HTMLImageElement>();await Promise.all([...new Set([...rows,...lines].map(r=>r.avatar).filter((u):u is string=>!!u))].map(async u=>{try{const i=new Image();i.crossOrigin='anonymous';i.src=u;await Promise.race([i.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),5000))]);portraits.set(u,i)}catch{/* initials fallback */}}));
 const capacity=height===1080?10:height===1350?14:22;
 const pages=rows.length?Math.ceil(rows.length/capacity):lines.length>8?Math.ceil(lines.length/8):1;
 for(let page=0;page<pages;page++){
 const canvas=document.createElement('canvas');canvas.width=W*2;canvas.height=height*2;const c=canvas.getContext('2d');if(!c)throw Error('Canvas non disponibile');c.scale(2,2);
 soberBackground(c,height);
 // Same signature frame as the Meta Report; keep flames at the edges.
 c.drawImage(frame,0,0,W,height);

 function fit(i:HTMLImageElement,x:number,y:number,w:number,h:number){const z=Math.min(w/i.naturalWidth,h/i.naturalHeight);c!.drawImage(i,x+(w-i.naturalWidth*z)/2,y+(h-i.naturalHeight*z)/2,i.naturalWidth*z,i.naturalHeight*z)}
 function txt(t:string,x:number,y:number,size:number,color='#f8eee8',align:CanvasTextAlign='center',max=900,heavy=true){c!.font=`${heavy?750:500} ${size}px 'Segoe UI', Arial, sans-serif`;c!.textAlign=align;c!.textBaseline='middle';c!.lineJoin='round';c!.strokeStyle='#09070b';c!.lineWidth=size>30?4:2;c!.strokeText(t,x,y,max);c!.fillStyle=color;c!.fillText(t,x,y,max)}
 const exportTitle=/^tutti i punti$/i.test(data.title.trim())?"OVERALL STANDINGS":data.title;
 fit(logo,40,30,112,112);fit(partner,928,30,112,112);txt('REDROC LEAGUE × LA ROCCA DEL WARGAMING',540,52,19,'#ebd8ce','center',755);c.font='900 60px Impact, Arial Narrow, sans-serif';c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#09070b';c.lineWidth=5;c.strokeText(exportTitle,540,108,755);c.fillStyle='#fff4ec';c.fillText(exportTitle,540,108,755);txt(data.subtitle,540,167,22,'#e3bda7','center',850);
 function portrait(name:string,url:string|undefined,x:number,y:number,r:number,color:string){const ctx=c!;ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.fillStyle='#42201c';ctx.fillRect(x-r,y-r,r*2,r*2);const im=url?portraits.get(url):undefined;if(im){const z=Math.max(r*2/im.naturalWidth,r*2/im.naturalHeight);ctx.drawImage(im,x-im.naturalWidth*z/2,y-im.naturalHeight*z/2,im.naturalWidth*z,im.naturalHeight*z)}else txt(name.slice(0,2).toUpperCase(),x,y,r*.85);ctx.restore();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.shadowColor=color;ctx.shadowBlur=12;ctx.stroke();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.lineWidth=1;ctx.stroke()}
 if(rows.length){const subset=rows.slice(page*capacity,(page+1)*capacity),top=239,step=Math.min(91,(height-330)/subset.length);txt('POS.',100,211,18,'#c9a99b');txt('PLAYER',177,211,18,'#c9a99b','left');txt('TORNEI',740,211,18,'#c9a99b');txt('SCARTATI',845,211,18,'#c9a99b');txt('PT',970,211,18,'#c9a99b');subset.forEach((r,i)=>{const y=top+i*step,col=palette[r.rank-1]??'#eee0d7';const panel=c.createLinearGradient(65,y,1015,y+step);panel.addColorStop(0,r.rank===1?'#392a20':r.rank===2?'#272932':r.rank===3?'#35231e':'#21191f');panel.addColorStop(1,'#110e13');c.fillStyle=panel;c.beginPath();c.roundRect(65,y,950,step-5,10);c.fill();c.strokeStyle=r.rank<=3?col:'#ffffff20';c.lineWidth=1;c.stroke();c.fillStyle=r.rank<=3?col:'#9b4436';c.fillRect(65,y,4,step-5);txt(String(r.rank).padStart(2,'0'),111,y+step/2,32,col);portrait(r.name,r.avatar,193,y+step/2,Math.min(30,step*.37),col);txt(r.name,235,y+step/2,29,col,'left',435);txt(String(r.played),740,y+step/2,23);txt(String(r.discarded),845,y+step/2,23);txt(String(r.points),950,y+step/2,43,r.rank<=3?col:'#ff956d');txt('PT',1000,y+step/2,12,'#b9a298');});}
 else if(lines.length){const subset=lines.slice(page*8,page*8+8),weeks=data.weeks??[],hasJourney=journey.length>0,top=245,bottom=hasJourney?Math.min(480,height*.44):height-290,left=112,right=970,max=Math.max(5,Math.ceil(Math.max(0,...subset.flatMap(l=>l.points))/5)*5);const xx=(i:number)=>left+(weeks[i]-1)*(right-left)/Math.max(1,(data.seasonWeeks??weeks.length)-1),yy=(p:number)=>bottom-p/max*(bottom-top);for(let i=0;i<=5;i++){const v=i*max/5,y=yy(v);c.strokeStyle='#ffffff22';c.lineWidth=1;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();txt(String(v),92,y,17,'#c4aaa0','right')};Array.from({length:data.seasonWeeks??weeks.length},(_,i)=>i+1).forEach(w=>txt('W'+w,left+(w-1)*(right-left)/Math.max(1,(data.seasonWeeks??weeks.length)-1),bottom+25,17,'#c4aaa0'));subset.forEach(l=>{c.strokeStyle=l.color;c.lineWidth=5;c.shadowColor=l.color;c.shadowBlur=10;c.beginPath();l.points.forEach((p,i)=>{if(i===0)c.moveTo(xx(i),yy(p));else c.lineTo(xx(i),yy(p))});c.stroke();c.shadowBlur=0;l.points.forEach((p,i)=>{const tied=subset.filter(q=>q.points[i]===p);const offset=(tied.indexOf(l)-(tied.length-1)/2)*26;portrait(l.name,l.avatar,xx(i)+offset,yy(p),12,l.color)})});
 if(hasJourney){const start=bottom+63,step=Math.min(73,(height-start-88)/journey.length);journey.forEach((w,i)=>{const y=start+i*step;c.fillStyle='#ffffff0b';c.fillRect(65,y,950,step-3);txt('W'+String(w.week).padStart(2,'0'),111,y+step/2,19);for(const [j,side] of (['tuesday','saturday'] as const).entries()){const x=165+j*300;c.fillStyle=w.best===side&&!w.discarded?'#9b482c60':'#00000033';c.fillRect(x,y+2,294,step-7);txt(side==='tuesday'?'TUESDAY':'SATURDAY',x+147,y+step*.27,13,'#d6a28d');txt(w[side],x+147,y+step*.68,18,w.best===side&&!w.discarded?'#ffd18e':'#d4c4bc','center',285)}txt(w.discarded?'SCARTATA':`${w.total} PT`,915,y+step/2,18,w.discarded?'#e59a87':'#f8dfb2');});}
 else subset.forEach((l,i)=>{const x=75+(i%2)*480,y=bottom+65+Math.floor(i/2)*38;portrait(l.name,l.avatar,x+12,y,14,l.color);txt(l.name,x+34,y,20,'#f3e6df','left',335);txt(String(l.points.at(-1)??0)+' PT',x+450,y,21,l.color,'right',100)});
 }
 drawSocialFooter(c,height,pages>1?`${page+1}/${pages}`:undefined);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG non disponibile')),'image/png'));const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`RedRoc-${exportTitle.replace(/[^a-zA-Z0-9]+/g,'-')}-${height}-${page+1}.png`;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
}

function soberBackground(c:CanvasRenderingContext2D,height:number){
 c.save();c.scale(1,height/1080);const S=1080;
 c.fillStyle='#100c10';c.fillRect(0,0,S,S);let seed=217;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const base=c.createLinearGradient(0,0,S,S);base.addColorStop(0,'#321113');base.addColorStop(.45,'#120d12');base.addColorStop(1,'#290c10');c.fillStyle=base;c.fillRect(0,0,S,S);
 for(let i=0;i<180;i++){const x=rand()*S,y=rand()*S,r=60+rand()*220;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,i%3?'#ad302013':'#c4a08b0b');g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)}
 for(let side=0;side<2;side++){c.save();if(side){c.translate(S,S);c.rotate(Math.PI)}for(let j=0;j<7;j++){c.beginPath();c.moveTo(-80,80+j*35);c.bezierCurveTo(100,160+j*18,220,90+j*25,340,390+j*18);c.lineTo(0,520+j*14);c.closePath();const g=c.createLinearGradient(0,0,340,420);g.addColorStop(0,'#8d241e44');g.addColorStop(.6,'#42171d18');g.addColorStop(1,'#140d1000');c.fillStyle=g;c.fill()}c.restore()}
 for(let i=0;i<12000;i++){const x=rand()*S,y=rand()*S;c.fillStyle=i%3?'#e9d9ca0b':'#00000023';c.fillRect(x,y,.5+rand()*1.5,.5+rand()*1.5)}
 for(let i=0;i<220;i++){const x=rand()*S,y=rand()*S;if(x>230&&x<850&&y>200&&y<830)continue;c.fillStyle=i%5?'#ac5b3b55':'#df9d6866';c.beginPath();c.ellipse(x,y,.6+rand()*1.5,.4+rand(),-.6,0,Math.PI*2);c.fill()}
 const v=c.createRadialGradient(540,510,280,540,510,770);v.addColorStop(0,'#00000000');v.addColorStop(1,'#080609aa');c.fillStyle=v;c.fillRect(0,0,S,S);c.strokeStyle='#85544b55';c.lineWidth=1;c.strokeRect(21,21,1038,1038)
 c.restore();
}
