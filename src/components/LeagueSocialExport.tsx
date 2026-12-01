import {useState} from 'react'
import {Download} from 'lucide-react'
import {exportLeague} from '../lib/leagueSocial'
import type {LeagueSocialData} from '../lib/leagueSocial'
import '../styles/LeagueSocial.css'
export default function LeagueSocialExport({isAdmin,data}:{isAdmin:boolean;data:LeagueSocialData}){
 const [open,setOpen]=useState(false),[height,setHeight]=useState(1080),[limit,setLimit]=useState(8),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(!isAdmin||!(data.rows?.length||data.lines?.length))return null;
 return <div className="rr-league-social"><button type="button" title="Esporta Instagram" aria-label="Esporta Instagram" onClick={()=>setOpen(v=>!v)}><Download size={21}/></button>{open&&<div className="rr-league-social-menu"><strong>Instagram · Social Studio</strong><label>Formato<select value={height} onChange={e=>setHeight(Number(e.target.value))}><option value={1080}>Post · 1080 × 1080</option><option value={1350}>Verticale · 1080 × 1350</option><option value={1920}>Story · 1080 × 1920</option></select></label>{!!data.rows?.length&&<label>Contenuto<select value={limit} onChange={e=>setLimit(Number(e.target.value))}><option value={4}>Top 4</option><option value={8}>Top 8</option><option value={0}>Completa · più immagini</option></select></label>}<button disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await exportLeague(data,height,limit);setOpen(false)}catch(e){setError(e instanceof Error?e.message:'Export non riuscito')}finally{setBusy(false)}}}>{busy?'Generazione…':'Scarica PNG'}</button>{error&&<small role="alert">{error}</small>}<small>Consenti download multipli per classifiche lunghe.</small></div>}</div>
}
