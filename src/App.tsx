/* RR-7.44 */
import CompetitivePlayerSearch from './components/CompetitivePlayerSearch'
import {RankingAvatar,useRankingAvatars} from './components/RankingAvatar'
import './styles/LeagueLaunch.css'
import LeagueRace from './components/LeagueRace'
import LeagueHistory from './components/LeagueHistory'
import LeagueSocialExport from './components/LeagueSocialExport'
import CompletedReports from './components/CompletedReports'
import { useEffect, useState } from 'react'

import {
  Flame,
  Trophy,
  CalendarDays,
  Users,
  ChartPie,
  PlayCircle as Youtube,
  Shield,
  ChevronRight,
  ChevronsDown,
  Zap,
  Menu,
  X,
  RefreshCw,
  MapPin,
  Target,
  Swords,
  Clock,
  Crown,
  BookOpen,
  Handshake,
  Layers,
  MessageCircle,
  Radio,
} from 'lucide-react'

import { supabase } from './lib/supabase'
import { useAuth } from './contexts/AuthContext'

import DeckBuilder from './components/DeckBuilder'
import PlayerArea from './components/PlayerArea'
import AdminCenter from './components/AdminCenter'
import EventRegistration, {MyEvents} from './components/EventRegistration'

import TournamentCalendar from './components/TournamentCalendar'
import SeasonFinale from './components/SeasonFinale'
import {
  officialLinks,
  loadTournamentPlatform,
  getNextTournament,
  getTournamentTitle,
  tournamentStatuses,
  formatTournamentTime,
} from './lib/tournamentService'
import type {
  Tournament,
  LeagueSettings,
  SeasonFinaleData,
} from './lib/tournamentService'

import './App.css'
import './styles/Tournaments.css'
import './styles/VisualExperience.css'

// ==========================================
// RED ROC LEAGUE - TYPES
// ==========================================

type Season = {
  id: string
  name: string
  start_date: string
  end_date: string
  total_weeks: number
  counted_weeks: number
  points_per_win: number
  tuesday_bonus: number
  saturday_bonus: number
}

type Standing = {
  player_id: string
  nickname: string
  evaluated_weeks: number
  tournaments_played: number
  total_points: number
  adjusted_points: number
  official_points: number
  discarded_points: number
  full_rank: number
  adjusted_rank: number
  amw?: number | null
  omw?: number | null
  oomw?: number | null
  official_rank: number
}

type Page =
  | 'home'
  | 'leaderboard'
  | 'tournaments'
  | 'deckbuilder'
  | 'meta'
  | 'tv'
  | 'rules'
  | 'account'
  | 'admin'
  | 'my-events'
  | 'event-registration'

type RankingMode = 'full' | 'adjusted' | 'official'

// ==========================================
// NAVIGATION
// ==========================================

const navigation = [
  {
    id: 'home',
    label: 'Home',
    icon: Flame,
  },
  {
    id: 'leaderboard',
    label: 'Classifica',
    icon: Trophy,
  },
  {
    id: 'tournaments',
    label: 'Tornei',
    icon: CalendarDays,
  },
  {
    id: 'deckbuilder',
    label: 'Deck Builder',
    icon: Layers,
  },
  {
    id: 'meta',
    label: 'Meta Analytics',
    icon: ChartPie,
  },
  {
    id: 'tv',
    label: 'Red Roc TV',
    icon: Youtube,
  },
  {
    id: 'rules',
    label: 'Regolamento',
    icon: BookOpen,
  },
] as const

// ==========================================
// ANIMATED PARTICLES
// ==========================================

const particles = Array.from({ length: 48 }, (_, i) => ({
  left: `${(i * 37.17) % 100}%`,
  delay: `${-((i * 1.73) % 18)}s`,
  duration: `${9 + (i % 11)}s`,
  size: `${2 + (i % 4)}px`,
}))

