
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
  Zap,
  Menu,
  X,
  Search,
  RefreshCw,
  MapPin,
  Target,
  Swords,
  Clock,
  Crown,
  BookOpen,
  Handshake,
  Layers,
} from 'lucide-react'

import { supabase } from './lib/supabase'
import { useAuth } from './contexts/AuthContext'

import DeckBuilder from './components/DeckBuilder'
import PlayerArea from './components/PlayerArea'

import './App.css'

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

type Tournament = {
  season_id: string
  tournament_id: string
  week_number: number
  name: string
  tournament_date: string
  tournament_type: string
  status: string
  youtube_url: string | null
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

function todayInRome() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? ''

  return `${get('year')}-${get('month')}-${get('day')}`
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  // ==========================================
  // AUTHENTICATION
  // ==========================================

  const { user, loading: authLoading } = useAuth()

  const [page, setPage] = useState<Page>(() => {
    return sessionStorage.getItem('redroc-auth-return') === 'account'
      ? 'account'
      : 'home'
  })

  useEffect(() => {
    if (user) {
      sessionStorage.removeItem('redroc-auth-return')
    }
  }, [user])

  // ==========================================
  // APPLICATION STATE
  // ==========================================

  const [season, setSeason] = useState<Season | null>(null)

  const [calendar, setCalendar] = useState<Tournament[]>([])

  const [standings, setStandings] = useState<Standing[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState('')

  const [menuOpen, setMenuOpen] = useState(false)

  const [rankingMode, setRankingMode] =
    useState<RankingMode>('full')

  const [search, setSearch] = useState('')

  const [refreshKey, setRefreshKey] = useState(0)

  // ==========================================
  // SUPABASE DATA LOADING
  // ==========================================

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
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

        const [calendarResponse, standingsResponse] =
          await Promise.all([
            supabase
              .from('v_public_calendar')
              .select('*')
              .eq('season_id', seasonData.id)
              .order('tournament_date'),

            supabase
              .from('v_public_standings')
              .select('*')
              .eq('season_id', seasonData.id),
          ])

        if (calendarResponse.error) {
          throw calendarResponse.error
        }

        if (standingsResponse.error) {
          throw standingsResponse.error
        }

        if (cancelled) {
          return
        }

        setSeason(seasonData as Season)

        const tournamentData =
          (calendarResponse.data ?? []) as Tournament[]

        const rankingData =
          (standingsResponse.data ?? []) as Standing[]

        setCalendar(tournamentData)
        setStandings(rankingData)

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

    return () => {
      cancelled = true
    }
  }, [refreshKey])

  // ==========================================
  // PAGE NAVIGATION
  // ==========================================

  function navigate(nextPage: Page) {
    setPage(nextPage)
    setMenuOpen(false)

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  // ==========================================
  // RANKING ENGINE
  // ==========================================

  function getPoints(player: Standing) {
    if (rankingMode === 'adjusted') {
      return player.adjusted_points
    }

    if (rankingMode === 'official') {
      return player.official_points
    }

    return player.total_points
  }

  function getRank(player: Standing) {
    if (rankingMode === 'adjusted') {
      return player.adjusted_rank
    }

    if (rankingMode === 'official') {
      return player.official_rank
    }

    return player.full_rank
  }

  // ==========================================
  // SEASON DATA
  // ==========================================

  const nextTournament = calendar.find(
    (event) =>
      event.tournament_date >= todayInRome() &&
      ['scheduled', 'registration', 'ongoing'].includes(
        event.status
      )
  )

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

        <div className="panel leaderboard-panel">

          <div className="table-toolbar">

            <div className="ranking-switch">

              <button
                className={
                  rankingMode === 'full' ? 'selected' : ''
                }
                onClick={() => setRankingMode('full')}
              >
                Tutti i punti
              </button>

              <button
                className={
                  rankingMode === 'adjusted' ? 'selected' : ''
                }
                onClick={() => setRankingMode('adjusted')}
              >
                Scarta {seasonWeeks - countedWeeks} settimane
              </button>

              <button
                className={
                  rankingMode === 'official' ? 'selected' : ''
                }
                onClick={() => setRankingMode('official')}
              >
                Ufficiale
              </button>

            </div>

            <div className="search-box">
              <Search size={18} />

              <input
                placeholder="Cerca giocatore..."
                aria-label="Cerca giocatore"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </div>

          </div>

          <p className="table-description">
            {rankingMode === 'full'
              ? 'Somma dei migliori risultati di ogni settimana.'
              : rankingMode === 'adjusted'
                ? 'Simulazione con scarto anticipato delle peggiori settimane.'
                : `Classifica basata sulle migliori ${countedWeeks} settimane.`}
          </p>

          <div className="table-scroll">

            <table className="ranking-table">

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
                  <tr key={player.player_id}>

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
                      {player.nickname}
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

        </div>

      </section>
    )
  }

  // ==========================================
  // TOURNAMENT CALENDAR
  // ==========================================

  function renderCalendar() {
    return (
      <section className="content-section">

        <div className="section-heading">

          <div className="eyebrow">
            <CalendarDays size={17} />
            Season schedule
          </div>

          <h2>
            CALENDARIO <span>TORNEI</span>
          </h2>

          <p>
            Ogni settimana una nuova sfida.
            Ogni vittoria conta.
          </p>

        </div>

        <div className="calendar-grid">

          {calendar.map((event) => (
            <article
              className="panel tournament-card"
              key={event.tournament_id}
            >

              <div className="tournament-top">

                <span className="week-tag">
                  WEEK {String(event.week_number).padStart(2, '0')}
                </span>

                <span
                  className={`event-status ${event.status}`}
                >
                  {event.status === 'completed'
                    ? 'Concluso'
                    : event.status === 'ongoing'
                      ? 'In corso'
                      : event.status === 'registration'
                        ? 'Iscrizioni'
                        : 'Programmato'}
                </span>

              </div>

              <Swords
                className="tournament-icon"
                size={30}
              />

              <h3>
                {event.tournament_type === 'tuesday'
                  ? 'TUESDAY BATTLE'
                  : 'SATURDAY BATTLE'}
              </h3>

              <p className="event-date">
                {formatDate(event.tournament_date)}
              </p>

              <p className="location">
                <MapPin size={15} />
                La Rocca del Wargaming
              </p>

              <div className="tournament-bottom">

                <span>
                  <Zap size={16} />

                  Bonus +

                  {event.tournament_type === 'tuesday'
                    ? season?.tuesday_bonus ?? 2
                    : season?.saturday_bonus ?? 1}

                  {' '}PT
                </span>

                {event.youtube_url && (
                  <a
                    href={event.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="replay-link"
                  >
                    <Youtube size={18} />
                    Video
                  </a>
                )}

              </div>

            </article>
          ))}

        </div>

      </section>
    )
  }

  // ==========================================
  // HOMEPAGE
  // ==========================================

  function renderHome() {
    return (
      <>

        <section className="hero">

          <div className="hero-content">

            <div className="hero-tag">
              <Flame size={17} />
              ONE PIECE CARD GAME
            </div>

            <div className="season-label">
              OFFICIAL COMPETITIVE LEAGUE
            </div>

            <h1 className="hero-title">
              RED ROC
              <br />
              <span>LEAGUE.</span>
            </h1>

            <p className="hero-motto">
              COMPETE. CONQUER. WIN A CASE.
            </p>

            <p className="hero-description">
              Challenge the best players, climb the standings
              and compete for a full case of the upcoming
              One Piece Card Game expansion.
              Season Finale subject to minimum player attendance.
            </p>

            <div className="hero-actions">

              {/* JOIN THE LEAGUE - GUESTS ONLY */}

              {!user && !authLoading && (
                <button
                  className="button button-primary"
                  onClick={() => navigate('account')}
                >
                  <Users size={19} />

                  Join the Red Roc League

                  <ChevronRight size={18} />
                </button>
              )}

              {/* PLAYER AREA - AUTHENTICATED USERS */}

              {user && (
                <button
                  className="button button-primary"
                  onClick={() => navigate('account')}
                >
                  <Users size={19} />

                  My Player Area

                  <ChevronRight size={18} />
                </button>
              )}

              {/* LEADERBOARD */}

              <button
                className="button button-outline"
                onClick={() => navigate('leaderboard')}
              >
                <Trophy size={19} />

                Classifica generale
              </button>

              {/* TOURNAMENT CALENDAR */}

              <button
                className="button button-outline"
                onClick={() => navigate('tournaments')}
              >
                <CalendarDays size={19} />

                Calendario
              </button>

              {/* DECK BUILDER */}

              <button
                className="button button-outline"
                onClick={() => navigate('deckbuilder')}
              >
                <Layers size={19} />

                Deck Builder
              </button>

            </div>

            <div className="season-dates">
              <CalendarDays size={17} />

              {season
                ? `${formatDate(season.start_date)} — ${formatDate(season.end_date)}`
                : 'Season 01'}
            </div>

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

              {/* RED ROC TEAM */}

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
                  alt="Red Roc Team"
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

              <strong>RED ROC TEAM</strong>

              <span>×</span>

              <strong>
                LA ROCCA DEL WARGAMING
              </strong>

            </div>

            <div className="partnership-subtitle">
              UN'UNICA PASSIONE. UNA NUOVA SFIDA.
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
              className="panel stat-card"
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

        <section className="next-event panel">

          <div className="event-content">

            <div className="eyebrow">
              <Flame size={17} />

              Next Tournament
            </div>

            <h2>
              {nextTournament
                ? `WEEK ${String(nextTournament.week_number).padStart(2, '0')}`
                : 'PROSSIMA SFIDA'}
            </h2>

            <h3>
              {nextTournament
                ? nextTournament.tournament_type === 'tuesday'
                  ? 'TUESDAY BATTLE'
                  : 'SATURDAY BATTLE'
                : 'Calendario in aggiornamento'}
            </h3>

            {nextTournament && (
              <p className="event-date">
                <CalendarDays size={18} />

                {formatDate(nextTournament.tournament_date)}
              </p>
            )}

            <p className="location">
              <MapPin size={17} />

              La Rocca del Wargaming
            </p>

          </div>

          <div className="next-event-right">

            <Swords
              size={90}
              strokeWidth={1.1}
            />

            <button
              className="button button-primary"
              onClick={() => navigate('tournaments')}
            >
              Scopri i tornei

              <ChevronRight size={18} />
            </button>

          </div>

        </section>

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
                className="panel feature-card"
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
                'Vengono considerate soltanto le migliori settimane previste dal regolamento.',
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
      (event) => event.youtube_url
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
                href={event.youtube_url!}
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

  function renderComingSoon(
    title: string,
    description: string
  ) {
    return (
      <section className="content-section">

        <div className="section-heading">

          <div className="eyebrow">
            <Flame size={17} />

            Red Roc League
          </div>

          <h2>{title}</h2>

        </div>

        <div className="panel empty-state">

          <Flame size={65} />

          <span className="coming-soon">
            IN SVILUPPO
          </span>

          <h3>
            La prossima evoluzione
            della Red Roc League
          </h3>

          <p>{description}</p>

        </div>

      </section>
    )
  }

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
              alt="Red Roc Team"
            />

            <div className="brand-text">

              <strong>
                RED ROC <span>LEAGUE</span>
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

          </nav>

          {/* AUTHENTICATION / PLAYER AREA */}

          <button
            className="account-button"
            onClick={() => navigate('account')}
            aria-label={user ? 'Player Area' : 'Join or Login'}
            title={user ? 'Player Area' : 'Join or Login'}
          >

            <Users size={19} />

            <span>
              {authLoading
                ? 'Loading...'
                : user
                  ? 'Player Area'
                  : 'Join / Login'}
            </span>

          </button>

          {/* MOBILE NAVIGATION */}

          <button
            className="mobile-menu"
            aria-label="Apri o chiudi menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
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

        {page === 'meta' &&
          renderComingSoon(
            'META ANALYTICS',
            'Qui troverai i grafici dei leader, le decklist autorizzate e le statistiche del meta della lega.'
          )}

        {/* RED ROC TV */}

        {page === 'tv' && renderTV()}

        {/* LEAGUE RULES */}

        {page === 'rules' && renderRules()}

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
            alt="Red Roc Team"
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
          Red Roc Team × La Rocca del Wargaming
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
