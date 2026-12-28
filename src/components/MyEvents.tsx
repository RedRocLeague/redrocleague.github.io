import {useEffect,useState} from 'react'
import {ChevronRight,CalendarDays,TrendingUp,CheckCircle2,ChevronDown,Clock,History,Layers} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import {supabase} from '../lib/supabase'
import type {Tournament} from '../lib/tournamentService'
import type {Registration} from './EventRegistration'
import {DeckPicker} from './VisualPicker'
import {LeaderVisual,useDeckArt} from './LiveDeckVisual'
import CompletedReports from './CompletedReports'
import '../styles/EventRegistration.css'
import '../styles/MyEvents.css'

type Entry={registration:Registration;event?:Tournament}
const PAGE_SIZE=8
const activeStates=new Set(['scheduled','registration','registration_closed','ongoing'])
const isActive=(entry:Entry)=>Boolean(entry.event&&activeStates.has(entry.event.status))
const dateKey=(entry:Entry)=>entry.event?.tournament_date||entry.registration.submitted_at.slice(0,10)
const monthNames=['GEN','FEB','MAR','APR','MAG','GIU','LUG','AGO','SET','OTT','NOV','DIC']
function dateParts(entry:Entry) {
  if(!entry.event)return {day:'—',month:'N/D',year:''}
  if(entry.event.date_tbd) return {day:'—',month:'TBD',year:''}
  const [year,month,day]=dateKey(entry).split('-')
  return {day:day||'—',month:monthNames[Number(month)-1]||'',year:year||''}
}
function displayDate(entry:Entry) {
  if(!entry.event)return 'Data evento non disponibile'
  if(entry.event.date_tbd)return 'Data da definirsi'
  const {day,month,year}=dateParts(entry)
  return [day,month,year].filter(Boolean).join(' ')
}
function eventStatus(event?:Tournament) {
  switch(event?.status) {
    case 'ongoing':return 'In corso'
    case 'registration':return 'Iscrizioni aperte'
    case 'registration_closed':return 'Iscrizioni chiuse'
    case 'scheduled':return 'In programma'
    case 'completed':return 'Concluso'
    case 'cancelled':return 'Annullato'
    default:return 'Non disponibile'
  }
}
function DateTile({entry}:{entry:Entry}) {
  const d=dateParts(entry)
  return <div className="rr-me-date" aria-label={displayDate(entry)}><strong>{d.day}</strong><span>{d.month}</span><small>{d.year}</small></div>
}

