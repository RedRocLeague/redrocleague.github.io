// Compact shared footer, logical canvas width 1080.
export function drawSocialFooter(c:CanvasRenderingContext2D,height:number,page?:string){
 c.save(); const y=height-45;
 c.strokeStyle='#e7a080'; c.lineWidth=1.6; c.lineCap='round'; c.lineJoin='round';
 // Globe icon, drawn as vectors for consistent PNG rendering.
 c.beginPath();c.arc(76,y,10,0,Math.PI*2);c.stroke();
 c.beginPath();c.ellipse(76,y,4.5,10,0,0,Math.PI*2);c.moveTo(66,y);c.lineTo(86,y);c.stroke();
 const right=1040;
 // Location pin.
 c.save();
 c.font="700 10px 'Segoe UI', Arial, sans-serif"; const labelWidth=c.measureText("VIENI A TROVARCI · LA ROCCA DEL WARGAMING").width;
 c.font="700 12px 'Segoe UI', Arial, sans-serif"; const addressWidth=c.measureText("Corso del Guercino, 61a · 44042 Cento (FE)").width;
 c.translate(right-Math.max(labelWidth,addressWidth)-20-650,0);
 c.beginPath();c.moveTo(650,y+11);c.bezierCurveTo(645,y+4,640,y-1,640,y-6);c.arc(650,y-6,10,Math.PI,0);c.bezierCurveTo(660,y-1,655,y+4,650,y+11);c.closePath();c.stroke();
 c.beginPath();c.arc(650,y-6,3,0,Math.PI*2);c.stroke();
 c.restore();
 c.textBaseline='middle';c.textAlign='left';
 function line(t:string,x:number,dy:number,size:number,color:string,max:number){c.font=`700 ${size}px 'Segoe UI', Arial, sans-serif`;c.strokeStyle='#100b0d';c.lineWidth=2;c.strokeText(t,x,y+dy,max);c.fillStyle=color;c.fillText(t,x,y+dy,max)}
 line('SCOPRI IL SITO',96,-8,10,'#c7a99a',340);
 line('redrocleague.github.io',96,8,15,'#f1d8c8',340);
 c.textAlign='right';
 line('VIENI A TROVARCI · LA ROCCA DEL WARGAMING',right,-8,10,'#c7a99a',345);
 line('Corso del Guercino, 61a · 44042 Cento (FE)',right,8,12,'#f1d8c8',345);
 if(page){c.textAlign='center';line(page,540,0,11,'#c7a99a',70)}
 c.restore();
}