// ==========================================
// DATE UTILITIES
// ==========================================

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(
    'it-IT',
    {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }
  )
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function ChallengeCountdown({ tournament, now }: { tournament: Tournament; now: number }) {
  if (!tournament.start_time || tournament.date_tbd) return null
  const time = tournament.start_time.slice(0,5)
  const civil = Date.parse(`${tournament.tournament_date}T${time}:00Z`)
  if (!Number.isFinite(civil)) return null
  const formatter = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Rome', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'})
  let target = civil
  for (let i=0;i<3;i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(target)).map(p=>[p.type,p.value]))
    const wall = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`)
    target += civil-wall
  }
  const seconds = Math.max(0, Math.floor((target-now)/1000))
  if (!seconds) return <p className="rr-countdown-label">Orario di inizio raggiunto</p>
  const values = [Math.floor(seconds/86400),Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60]
  return <div className="rr-countdown"><small>COUNTDOWN TO THE NEXT CHALLENGE</small><div>{values.map((v,i)=><div key={i}><strong>{String(v).padStart(2,'0')}</strong><span>{['GIORNI','ORE','MIN','SEC'][i]}</span></div>)}</div></div>
}

function App() {
  // ==========================================
  // AUTHENTICATION
  // ==========================================

  const { user, loading: authLoading } = useAuth()

  const [adminIdentity, setAdminIdentity] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    setAdminIdentity(null)
    if (user?.id) {
      const id = user.id
      void supabase.from('profiles').select('role').eq('id', id).maybeSingle().then(({data,error}) => {
        if (active && !error && (data?.role === 'admin' || data?.role === 'super_admin')) setAdminIdentity(id)
      })
    }
    return () => { active = false }
  }, [user?.id])
  const isAdmin = Boolean(user && adminIdentity === user.id)

  const [page, setPage] = useState<Page>(() => {
    if (new URLSearchParams(window.location.search).has('report')) return 'meta'
    if (new URLSearchParams(window.location.search).has('registration') || sessionStorage.getItem('rr-event-return')) return 'event-registration'
    if (new URLSearchParams(window.location.search).has('event')) return 'tournaments'
    return sessionStorage.getItem('redroc-auth-return') === 'account'
      ? 'account'
      : 'home'
  })

  useEffect(() => {
    const header = document.querySelector<HTMLElement>('header.header')
    if (!header) return
    const update = () => document.documentElement.style.setProperty('--rr-header-height', `${header.getBoundingClientRect().height}px`)
    update()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    observer?.observe(header)
    window.addEventListener('resize', update)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
      document.documentElement.style.removeProperty('--rr-header-height')
    }
  }, [])

  useEffect(() => {
    if (page !== 'home' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.rr-launch, .rr-home-stat, .rr-home-feature'))
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('rr-card-entered')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12 })
    cards.forEach(card => observer.observe(card))
    return () => observer.disconnect()
  }, [page, authLoading])

  useEffect(() => {
    if (user) {
      sessionStorage.removeItem('redroc-auth-return')
    }
  }, [user])

  // ==========================================
  // APPLICATION STATE
  // ==========================================

  const [season, setSeason] = useState<Season | null>(null)

  const [selectedEventId, setSelectedEventId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('event'))
  const [registrationId,setRegistrationId]=useState<string|null>(()=>new URLSearchParams(window.location.search).get('registration')||sessionStorage.getItem('rr-event-return'))
  useEffect(()=>{if(user)sessionStorage.removeItem('rr-event-return')},[user])
  function openRegistration(id:string){navigate('event-registration');setRegistrationId(id)}
  const [showSeasonFinale, setShowSeasonFinale] = useState(false)
  const [leagueSettings, setLeagueSettings] = useState<LeagueSettings>(officialLinks)
  const [seasonFinale, setSeasonFinale] = useState<SeasonFinaleData | null>(null)

  const [calendar, setCalendar] = useState<Tournament[]>([])
  const [independent,setIndependent]=useState<Tournament[]>([])
  const allEvents=[...calendar,...independent]

  const [standings, setStandings] = useState<Standing[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState('')

  const [menuOpen, setMenuOpen] = useState(false)
  const [avatar, setAvatar] = useState('')
  const [profileMenu, setProfileMenu] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [scrollMessage, setScrollMessage] = useState(0)
  const userId = user?.id
  useEffect(() => {
    let active = true
    setAvatar('')
    if (!userId) return
    async function refreshAvatar() {
      try {
        const { data, error } = await supabase.from('player_details').select('avatar_path').eq('user_id', userId).maybeSingle()
        if (error || !active) return
        if (!data?.avatar_path) { setAvatar(''); return }
        const result = await supabase.storage.from('player-avatars').createSignedUrl(data.avatar_path, 3600)
        if (active && !result.error) setAvatar(result.data?.signedUrl ?? '')
      } catch { /* keep fallback avatar */ }
    }
    void refreshAvatar()
    const timer = window.setInterval(refreshAvatar, 120000)
    window.addEventListener('focus', refreshAvatar)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refreshAvatar) }
  }, [userId, page])
  useEffect(() => {
    if (page !== 'home') return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    const messages = window.setInterval(() => setScrollMessage(v => (v + 1) % 3), 3400)
    return () => { window.clearInterval(timer); window.clearInterval(messages) }
  }, [page])
  useEffect(() => {
    function close(e: KeyboardEvent) { if (e.key === 'Escape') { setProfileMenu(false); setMenuOpen(false) } }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])

  const [rankingMode, setRankingMode] =
    useState<RankingMode>('full')
  const [raceOpen,setRaceOpen]=useState(false)
  const [historyOpen,setHistoryOpen]=useState(false)
  const rankingAvatars=useRankingAvatars()

  const [search, setSearch] = useState('')

  const [refreshKey, setRefreshKey] = useState(0)
  useEffect(()=>{let active=true;async function refresh(){const r=await supabase.from('v_independent_events').select('*').order('tournament_date');if(active)setIndependent(r.error?[]:r.data as Tournament[])}void refresh();const timer=window.setInterval(refresh,30000);return()=>{active=false;window.clearInterval(timer)}},[refreshKey,user?.id])

  // ==========================================
  // SUPABASE DATA LOADING
  // ==========================================

  useEffect(() => {
    let cancelled = false

    async function loadData(background = false) {
      if (!background) setLoading(true)
      setError('')

      try {
        const {
          data: seasonData,
          error: seasonError,
        } = await supabase
          .from('v_public_seasons')
          .select('*')
          .eq('is_active', true)
          .single()

        if (seasonError) {
          throw seasonError
        }

        if (!seasonData) {
          throw new Error('Stagione non trovata')
        }

        const [platform, standingsResponse] = await Promise.all([
          loadTournamentPlatform(seasonData.id),
          supabase.from('v_public_standings').select('*').eq('season_id', seasonData.id),
        ])
        if (standingsResponse.error) throw standingsResponse.error
        if (cancelled) return
        setSeason(seasonData as Season)
        setCalendar(platform.tournaments)
        setLeagueSettings(platform.settings)
        setSeasonFinale(platform.finale)
        setStandings((standingsResponse.data ?? []) as Standing[])

      } catch (err) {
        if (cancelled) {
          return
        }

        setError(
          typeof err === 'object' &&
          err !== null &&
          'message' in err
            ? String(err.message)
            : 'Impossibile caricare i dati'
        )

      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadData()
    const timer = window.setInterval(() => { void loadData(true) }, 5000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [refreshKey])

  // ==========================================
  // PAGE NAVIGATION
  // ==========================================

  function navigate(nextPage: Page) {
    const url = new URL(window.location.href)
    if(nextPage!=='event-registration' && url.searchParams.has('registration')) { url.searchParams.delete('registration'); window.history.replaceState(null, '', url) }
    if (url.searchParams.has('report')) { url.searchParams.delete('report'); window.history.replaceState(null, '', url) }
    if (url.searchParams.has('event')) { url.searchParams.delete('event'); window.history.replaceState(null, '', url) }
    setSelectedEventId(null)
    setShowSeasonFinale(false)
    setPage(nextPage)
    setMenuOpen(false)
    setProfileMenu(false)

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function openNextTournament(id: string) {
    navigate('tournaments')
    setSelectedEventId(id)
  }

  function openSeasonFinale() {
    navigate('tournaments')
    setShowSeasonFinale(true)
  }

  // ==========================================
  // RANKING ENGINE
  // ==========================================

  function getPoints(player: Standing, mode: RankingMode = rankingMode) {
    if (mode === 'adjusted') {
      return player.adjusted_points
    }

    if (mode === 'official') {
      return player.adjusted_points
    }

    return player.total_points
  }

  function getRank(player: Standing, mode: RankingMode = rankingMode) {
    if (mode === 'adjusted') {
      return player.adjusted_rank
    }

    if (mode === 'official') {
      return player.adjusted_rank
    }

    return player.full_rank
  }

  // ==========================================
  // SEASON DATA
  // ==========================================

  const nextTournament = getNextTournament(calendar)

  const completedTournaments = calendar.filter(
    (event) => event.status === 'completed'
  ).length

  const filteredStandings = [...standings]
    .sort(
      (a, b) =>
        getRank(a) - getRank(b) ||
        a.nickname.localeCompare(b.nickname)
    )
    .filter((player) =>
      player.nickname
        .toLowerCase()
        .includes(search.toLowerCase())
    )

  const seasonWeeks = season?.total_weeks ?? 10

  const countedWeeks = season?.counted_weeks ?? 8

  // ==========================================
  // LEADERBOARD
  // ==========================================

  function renderLeaderboard() {
    return (
      <section className="content-section">

        <div className="section-heading">
          <div className="eyebrow">
            <Trophy size={17} />
            Competitive rankings
          </div>

          <h2>
            CLASSIFICA <span>GENERALE</span>
          </h2>

          <p>
            Segui la tua scalata verso la vetta
            della Red Roc League.
          </p>
        </div>

        <div className={`panel leaderboard-panel ${raceOpen?'rr-race-active':''}`}>

          <div className="table-toolbar">

            <div className="rr-ranking-explainer">
 <button aria-pressed={!historyOpen&&!raceOpen&&rankingMode==='full'} onClick={()=>{setHistoryOpen(false);setRaceOpen(false);setRankingMode('full')}}><strong><Trophy size={22}/> Tutti i punti</strong><small>Miglior risultato settimanale + tutti i bonus partecipazione.</small></button>
 <button aria-pressed={!historyOpen&&!raceOpen&&rankingMode==='official'} onClick={()=>{setHistoryOpen(false);setRaceOpen(false);setRankingMode('official')}}><strong><Crown size={22}/> Ufficiale</strong><small>Scarta i due peggiori risultati competitivi. Tutti i bonus restano validi; le settimane a zero contano.</small></button>
 <button className="rr-race-tab" aria-pressed={raceOpen} onClick={()=>{setHistoryOpen(false);setRaceOpen(true)}}><strong><Trophy size={22}/> Corsa alla vetta</strong><small>Il percorso competitivo, settimana dopo settimana.</small></button>
 <button className="rr-history-tab" aria-pressed={historyOpen} onClick={()=>{setRaceOpen(false);setHistoryOpen(true)}}><strong><CalendarDays size={22}/> League History</strong><small>Risultati e bonus di ogni tappa.</small></button>
</div>
{!historyOpen && !raceOpen && <CompetitivePlayerSearch players={[...standings].sort((a,b)=>getRank(a)-getRank(b)).map(p=>({id:p.player_id,name:p.nickname,avatar:rankingAvatars[p.player_id],rank:getRank(p),points:getPoints(p)}))} value={search} onChange={setSearch}/> }

          </div>

          {historyOpen ? (season ? <LeagueHistory seasonId={season.id} calendar={calendar} players={standings.map(p=>({...p,historyOfficialPoints:getPoints(p,'official'),historyOfficialRank:getRank(p,'official')}))} avatars={rankingAvatars} seasonWeeks={seasonWeeks} countedWeeks={countedWeeks}/> : <p>Stagione non disponibile.</p>) : raceOpen ? (season ? <LeagueRace seasonId={season.id} seasonWeeks={seasonWeeks} countedWeeks={countedWeeks} isAdmin={isAdmin} avatars={rankingAvatars} standings={standings}/> : <p>Stagione non disponibile.</p>) : <>
<LeagueSocialExport isAdmin={isAdmin} data={{title:rankingMode==='full'?'TUTTI I PUNTI':'CLASSIFICA UFFICIALE',subtitle:rankingMode==='full'?'Migliori risultati settimanali':'Due risultati competitivi scartati · bonus inclusi',rows:[...standings].sort((a,b)=>getRank(a)-getRank(b)||a.nickname.localeCompare(b.nickname)).map(p=>({rank:getRank(p),name:p.nickname,avatar:rankingAvatars[p.player_id],points:getPoints(p),played:p.tournaments_played,discarded:p.total_points-getPoints(p)}))}}/>
<p className="table-description">
            {rankingMode === 'full'
              ? 'Migliori risultati settimanali + tutti i bonus partecipazione.'
              : rankingMode === 'adjusted'
                ? 'Scarto anticipato dei peggiori risultati competitivi; tutti i bonus sono conservati.'
                : `Classifica ufficiale: scarto delle ${seasonWeeks - countedWeeks} peggiori risultati competitivi (anche a zero). Tutti i bonus partecipazione sono conservati.`}
          </p>

          {!search && standings.length>0 && <div className="rr-hof-podium">{filteredStandings.filter(p=>getRank(p)<=3).slice(0,4).map(p=><article key={p.player_id} className={`rr-hof-hero place-${getRank(p)}`}><small>{getRank(p)===1?'LEAGUE LEADER':`RANK ${getRank(p)}`}</small><RankingAvatar name={p.nickname} url={rankingAvatars[p.player_id]}/><strong>{p.nickname}</strong><b>{getPoints(p)} <small>PT</small></b></article>)}</div>}
          <div className="table-scroll rr-hof-table">
            <table className="ranking-table rr-competitive-table">

              <thead>
                <tr>
                  <th>POS.</th>
                  <th>PLAYER</th>
                  <th>TORNEI</th>
                  <th>SCARTATI</th>
                  <th>PUNTI</th>
                </tr>
              </thead>

              <tbody>

                {filteredStandings.map((player) => (
                  <tr key={player.player_id} className={`rr-standing place-${getRank(player)}`}>

                    <td>
                      <span
                        className={`rank rank-${getRank(player)}`}
                      >
                        {getRank(player) === 1 && (
                          <Crown size={16} />
                        )}

                        {getRank(player)}°
                      </span>
                    </td>

                    <td className="player-name">
                      <span className="rr-hof-player"><RankingAvatar name={player.nickname} url={rankingAvatars[player.player_id]}/><span className="rr-competitive-identity"><span>{player.nickname}</span><span className="rr-competitive-stats">{(['amw','omw','oomw'] as const).map(key=>{const raw=player[key];const v=raw==null?null:Number(raw)*100;return <span key={key} title={key==='amw'?'Actual Match Win':key==='omw'?'Opponent Match Win · primo spareggio':'Opponent Opponent Match Win · secondo spareggio'}><small>{key.toUpperCase()}</small><b>{v===null?'—':`${v.toLocaleString('it-IT',{maximumFractionDigits:1})}%`}</b><i><em style={{width:`${v===null?0:Math.min(100,Math.max(0,v))}%`}}/></i></span>})}</span></span></span>
                    </td>

                    <td>
                      {player.tournaments_played}
                    </td>

                    <td>
                      {player.total_points - getPoints(player)}
                    </td>

                    <td className="points">
                      {getPoints(player)}
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {filteredStandings.length === 0 && (
            <div className="empty-state">

              <Trophy size={48} />

              <h3>
                {loading
                  ? 'Caricamento classifica...'
                  : error
                    ? 'Classifica non disponibile'
                    : search
                      ? 'Nessun giocatore trovato'
                      : 'La leggenda deve ancora iniziare'}
              </h3>

              <p>
                {loading || error
                  ? 'Attendi il caricamento o aggiorna i dati.'
                  : search
                    ? 'Prova a cercare un altro nickname.'
                    : 'La classifica verrà aggiornata dopo la pubblicazione dei primi risultati.'}
              </p>

            </div>
          )}

        </>}
</div>

      </section>
    )
  }

  // ==========================================
  // TOURNAMENT CALENDAR
  // ==========================================

  function renderCalendar() {
    if (!season) {
      return (
        <section className="content-section">
          <div className="panel empty-state">
            <CalendarDays size={45} />
            <h3>{loading ? 'Caricamento calendario...' : 'Calendario non disponibile'}</h3>
          </div>
        </section>
      )
    }
    return (
      <><TournamentCalendar
        seasonId={season.id}
        initialTournamentId={selectedEventId}
        showFinale={showSeasonFinale}
        tuesdayBonus={season.tuesday_bonus}
        saturdayBonus={season.saturday_bonus}
        registrationReady={true}
        onRegister={event=>openRegistration(event.tournament_id)}
      /><section className="rr-enroll"><header><small>REDROC · SPECIAL EVENTS</small><h1>TORNEI INDIPENDENTI</h1></header>{independent.map(e=><article key={e.tournament_id}><CalendarDays/><h2>{e.name}</h2><p>{e.tournament_type==='test'?'TEST · Nessun punto lega':'Evento indipendente'} · {e.tournament_date}</p><button className="rr-enroll-button" onClick={()=>openRegistration(e.tournament_id)}>Dettagli evento</button><button className="rr-enroll-button secondary" onClick={()=>{const u=new URL(import.meta.env.BASE_URL,location.origin);u.searchParams.set('registration',e.tournament_id);void navigator.clipboard.writeText(u.href)}}>Copia link</button></article>)}</section></>
    )
  }

  // ==========================================
  // HOMEPAGE
  // ==========================================

  function renderHome() {
    return (
      <>

        <section className="hero rr-responsive-hero">
          <div className="rr-hero-fold">
          <div className="hero-content">

            <div className="hero-tag">
              <Flame size={17} />
              ONE PIECE CARD GAME
            </div>

            <div className="season-label">
              OFFICIAL COMPETITIVE LEAGUE
            </div>

            <h1 className="hero-title">
              REDROC
              <br />
              <span>LEAGUE</span>
            </h1>

            <p className="hero-motto rr-hero-challenge">
              <span>UN CASE IN PALIO.</span>
              <span>UN SOLO VINCITORE.</span>
              <strong>SARAI TU?</strong>
            </p>

            <button className="rr-scroll-cue" onClick={() => document.getElementById('rr-next-challenge')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })} aria-label="Scopri i prossimi appuntamenti">
              <span key={scrollMessage}>{['SCOPRI I PROSSIMI APPUNTAMENTI', 'PARTECIPA ALLA PROSSIMA TAPPA', 'LA PROSSIMA SFIDA TI ASPETTA'][scrollMessage]}</span>
              <ChevronsDown size={25} aria-hidden="true" />
            </button>
          </div>
          {/* OFFICIAL PARTNERSHIP */}

          <div className="hero-art">

            <div className="partnership-heading">

              <span className="partnership-line" />

              <span className="partnership-label">
                <Handshake size={15} />

                OFFICIAL PARTNERSHIP
              </span>

              <span className="partnership-line" />

            </div>

            <div className="partnership-logos">

              {/* REDROC TEAM */}

              <div className="partner redroc-partner">

                <div className="logo-aura" />

                <div className="energy-ring ring-one" />
                <div className="energy-ring ring-two" />
                <div className="energy-ring ring-three" />

                <div className="fire-orbit fire-orbit-one" />
                <div className="fire-orbit fire-orbit-two" />

                <img
                  className="hero-logo"
                  src="/redroc-logo.png"
                  alt="RedRoc Team"
                />

              </div>

              {/* PARTNERSHIP CROSS */}

              <div
                className="partnership-cross"
                aria-hidden="true"
              >
                <span>×</span>
              </div>

              {/* LA ROCCA DEL WARGAMING */}

              <div className="partner rocca-partner">

                <div className="rocca-aura" />

                <img
                  className="rocca-logo"
                  src="/larocca-logo.png"
                  alt="La Rocca del Wargaming"
                />

              </div>

            </div>

            <div className="partnership-caption">

              <strong>REDROC TEAM</strong>

              <span>×</span>

              <strong>
                LA ROCCA DEL WARGAMING
              </strong>

            </div>

            <div className="partnership-subtitle">
              UN'UNICA PASSIONE. UNA NUOVA SFIDA.
            </div>

          </div>
          </div>
          <div className="rr-hero-links">
            <div className="rr-launch-grid">
              {!authLoading && <button className="rr-launch rr-launch-player" onClick={() => navigate('account')}>
                <div className="rr-launch-icon">{user && avatar ? <img src={avatar} alt="" onError={() => setAvatar('')} /> : <Users size={26} />}</div>
                <div><small>YOUR COMPETITIVE JOURNEY</small><strong>{user ? 'My Player Area' : 'Iscriviti alla League'}</strong><p>Il tuo profilo. Le tue sfide. La tua storia.</p></div><ChevronRight className="rr-launch-arrow" />
              </button>}
              {[
                {id:'leaderboard' as Page, icon:Trophy, title:'Ranking', desc:'Conquista la vetta.', tone:'gold'},
                {id:'tournaments' as Page, icon:CalendarDays, title:'Tornei', desc:'La prossima sfida.', tone:'fire'},
                {id:'deckbuilder' as Page, icon:Layers, title:'Deck Builder', desc:'Build. Test. Dominate.', tone:'red'},
                {id:'tv' as Page, icon:Youtube, title:'Red Roc TV', desc:'Vivi la competizione.', tone:'fire'},
              ].map(item => <button key={item.id} className={`rr-launch rr-launch-${item.tone}`} onClick={() => navigate(item.id)}><item.icon size={25}/><strong>{item.title}</strong><p>{item.desc}</p><ChevronRight className="rr-launch-arrow" size={17}/></button>)}
              <a className="rr-launch rr-launch-community" href={leagueSettings.whatsapp_url} target="_blank" rel="noopener noreferrer"><MessageCircle size={25}/><div><strong>Join the community</strong><p>WhatsApp · La Rocca del Wargaming</p></div><ChevronRight className="rr-launch-arrow"/></a>
            </div>

            <p className="rr-prize-note">Win a Case subordinato al raggiungimento del numero minimo di partecipanti previsto.</p>
            <div className="season-dates">
              <CalendarDays size={17} />

              {season
                ? `${formatDate(season.start_date)} — ${formatDate(season.end_date)}`
                : 'Season 01'}
            </div>

          </div>
        </section>

        {/* LEAGUE STATISTICS */}

        <section className="stats-grid">

          {[
            {
              label: 'Settimane',
              value: seasonWeeks,
              icon: CalendarDays,
            },
            {
              label: 'Tornei disputati',
              value: `${completedTournaments}/${calendar.length}`,
              icon: Swords,
            },
            {
              label: 'Giocatori in classifica',
              value: standings.length,
              icon: Users,
            },
            {
              label: 'Settimane valide',
              value: `${countedWeeks}/${seasonWeeks}`,
              icon: Target,
            },
          ].map((stat) => (
            <article
              className="panel stat-card rr-home-stat"
              key={stat.label}
            >

              <stat.icon size={25} />

              <span>{stat.label}</span>

              <strong>
                {loading ? '—' : stat.value}
              </strong>

            </article>
          ))}

        </section>

        {/* NEXT TOURNAMENT */}

        <section className="next-event panel rr-next-challenge" id="rr-next-challenge">
          <div className="event-content">
            <div className="eyebrow"><Flame size={17} /> NEXT STORE TOURNAMENT</div>
            <h2>{nextTournament ? `WEEK ${String(nextTournament.week_number).padStart(2, '0')}` : 'PROSSIMA SFIDA'}</h2>
            <h3>{nextTournament ? getTournamentTitle(nextTournament) : 'Nessuna prossima tappa programmata'}</h3>
            {nextTournament && (
              <>
                <div className="rr-home-next-status">
                  <span className={`rr-status rr-status-${tournamentStatuses[nextTournament.status].color}`}>
                    <i />{tournamentStatuses[nextTournament.status].label}
                  </span>
                </div>
                <p className="event-date"><CalendarDays size={18} /> {nextTournament.date_tbd ? 'Data da definirsi' : formatDate(nextTournament.tournament_date)}</p>
                <div className="rr-home-event-times">
                  <span><Clock size={17} /> Ritrovo: {formatTournamentTime(nextTournament.meeting_time)}</span>
                  <span><Swords size={17} /> Start: {formatTournamentTime(nextTournament.start_time)}</span>
                </div>
              </>
            )}
            <div className="rr-location">
              <MapPin size={20} />
              <div>
                <strong>{nextTournament?.venue_name ?? leagueSettings.venue_name}</strong>
                <a href={nextTournament?.maps_url ?? leagueSettings.maps_url} target="_blank" rel="noopener noreferrer">
                  {nextTournament?.venue_address ?? leagueSettings.venue_address}
                </a>
              </div>
            </div>
          </div>
          <div className="next-event-right">
            {nextTournament && <ChallengeCountdown tournament={nextTournament} now={now} />}
            <Swords size={90} strokeWidth={1.1} />
            <button className="button button-primary" disabled={!nextTournament}
              onClick={() => { if (nextTournament) openNextTournament(nextTournament.tournament_id) }}>
              Scopri la prossima tappa <ChevronRight size={18} />
            </button>
          </div>
        </section>

        <SeasonFinale finale={seasonFinale} onExplore={openSeasonFinale} />

        {/* COMPETITIVE HUB */}

        <section className="content-section">

          <div className="section-heading">

            <div className="eyebrow">
              <Zap size={17} />

              Red Roc ecosystem
            </div>

            <h2>
              THE <span>COMPETITIVE HUB</span>
            </h2>

          </div>

          <div className="feature-grid">

            {[
              {
                id: 'leaderboard' as Page,
                icon: Trophy,
                name: 'LEADERBOARD',
                description:
                  'La classifica generale della stagione.',
              },
              {
                id: 'deckbuilder' as Page,
                icon: Layers,
                name: 'DECK BUILDER',
                description:
                  'Build, import, edit and manage your One Piece Card Game decks.',
              },
              {
                id: 'meta' as Page,
                icon: ChartPie,
                name: 'META ANALYTICS',
                description:
                  'Leader, decklist e analisi competitive.',
              },
              {
                id: 'tv' as Page,
                icon: Youtube,
                name: 'RED ROC TV',
                description:
                  'Dirette, replay e feature match.',
              },
              {
                id: 'account' as Page,
                icon: Users,
                name: 'PLAYER AREA',
                description: user
                  ? 'Manage your player profile.'
                  : 'Join the league and start your competitive journey.',
              },
            ].map((feature) => (
              <button
                className="panel feature-card rr-home-feature"
                key={feature.id}
                onClick={() => navigate(feature.id)}
              >

                <feature.icon size={32} />

                <h3>{feature.name}</h3>

                <p>{feature.description}</p>

                <span>
                  Esplora

                  <ChevronRight size={17} />
                </span>

              </button>
            ))}

          </div>

        </section>

      </>
    )
  }

  // ==========================================
  // LEAGUE RULES
  // ==========================================

  function renderRules() {
    return (
      <section className="content-section">

        <div className="section-heading">

          <div className="eyebrow">
            <Shield size={17} />

            Competitive rules
          </div>

          <h2>
            REGOLAMENTO <span>LEGA</span>
          </h2>

        </div>

        <div className="feature-grid">

          {[
            {
              title: 'Formato',
              value: `${seasonWeeks} settimane`,
              text:
                'Due appuntamenti settimanali, martedì e sabato.',
            },
            {
              title: 'Vittoria',
              value: `${season?.points_per_win ?? 3} PT`,
              text:
                'Ogni vittoria contribuisce al punteggio del torneo.',
            },
            {
              title: 'Martedì',
              value: `+${season?.tuesday_bonus ?? 2} PT`,
              text:
                'Bonus partecipazione al torneo del martedì.',
            },
            {
              title: 'Sabato',
              value: `+${season?.saturday_bonus ?? 1} PT`,
              text:
                'Bonus partecipazione al torneo del sabato.',
            },
            {
              title: 'Risultato settimanale',
              value: 'BEST RESULT',
              text:
                'Conta il miglior punteggio tra i due tornei della settimana.',
            },
            {
              title: 'Classifica finale',
              value: `BEST ${countedWeeks}`,
              text:
                'Contano i migliori risultati competitivi delle settimane previste; i bonus di partecipazione vengono conservati per tutte le settimane.',
            },
          ].map((rule) => (
            <article
              className="panel rule-card"
              key={rule.title}
            >

              <span>{rule.title}</span>

              <h3>{rule.value}</h3>

              <p>{rule.text}</p>

            </article>
          ))}

        </div>

      </section>
    )
  }

  // ==========================================
  // RED ROC TV
  // ==========================================

  function renderTV() {
    const videos = calendar.filter(
      (event) => event.tournament_type === 'tuesday' && event.status === 'completed' && event.youtube_replay_url
    )

    return (
      <section className="content-section">

        <div className="section-heading">

          <div className="eyebrow">
            <Youtube size={17} />

            Official broadcasting
          </div>

          <h2>
            RED ROC <span>TV</span>
          </h2>

          <p>
            Dirette e replay della competizione.
          </p>

        </div>

        <div className="hero-actions" style={{ marginBottom: 24 }}>
          <a className="rr-platform rr-youtube" href={leagueSettings.youtube_url} target="_blank" rel="noopener noreferrer"><Youtube size={22} /> YouTube</a>
          <a className="rr-platform rr-twitch" href={leagueSettings.twitch_url} target="_blank" rel="noopener noreferrer"><Radio size={22} /> Twitch</a>
        </div>

        {videos.length === 0 ? (

          <div className="panel empty-state">

            <Youtube size={60} />

            <h3>
              Le prossime battaglie saranno in diretta
            </h3>

            <p>
              I collegamenti alle trasmissioni YouTube
              verranno pubblicati in questa sezione.
            </p>

          </div>

        ) : (

          <div className="feature-grid">

            {videos.map((event) => (
              <a
                className="panel video-card"
                key={event.tournament_id}
                href={event.youtube_replay_url!}
                target="_blank"
                rel="noopener noreferrer"
              >

                <Youtube size={40} />

                <h3>{event.name}</h3>

                <p>
                  {formatDate(event.tournament_date)}
                </p>

                Guarda su YouTube

              </a>
            ))}

          </div>

        )}

      </section>
    )
  }

  // ==========================================
  // COMING SOON
  // ==========================================

  // ==========================================
  // APPLICATION LAYOUT
  // ==========================================

  return (
    <div className="app-shell">

      {/* AMBIENT LIGHTS */}

      <div className="ambient-light ambient-left" />
      <div className="ambient-light ambient-right" />

      {/* ANIMATED EMBERS */}

      <div
        className="embers"
        aria-hidden="true"
      >

        {particles.map((particle, i) => (
          <span
            key={i}
            className="ember"
            style={{
              left: particle.left,
              width: particle.size,
              height: particle.size,
              animationDelay: particle.delay,
              animationDuration: particle.duration,
            }}
          />
        ))}

      </div>

      {/* HEADER */}

      <header className="header">

        <div className="header-inner">

          {/* RED ROC BRAND */}

          <button
            className="brand"
            onClick={() => navigate('home')}
          >

            <img
              src="/redroc-logo.png"
              alt="RedRoc Team"
            />

            <div className="brand-text">

              <strong>
                REDROC <span>LEAGUE</span>
              </strong>

              <small>
                OFFICIAL COMPETITIVE PLATFORM
              </small>

            </div>

          </button>

          {/* MAIN NAVIGATION */}

          <nav
            className={`navigation ${menuOpen ? 'open' : ''}`}
          >

            {navigation.map((item) => (
              <button
                key={item.id}
                className={
                  page === item.id ? 'active' : ''
                }
                onClick={() => navigate(item.id)}
              >

                <item.icon size={17} />

                {item.label}

              </button>
            ))}
            {user && <button className={page === 'my-events' ? 'active' : ''} onClick={() => navigate('my-events')}><CalendarDays size={17}/> My Events</button>}
            {isAdmin && <button className={page === 'admin' ? 'active' : ''} onClick={() => navigate('admin')}><Shield size={17}/> Admin Center</button>}

          </nav>

          {/* AUTHENTICATION / PLAYER AREA */}

          <div className="rr-profile-wrap">
            <button className={`account-button ${user ? 'rr-authenticated' : ''}`} onClick={() => { if (user) { setProfileMenu(v => !v); setMenuOpen(false) } else navigate('account') }} aria-label={user ? 'Menu personale' : 'Join or Login'} aria-expanded={user ? profileMenu : undefined}>
              {user ? <div className="rr-avatar">{avatar ? <img src={avatar} alt="" onError={() => setAvatar('')} /> : <Users size={21}/>}<i/></div> : <Users size={19}/>}
              <span>{authLoading ? 'Loading...' : user ? 'Player Area' : 'Join / Login'}</span>
            </button>
            {user && profileMenu && <><button className="rr-profile-dismiss" aria-label="Chiudi menu personale" onClick={() => setProfileMenu(false)}/><div className="rr-profile-menu"><small>PLAYER ACCESS</small><button onClick={() => navigate('account')}><Users size={18}/> My Player Area</button><button onClick={() => navigate('my-events')}><CalendarDays size={18}/> My Events</button><button onClick={() => navigate('deckbuilder')}><Layers size={18}/> My Decklists</button><button onClick={() => navigate('tournaments')}><CalendarDays size={18}/> Tornei</button></div></>}
          </div>

          {/* MOBILE NAVIGATION */}

          <button
            className="mobile-menu"
            aria-label="Apri o chiudi menu"
            aria-expanded={menuOpen}
            onClick={() => { setMenuOpen(!menuOpen); setProfileMenu(false) }}
          >

            {menuOpen ? <X /> : <Menu />}

          </button>

        </div>

        <div className="header-neon" />

      </header>

      {/* MAIN CONTENT */}

      <main className="main-content">

        {/* DATABASE ERROR */}

        {error && (
          <div className="error-banner">

            Errore di connessione: {error}

            <button
              onClick={() =>
                setRefreshKey((key) => key + 1)
              }
            >

              <RefreshCw size={16} />

              Riprova

            </button>

          </div>
        )}

        {/* HOME */}

        {page === 'home' && renderHome()}

        {/* LEADERBOARD */}

        {page === 'leaderboard' && renderLeaderboard()}

        {/* TOURNAMENT CALENDAR */}

        {page === 'tournaments' && renderCalendar()}

        {/* DECK BUILDER */}

        {page === 'deckbuilder' && <DeckBuilder />}

        {/* META ANALYTICS */}

        {page === 'meta' && <CompletedReports eventId={new URLSearchParams(window.location.search).get('report') ?? undefined} onBack={new URLSearchParams(window.location.search).has('report') ? () => navigate('tournaments') : undefined} />}

        {/* RED ROC TV */}

        {page === 'tv' && renderTV()}

        {/* LEAGUE RULES */}

        {page === 'rules' && renderRules()}

        {page === 'admin' && (isAdmin ? <AdminCenter onChanged={() => setRefreshKey(v => v + 1)} /> : <p>Accesso amministrativo richiesto.</p>)}

        {page === 'my-events' && <MyEvents events={allEvents} onOpen={openRegistration}/>}
        {page === 'event-registration' && (allEvents.find(e=>e.tournament_id===registrationId) ? <EventRegistration key={`${registrationId}-${user?.id??'guest'}`} event={allEvents.find(e=>e.tournament_id===registrationId)!} onBack={()=>navigate('tournaments')} onProfile={()=>navigate('account')} onDecks={()=>navigate('deckbuilder')} onRegistered={()=>navigate('my-events')}/> : <p>{loading?'Caricamento evento…':'Evento non disponibile'}</p>)}
        {/* PLAYER AREA */}

        {page === 'account' && (
          <PlayerArea
            key={user?.id ?? 'guest'}
            onOpenDeckBuilder={() =>
              navigate('deckbuilder')
            }
            onOpenTournaments={() =>
              navigate('tournaments')
            }
            onOpenLeaderboard={() =>
              navigate('leaderboard')
            }
          />
        )}

      </main>

      {/* FOOTER */}

      <footer className="footer">

        <div className="footer-logos">

          <img
            className="footer-redroc"
            src="/redroc-logo.png"
            alt="RedRoc Team"
          />

          <span className="footer-cross">
            ×
          </span>

          <img
            className="footer-rocca"
            src="/larocca-logo.png"
            alt="La Rocca del Wargaming"
          />

        </div>

        <strong>
          RED ROC LEAGUE
        </strong>

        <p>
          RedRoc Team × La Rocca del Wargaming
        </p>

        <div className="footer-status">

          <span
            className={`connection-dot ${
              error
                ? 'offline'
                : loading
                  ? 'pending'
                  : ''
            }`}
          />

          {error
            ? 'Connessione non disponibile'
            : loading
              ? 'Sincronizzazione...'
              : 'Database connesso'}

          <button
            aria-label="Aggiorna i dati"
            title="Aggiorna i dati"
            onClick={() =>
              setRefreshKey((key) => key + 1)
            }
          >

            <RefreshCw size={14} />

          </button>

        </div>

        <small>

          <Clock size={13} />

          SEASON 01 · 2026 / 2027

        </small>

      </footer>

    </div>
  )
}

export default App
