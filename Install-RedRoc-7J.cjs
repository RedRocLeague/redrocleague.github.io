const fs=require('fs');
const ap='src/App.tsx',ep='src/components/EventRegistration.tsx';
let s=fs.readFileSync(ap,'utf8'),e=fs.readFileSync(ep,'utf8');
const ai="import CompletedReports from './components/CompletedReports'",ei="import CompletedReports from './CompletedReports'";
const re=/\{page === 'meta' &&\s*renderComingSoon\(\s*'META ANALYTICS',\s*'Qui troverai i grafici dei leader, le decklist autorizzate e le statistiche del meta della lega\.'\s*\)\}/;
const marker=" if(user&&reg?.confirmed&&event.tournament_type==='test'";
if(!s.includes(ai)){
 if(!re.test(s)){console.error('App.tsx non corrisponde alla versione prevista: nessuna modifica applicata.');process.exit(1)}
 s=ai+'\n'+s.replace(re,"{page === 'meta' && <CompletedReports />}");
 if((s.match(/renderComingSoon\s*\(/g)||[]).length===1){const start=s.indexOf('  function renderComingSoon('),end=s.indexOf('  // APPLICATION LAYOUT',start);if(start<0||end<0){console.error('Funzione placeholder non riconosciuta.');process.exit(1)}const markerStart=s.lastIndexOf('  // ==========================================',end);s=s.slice(0,start)+s.slice(markerStart);}
}
if(!e.includes(ei)){if(!e.includes(marker)){console.error('EventRegistration.tsx non corrisponde: nessuna modifica applicata.');process.exit(1)}e=ei+'\n'+e.replace(marker," if(user&&event.tournament_type==='test'&&event.status==='completed')return <CompletedReports eventId={event.tournament_id} onBack={onBack}/>\n"+marker);}
fs.writeFileSync(ap,s,'utf8');fs.writeFileSync(ep,e,'utf8');console.log('Meta Analytics e report conclusi collegati.');