export default function MyEvents({events,onOpen}:{events:Tournament[];onOpen:(id:string)=>void}) {
  const {user,loading:authLoading}=useAuth()
  const userId=user?.id
  const [rows,setRows]=useState<Registration[]>([])
  const [owner,setOwner]=useState<string|undefined>(undefined)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [archiveOpen,setArchiveOpen]=useState(false)
  const [limit,setLimit]=useState(PAGE_SIZE)
  const [reportId,setReportId]=useState('')
  useEffect(()=>{
    let alive=true
    setRows([]);setOwner(undefined);setError('');setArchiveOpen(false);setLimit(PAGE_SIZE);setReportId('')
    if(!userId){setLoading(false);return}
    setLoading(true)
    async function load(){
      const all:Registration[]=[]
      try {
        for(let offset=0;;offset+=200){
          const q=await supabase.from('event_registrations').select('*').eq('user_id',userId!).order('submitted_at',{ascending:false}).order('tournament_id').range(offset,offset+199)
          if(!alive)return
          if(q.error)throw q.error
          all.push(...q.data as Registration[])
          if(q.data.length<200)break
        }
        if(alive){setRows(all);setOwner(userId)}
      }catch(e){if(alive)setError(e&&typeof e==='object'&&'message' in e?String(e.message):'Impossibile caricare i tuoi eventi.')}
      finally{if(alive)setLoading(false)}
    }
    void load()
    return()=>{alive=false}
  },[userId])
  const byId=new Map(events.map(e=>[e.tournament_id,e]))
  const entries:Entry[]=owner===userId&&userId?rows.map(registration=>({registration,event:byId.get(registration.tournament_id)})):[]
  const current=entries.filter(isActive).sort((a,b)=>Number(b.event?.status==='ongoing')-Number(a.event?.status==='ongoing')||dateKey(a).localeCompare(dateKey(b)))
  const past=entries.filter(e=>!isActive(e)).sort((a,b)=>dateKey(b).localeCompare(dateKey(a)))
  const visiblePast=archiveOpen?past.slice(0,limit):[]
  const {art}=useDeckArt(visiblePast.flatMap(({registration:r})=>r.deck_snapshot?[{...r,deck_snapshot:{...r.deck_snapshot,cards:[]}}]:[]))
  if(reportId&&userId&&owner===userId&&past.some(e=>e.event?.status==='completed'&&e.registration.tournament_id===reportId)){
    return <CompletedReports eventId={reportId} onBack={()=>setReportId('')}/>
  }
  return <section className="rr-enroll rr-my-events">
    <header className="rr-me-head">
      <small>REDROC · PLAYER AREA</small>
      <h1>MY <em>EVENTS</em></h1>
      <p>Le tue iscrizioni, le tue decklist e lo storico dei tornei.</p>
    </header>
    {authLoading||loading?<div className="rr-me-empty" role="status">Caricamento dei tuoi eventi…</div>:!user?<div className="rr-me-empty">Accedi al tuo account per vedere i tuoi eventi.</div>:error?<div className="rr-me-empty" role="alert">{error}</div>:<>
      <div className="rr-me-section-title"><CalendarDays size={18}/><h2>Eventi attivi</h2><span>{current.length}</span></div>
      {!current.length&&<div className="rr-me-empty">Nessun evento attivo al momento.</div>}
      {current.map(entry=>{
        const {event:e,registration:r}=entry
        return <article className="rr-me-current" key={r.tournament_id}>
          <div className="rr-me-current-top">
            <DateTile entry={entry}/>
            <div className="rr-me-current-copy">
              <span className="rr-me-state" data-state={e?.status}><i/>{eventStatus(e)}</span>
              <h2>{e?.name??'Evento'}</h2>
              <p>{displayDate(entry)}{e?.meeting_time?' · Ritrovo '+e.meeting_time.slice(0,5):''}{e?.start_time?' · Start '+e.start_time.slice(0,5):''}</p>
            </div>
          </div>
          {r.deck_snapshot?<DeckPicker decks={[r.deck_snapshot]} value={r.deck_snapshot.id} onChange={()=>{}} disabled/>:<div className="rr-me-no-deck"><Layers size={17}/> Decklist mancante</div>}
          <div className="rr-me-current-footer">
            <span className="rr-me-registration" data-confirmed={r.confirmed}>{r.confirmed?<CheckCircle2 size={17}/>:<Clock size={17}/>} {r.confirmed?'Iscrizione confermata':'Iscrizione in verifica'}</span>
            <button type="button" className="rr-enroll-button" onClick={()=>onOpen(r.tournament_id)}>Entra nella lobby <ChevronRight size={17}/></button>
          </div>
        </article>
      })}
      <div className="rr-me-archive">
        <button type="button" className="rr-me-archive-toggle" aria-expanded={archiveOpen} aria-controls="rr-me-past-list" onClick={()=>setArchiveOpen(v=>!v)}>
          <span className="rr-me-archive-icon"><History size={22}/></span>
          <span className="rr-me-archive-copy"><strong>Il tuo storico</strong><small>{past.length} {past.length===1?'evento passato':'eventi passati'}</small></span>
          <span className="rr-me-archive-action">{archiveOpen?'Nascondi':'Mostra'}</span>
          <ChevronDown className="rr-me-chevron" size={20}/>
        </button>
        {archiveOpen&&<div id="rr-me-past-list" className="rr-me-archive-panel">
          {past.length===0?<p className="rr-me-empty">Non ci sono ancora eventi passati.</p>:<ul className="rr-me-history-list">
            {visiblePast.map(entry=>{
              const {event:e,registration:r}=entry
              return <li className="rr-me-history-row" key={r.tournament_id}>
                <DateTile entry={entry}/>
                <div className="rr-me-history-copy"><strong>{e?.name??'Evento non disponibile'}</strong>
                  <span className="rr-me-history-status" data-state={e?.status}><i/>{eventStatus(e)}{e?.status==='completed'&&!r.confirmed?' · Iscrizione non confermata':''}</span>
                  <div className="rr-me-history-deck">{r.deck_snapshot?<><LeaderVisual deck={r.deck_snapshot} art={art}/><span className="rr-me-deck-name">{r.deck_snapshot.name}</span></>:<span>Decklist non consegnata</span>}</div>
                </div>
                {e?.status==='completed'&&<button type="button" className="rr-me-report" onClick={()=>setReportId(r.tournament_id)} aria-label={'Riguarda il metareport: '+e.name}><TrendingUp size={17}/><span>Riguarda il metareport</span></button>}
              </li>
            })}
          </ul>}
          {limit<past.length&&<button className="rr-me-more" type="button" onClick={()=>setLimit(n=>n+PAGE_SIZE)}>Mostra altri eventi <ChevronDown size={16}/> <span>{Math.min(limit,past.length)}/{past.length}</span></button>}
        </div>}
      </div>
    </>}
  </section>
}
