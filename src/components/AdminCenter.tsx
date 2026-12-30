/* RR-7.42 */
/* RR-7.37 */
import AdminProfileEditor from './AdminProfileEditor'
import { DeckEditor } from './DeckBuilder'
import { Share2, ArrowLeft, Trash2, Layers, X } from 'lucide-react'
import '../styles/LeagueLaunch.css'
import { useEffect, useState } from 'react'
import { CalendarDays, Users, RefreshCw, Plus, Search, Pencil, ShieldCheck, UserRound, ChevronRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import '../styles/AdminCenter.css'
import '../styles/AdminEventGroups.css'
import { groupAdminEvents, type AdminEventGroupKey } from '../lib/adminEventGroups'
import RegistrationReview from './RegistrationReview'
import TestLive from './TestLive'

type EventRow = { tournament_type:'tuesday'|'saturday'|'standalone'|'test'; id:string; name:string; tournament_date:string; status:string; date_tbd:boolean; event_warning:string|null; bandai_url:string|null; youtube_live_url:string|null; twitch_live_url:string|null; youtube_url:string|null; meeting_time:string|null; start_time:string|null; entry_fee:number; venue_name:string; venue_address:string }
type Player = {id:string; nickname:string; bandai_id:string; is_active:boolean|null}
type Detail = {avatar_path:string|null;user_id:string; first_name:string; last_name:string; nickname:string; bandai_id:string}
const textFields = ['name','tournament_date','meeting_time','start_time','venue_name','venue_address','bandai_url','youtube_live_url','twitch_live_url','youtube_url','event_warning'] as const
const labels = ['Nome evento','Data prevista','Ritrovo','Start','Luogo','Indirizzo','Bandai TCG+ (facoltativo)','YouTube Live','Twitch Live','YouTube Replay','Warning / banner']
const linkFields = ['bandai_url','youtube_live_url','twitch_live_url','youtube_url'] as const

export default function AdminCenter({onChanged}:{onChanged:()=>void}) {
 const [tab,setTab]=useState<'events'|'players'>('events')
 const [events,setEvents]=useState<EventRow[]>([])
 const [openEventGroups,setOpenEventGroups]=useState<Record<AdminEventGroupKey,boolean>>({ongoing:true,upcoming:false,recovery:false,completed:false})
 const [players,setPlayers]=useState<Player[]>([])
 const [details,setDetails]=useState<Detail[]>([])
 const [avatars,setAvatars]=useState<Record<string,string>>({})
 const [live,setLive]=useState<EventRow|null>(null)
 const [review,setReview]=useState<EventRow|null>(null)
 const [draft,setDraft]=useState<EventRow|null>(null)
 const [player,setPlayer]=useState<Player|null>(null)
 const [managed,setManaged]=useState<Detail|null>(null)
 const [deleteTarget,setDeleteTarget]=useState<EventRow|null>(null)
 const [deleteText,setDeleteText]=useState('')
 const [deleteAck,setDeleteAck]=useState(false)
 const [deleteError,setDeleteError]=useState('')
 async function confirmDelete(){
  if(!deleteTarget||busy||!deleteAck||deleteText!=='ELIMINA')return
  setBusy(true);setDeleteError('')
  try{const {error}=await supabase.rpc('rr_admin_delete_event',{p_event:deleteTarget.id,p_expected_status:deleteTarget.status,p_confirmation:deleteText});if(error)throw error;setDeleteTarget(null);setMessage('Evento eliminato definitivamente.');onChanged();await load()}catch(e){setDeleteError((e as Error).message)}finally{setBusy(false)}
 }
 const [search,setSearch]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 async function load(){
  setBusy(true)
  try {
   const [a,b,c]=await Promise.all([
    supabase.from('tournaments').select('id,tournament_type,name,tournament_date,status,date_tbd,event_warning,bandai_url,youtube_live_url,twitch_live_url,youtube_url,meeting_time,start_time,entry_fee,venue_name,venue_address').order('tournament_date'),
    supabase.from('players').select('id,nickname,bandai_id,is_active').order('nickname').limit(1000),
    supabase.from('player_details').select('user_id,first_name,last_name,nickname,bandai_id,avatar_path').order('nickname').limit(1000)])
   if(a.error) throw a.error
   if(b.error) throw b.error
   if(c.error) throw c.error
   setEvents(a.data as EventRow[]);setPlayers(b.data as Player[]);setDetails(c.data as Detail[])
   const paths=Array.from(new Set((c.data as Detail[]).flatMap(p=>p.avatar_path?[p.avatar_path]:[])))
   setAvatars({})
   if(paths.length){
    const signed=await supabase.storage.from('player-avatars').createSignedUrls(paths,3600)
    const urls:Record<string,string>={}
    for(const item of signed.data??[]){if(item.path&&item.signedUrl&&!item.error)urls[item.path]=item.signedUrl}
    setAvatars(urls)
   }
  } catch(e){setMessage('Errore: '+(e as Error).message)}
  finally{setBusy(false)}
 }
 useEffect(()=>{void load()},[])
 async function saveEvent(){
  if(!draft||busy)return
  setMessage('')
  for(const k of linkFields){const value=draft[k]?.trim();if(value){try{if(new URL(value).protocol!=='https:')throw Error()}catch{setMessage('URL HTTPS non valido: '+k);return}}}
  if(!draft.name.trim()||!draft.tournament_date||!draft.venue_name.trim()||!draft.venue_address.trim()||!Number.isFinite(draft.entry_fee)||draft.entry_fee<0){setMessage('Compila correttamente i dati obbligatori.');return}
  const original=events.find(e=>e.id===draft.id)
  if(draft.id&&!original)return
  if(draft.status==='registration'&&draft.date_tbd){setMessage('Serve una data confermata per aprire le iscrizioni.');return}
  setBusy(true)
  try{
   const {id,status,...fields}=draft
   const payload:Record<string,unknown>={...fields,status}
   for(const k of linkFields)payload[k]=draft[k]?.trim()||null
   for(const k of ['meeting_time','start_time','event_warning'] as const)payload[k]=draft[k]||null
   if(status!==original?.status){
    if(status==='registration')payload.registration_opened_at=new Date().toISOString()
    if(status==='registration_closed')payload.registration_closed_at=new Date().toISOString()
   }
   const {data,error}=await (original?supabase.from('tournaments').update(payload).eq('id',id).eq('status',original.status):supabase.from('tournaments').insert({...payload,week_id:null})).select('id').single()
   if(error||!data)throw error||new Error('Evento non aggiornato')
   setDraft(null);setMessage('Evento salvato.');onChanged();await load()
  }catch(e){setMessage('Errore: '+(e as Error).message)}finally{setBusy(false)}
 }
 async function shareEvent(id:string){
  const u=new URL(import.meta.env.BASE_URL,location.origin);u.searchParams.set('registration',id);
  try{await navigator.clipboard.writeText(u.href);setMessage('Link evento copiato.')}catch{window.prompt('Copia il link evento:',u.href)}
 }
 async function deleteAccount(p:Detail){
  if(busy||!window.confirm(`Eliminare definitivamente l’account ${p.nickname}? Verranno eliminati i suoi mazzi e il profilo. Gli account con storico sono protetti.`))return;
  if(window.prompt('Digita ELIMINA ACCOUNT per confermare.')!=='ELIMINA ACCOUNT')return;
  setBusy(true);try{const q=await supabase.rpc('rr_delete_unused_player_account',{p_user:p.user_id});if(q.error)throw q.error;setManaged(null);await load();onChanged();setMessage('Account eliminato.')}catch(e){setMessage('Errore: '+(e as Error).message);window.alert((e as Error).message)}finally{setBusy(false)}
 }
 function newEvent(){setDraft({id:'',tournament_type:'test',name:'RedRoc Test Tournament',tournament_date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date()),status:'scheduled',date_tbd:false,event_warning:null,bandai_url:null,youtube_live_url:null,twitch_live_url:null,youtube_url:null,meeting_time:null,start_time:null,entry_fee:0,venue_name:'La Rocca del Wargaming',venue_address:'Corso del Guercino, 61a, 44042 Cento FE'})}
 async function eventAction(e:EventRow,action:'close'|'delete'){
  if(busy||!window.confirm(action==='delete'?`Eliminare definitivamente ${e.name} e i dati del torneo?`:`Chiudere il test ${e.name}?`))return;
  setBusy(true);try{const {error}=await supabase.rpc(action==='delete'?'rr_delete_independent_event':'rr_close_test_event',{p_event:e.id});if(error)throw error;setMessage(action==='delete'?'Evento eliminato.':'Test chiuso.');onChanged();await load()}catch(err){setMessage('Errore: '+(err as Error).message)}finally{setBusy(false)}
 }
 async function savePlayer(){
  if(!player||busy)return
  if(!player.nickname.trim()||!player.bandai_id.trim()){setMessage('Nickname e Membership ID obbligatori.');return}
  setBusy(true)
  try{
   const payload={nickname:player.nickname.trim(),bandai_id:player.bandai_id.trim(),is_active:player.is_active!==false}
   const q=player.id?supabase.from('players').update(payload).eq('id',player.id):supabase.from('players').insert(payload)
   const {error}=await q.select('id').single();if(error)throw error
   setPlayer(null);setMessage('Giocatore salvato.');await load();onChanged()
  }catch(e){setMessage('Errore: '+(e as Error).message)}finally{setBusy(false)}
 }
 function avatar(p:Detail|undefined, fallback:string){
  const url=p?.avatar_path?avatars[p.avatar_path]:undefined
  return <span className="rr-admin-avatar">{url?<img src={url} alt="" onError={e=>{e.currentTarget.style.display='none'}}/>:null}<span>{fallback.trim().split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join('')||<UserRound size={22}/>}</span></span>
 }
 const eventGroups=groupAdminEvents(events,new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date()))
 const groupDefinitions=[{id:'ongoing',title:'Eventi in corso',Icon:ShieldCheck},{id:'upcoming',title:'Prossimi eventi',Icon:CalendarDays},{id:'recovery',title:'Eventi da recuperare',Icon:RefreshCw},{id:'completed',title:'Eventi conclusi',Icon:CalendarDays}] as const
 const statusLabels:Record<string,string>={scheduled:'Programmata',registration:'Iscrizioni aperte',registration_closed:'Iscrizioni chiuse',ongoing:'In corso',completed:'Conclusa',cancelled:'Annullata'}
 if(managed)return <section className="rr-admin rr-admin-deck-management"><div className="rr-manage-heading"><button className="button" onClick={()=>{setManaged(null);void load()}}><ArrowLeft size={18}/> Player Management</button><div className="rr-admin-person">{avatar(managed,managed.nickname)}<div><small>GESTIONE DECKLIST · ADMIN</small><h2>{managed.nickname}</h2><p>{managed.first_name} {managed.last_name} · {managed.bandai_id}</p></div></div><button className="button rr-danger" disabled={busy} onClick={()=>void deleteAccount(managed)}><Trash2 size={17}/> Elimina account</button></div><p>Stai modificando i mazzi di questo account. Le decklist già consegnate ai tornei restano copie indipendenti.</p><AdminProfileEditor key={managed.user_id} profile={managed} onSaved={p=>{setManaged(p);void load();onChanged()}}/><DeckEditor key={managed.user_id} userId={managed.user_id} adminEditing/></section>
 if(live)return <TestLive eventId={live.id} isTest={live.tournament_type==='test'} name={live.name} date={live.date_tbd?"Data da definirsi":live.tournament_date} venue={live.venue_name} admin onClose={()=>setLive(null)} onChanged={()=>{void load();onChanged()}}/>
 return <section className="rr-admin">
  <header className="rr-admin-hero"><div><small><ShieldCheck size={16}/> REDROC · TOURNAMENT OPERATIONS</small><h1>ADMIN <span>CENTER</span></h1><p>Il centro di controllo della RedRoc League.</p></div><img className="rr-admin-brand" src={`${import.meta.env.BASE_URL}redroc-logo.png`} alt="RedRoc"/></header>
  <div className="rr-admin-stats"><div><CalendarDays/><span>Eventi configurati<strong>{events.length}</strong></span></div><div><Users/><span>Profili registrati<strong>{details.length}</strong></span></div><div><ShieldCheck/><span>Giocatori lega<strong>{players.length}</strong></span></div></div>
  <div className="rr-admin-tabs"><button className="button" onClick={()=>setTab('events')} aria-pressed={tab==='events'}><CalendarDays size={19}/> Event Management</button><button className="button" onClick={()=>setTab('players')} aria-pressed={tab==='players'}><Users size={19}/> Player Management</button><button className="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={17} className={busy?'rr-admin-spin':''}/> Aggiorna</button></div>
  {message&&<p role="status" className="rr-admin-warning">{message}</p>}
  {busy&&<p role="status">Operazione in corso…</p>}
  {tab==='events'&&<><div className="rr-admin-toolbar"><button className="button" disabled={busy} onClick={newEvent}><Plus size={19}/> Crea evento</button></div><div className="rr-admin-event-groups">{groupDefinitions.map(({id,title,Icon})=>{const items=eventGroups[id],open=openEventGroups[id];return <section className={'rr-admin-event-group'+(open?' is-open':'')} data-group={id} key={id}><button type="button" className="rr-admin-group-toggle" aria-expanded={open} aria-controls={'rr-admin-group-'+id} onClick={()=>setOpenEventGroups(prev=>({...prev,[id]:!prev[id]}))}><span className="rr-admin-group-icon" data-live={id==='ongoing'&&items.length>0}><Icon size={20}/></span><span className="rr-admin-group-title">{title}</span><span className="rr-admin-group-count" aria-label={items.length+' eventi'}>{items.length}</span><ChevronRight size={20} className="rr-admin-group-chevron"/></button><div id={'rr-admin-group-'+id} className="rr-admin-group-content" hidden={!open}>{open&&(items.length?<div className="rr-admin-list">{items.map(e=><article className="panel" key={e.id}><span className="rr-admin-status" data-state={e.status}>{statusLabels[e.status]||e.status}</span><strong>{e.name}</strong><small>{e.tournament_type==='test'?'TEST · Nessun punto lega':e.tournament_type==='standalone'?'Torneo indipendente':'RedRoc League'}</small><p><CalendarDays size={15}/> {e.date_tbd?'Data da definirsi':e.tournament_date}</p><button className="button" disabled={busy} onClick={()=>setDraft({...e})}><Pencil size={16}/> Modifica <ChevronRight size={15}/></button><button className="button" onClick={()=>setReview(e)}><Users size={16}/> Iscrizioni</button><button className="button" onClick={()=>void shareEvent(e.id)}><Share2 size={16}/> Condividi evento</button>{['registration','registration_closed','ongoing','completed'].includes(e.status)&&<button className="button" onClick={()=>setLive(e)}>Tournament Live</button>}{e.tournament_type==='test'&&['scheduled','registration','registration_closed'].includes(e.status)&&<button className="button" onClick={()=>void eventAction(e,'close')}>Chiudi test</button>}<button className="button rr-danger" disabled={busy} onClick={()=>{setDeleteTarget(e);setDeleteText('');setDeleteAck(false);setDeleteError('')}}><Trash2 size={16}/> Elimina evento</button></article>)}</div>:<p className="rr-admin-group-empty">Nessun evento in questa sezione.</p>)}</div></section>})}</div>
  {draft&&<div className="rr-admin-overlay"><section className="panel rr-admin-editor rr-event-editor" role="dialog" aria-modal="true" aria-label="Modifica evento"><div className="rr-edit-head"><div><small>REDROC · EVENT CONTROL</small><h2>{draft.id?'MODIFICA EVENTO':'CREA EVENTO'}</h2></div>{draft.id&&<button className="button" onClick={()=>void shareEvent(draft.id)}><Share2 size={17}/> Condividi evento</button>}<button className="button" aria-label="Chiudi" onClick={()=>setDraft(null)}><X size={18}/></button></div><div className="rr-event-fields">{!draft.id&&<label>Tipologia<select value={draft.tournament_type} onChange={e=>setDraft({...draft,tournament_type:e.target.value as EventRow['tournament_type']})}><option value="test">Evento di test</option><option value="standalone">Torneo indipendente</option></select></label>}{textFields.map((k,i)=><label key={k}>{labels[i]}<input type={k==='tournament_date'?'date':k==='meeting_time'||k==='start_time'?'time':linkFields.some(x=>x===k)?'url':'text'} value={draft[k]??''} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}<label>Quota €<input type="number" min="0" step=".01" value={draft.entry_fee} onChange={e=>setDraft({...draft,entry_fee:Number(e.target.value)})}/></label><label className="rr-admin-check"><input type="checkbox" checked={draft.date_tbd} onChange={e=>setDraft({...draft,date_tbd:e.target.checked})}/> Data da definirsi</label><label>Stato<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})} disabled={!['scheduled','registration','registration_closed'].includes(draft.status)}>{Array.from(new Set([draft.status,'scheduled','registration','registration_closed'])).map(v=><option key={v} value={v}>{statusLabels[v]??v}</option>)}</select></label></div><p>Lascia vuoto il link Bandai TCG+ per gestire le iscrizioni direttamente su RedRoc.</p><div className="rr-admin-tabs rr-editor-footer"><button className="button" disabled={busy} onClick={()=>void saveEvent()}>Salva evento</button><button className="button" disabled={busy} onClick={()=>setDraft(null)}>Annulla</button></div>{message&&<p role="status">{message}</p>}</section></div>}</>}
  {deleteTarget&&<div className="rr-admin-overlay"><section className="panel rr-admin-editor" role="dialog" aria-modal="true" aria-label="Eliminazione definitiva evento"><div className="rr-edit-head"><h2 style={{color:'#ff665b'}}><Trash2 size={22}/> ELIMINA EVENTO</h2><button className="button" disabled={busy} onClick={()=>setDeleteTarget(null)} aria-label="Chiudi"><X size={18}/></button></div><strong>{deleteTarget.name}</strong><p>{deleteTarget.tournament_date} · {statusLabels[deleteTarget.status]||deleteTarget.status}</p><p className="rr-admin-warning">Operazione irreversibile. Verranno rimossi iscrizioni, decklist del torneo, pairing, risultati e statistiche associate. I punti della lega potrebbero cambiare. Account e mazzi personali non verranno eliminati.</p><label className="rr-admin-check"><input type="checkbox" checked={deleteAck} disabled={busy} onChange={e=>setDeleteAck(e.target.checked)}/> Ho compreso le conseguenze.</label><label>Digita ELIMINA per confermare<input autoComplete="off" value={deleteText} disabled={busy} onChange={e=>setDeleteText(e.target.value)}/></label>{deleteError&&<p role="alert">{deleteError}</p>}<div className="rr-admin-tabs"><button className="button" disabled={busy} onClick={()=>setDeleteTarget(null)}>Annulla</button><button className="button rr-danger" disabled={busy||!deleteAck||deleteText!=='ELIMINA'} onClick={()=>void confirmDelete()}><Trash2 size={17}/> {busy?'Eliminazione…':'Elimina definitivamente'}</button></div></section></div>}
  {review&&<RegistrationReview eventId={review.id} name={review.name} details={details} avatars={avatars} onClose={()=>setReview(null)}/>}
  {tab==='players'&&<><div className="rr-admin-toolbar"><div className="rr-admin-search"><Search size={19}/><input aria-label="Cerca giocatore" placeholder="Cerca nome, nickname o Bandai ID" value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="button" disabled={busy} onClick={()=>setPlayer({id:'',nickname:'',bandai_id:'',is_active:true})}><Plus size={19}/> Aggiungi partecipante manuale</button></div><h2>Giocatori lega <small>{players.length}</small></h2>{!players.length&&<p className="rr-admin-empty">Nessun giocatore associato alla lega.</p>}<div className="rr-admin-list">{players.filter(p=>(p.nickname+' '+p.bandai_id).toLowerCase().includes(search.toLowerCase())).map(p=><article className="panel" key={p.id}><div className="rr-admin-person">{avatar(details.find(d=>d.bandai_id===p.bandai_id),p.nickname)}<div><strong>{p.nickname}</strong><p>{p.bandai_id} · {p.is_active===false?'Disattivato':'Attivo'}</p></div></div><button className="button" disabled={busy} onClick={()=>{const d=details.find(x=>x.bandai_id===p.bandai_id);if(d)setManaged(d);else setPlayer({...p})}}><Pencil size={16}/> Modifica <ChevronRight size={15}/></button></article>)}</div><h2>Profili registrati sul sito <small>{details.length}</small></h2><div className="rr-admin-list">{details.filter(p=>(p.first_name+' '+p.last_name+' '+p.nickname+' '+p.bandai_id).toLowerCase().includes(search.toLowerCase())).map(p=><article className="panel" key={p.user_id}><div className="rr-admin-person">{avatar(p,`${p.first_name} ${p.last_name}`)}<div><strong>{p.nickname||`${p.first_name} ${p.last_name}`}</strong><p>{p.first_name} {p.last_name}</p><small>Bandai ID · {p.bandai_id}</small></div></div><span className="rr-admin-status" data-state="registration">Account registrato</span><button className="button" onClick={()=>setManaged(p)}><Layers size={17}/> Modifica profilo e decklist <ChevronRight size={16}/></button></article>)}</div>{player&&<div className="rr-admin-overlay"><section className="panel rr-admin-editor" role="dialog" aria-modal="true" aria-label="Modifica giocatore"><h2>PLAYER DETAILS</h2><label>Nickname<input value={player.nickname} onChange={e=>setPlayer({...player,nickname:e.target.value})}/></label><label>Bandai ID<input value={player.bandai_id} onChange={e=>setPlayer({...player,bandai_id:e.target.value})}/></label><label className="rr-admin-check"><input type="checkbox" checked={player.is_active!==false} onChange={e=>setPlayer({...player,is_active:e.target.checked})}/> Attivo</label><div className="rr-admin-tabs"><button className="button" disabled={busy} onClick={()=>void savePlayer()}>Salva</button><button className="button" disabled={busy} onClick={()=>setPlayer(null)}>Annulla</button></div>{message&&<p role="status">{message}</p>}</section></div>}</>}
 </section>
}
