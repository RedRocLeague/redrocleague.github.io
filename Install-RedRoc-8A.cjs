const fs=require('fs');const f='src/App.tsx';let s=fs.readFileSync(f,'utf8');
if(!s.includes("import './styles/LeagueLaunch.css'"))s="import './styles/LeagueLaunch.css'\n"+s;
const start=s.indexOf('<div className="ranking-switch">');const end=s.indexOf('<div className="search-box">',start);
if(!s.includes('rr-ranking-explainer')){
 if(start<0||end<0)throw Error('Ranking UI non riconosciuta: App.tsx non modificato');
 s=s.slice(0,start)+`<div className="rr-ranking-explainer">
 <button aria-pressed={rankingMode==='full'} onClick={()=>setRankingMode('full')}><strong><Trophy size={22}/> Tutti i punti</strong><small>Somma del miglior risultato di ogni settimana, bonus inclusi.</small></button>
 <button aria-pressed={rankingMode==='official'} onClick={()=>setRankingMode('official')}><strong><Crown size={22}/> Ufficiale</strong><small>Scarta le due peggiori settimane già disputate. Le settimane a zero contano.</small></button>
 </div>
`+s.slice(end);
 s=s.replace('return player.official_points','return player.adjusted_points').replace('return player.official_rank','return player.adjusted_rank').replace('`Classifica basata sulle migliori ${countedWeeks} settimane.`','`Classifica ufficiale: scarto delle ${seasonWeeks - countedWeeks} peggiori settimane disputate (anche a zero).`');
}
fs.writeFileSync(f,s,'utf8');console.log('Ranking UI collegata.');
