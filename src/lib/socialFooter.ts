// Shared footer for all social PNG exports, in logical 1080px coordinates.
export function drawSocialFooter(c:CanvasRenderingContext2D,height:number,page?:string){
 c.save();
 const y=height-98;
 const g=c.createLinearGradient(100,0,980,0);g.addColorStop(0,'#ff754500');g.addColorStop(.5,'#ff996a');g.addColorStop(1,'#ff754500');
 c.fillStyle=g;c.fillRect(100,y,880,1.5);
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 function line(t:string,dy:number,size:number,color:string){c.font=`800 ${size}px Arial, sans-serif`;c.strokeStyle='#100b0d';c.lineWidth=3;c.strokeText(t,540,y+dy,890);c.fillStyle=color;c.fillText(t,540,y+dy,890)}
 line('https://redrocleague.github.io',21,25,'#ffbc91');
 line('LA ROCCA DEL WARGAMING',47,17,'#fff0e6');
 line('Corso del Guercino, 61a · 44042 Cento (FE), Italia',69,16,'#e1c4b5');
 if(page){c.font='700 13px Arial, sans-serif';c.textAlign='right';c.fillStyle='#e1c4b5';c.fillText(page,1010,y+69)}
 c.restore();
}
