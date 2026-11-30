
import {
  useEffect,
  useState,
} from 'react'

import {
  CalendarDays,
  LoaderCircle,
  RefreshCw,
  Swords,
} from 'lucide-react'

import TournamentCard from './TournamentCard'
import TournamentDetails from './TournamentDetails'
import StreamingModal from './StreamingModal'
import SeasonFinale from './SeasonFinale'

import {
  loadTournamentPlatform,
} from '../lib/tournamentService'

import type {
  Tournament,
  SeasonFinaleData,
} from '../lib/tournamentService'

import '../styles/Tournaments.css'

type Props = {
  seasonId: string
  initialTournamentId?: string | null
  showFinale?: boolean
  registrationReady?: boolean
  onRegister?: (tournament: Tournament) => void
  tuesdayBonus?: number
  saturdayBonus?: number
}

export default function TournamentCalendar({
  seasonId,
  initialTournamentId,
  showFinale = false,
  registrationReady = false,
  onRegister,
  tuesdayBonus = 2,
  saturdayBonus = 1,
}: Props) {

  const [tournaments, setTournaments] =
    useState<Tournament[]>([])

  const [finale, setFinale] =
    useState<SeasonFinaleData | null>(null)

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const [refreshKey, setRefreshKey] =
    useState(0)

  const [selectedTournament, setSelectedTournament] =
    useState<Tournament | null>(null)

  const [streamTournament, setStreamTournament] =
    useState<Tournament | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        setError('')

        const data =
          await loadTournamentPlatform(seasonId)

        if (cancelled) return

        setTournaments(data.tournaments)
        setFinale(data.finale)

        setSelectedTournament(current =>
          current
            ? data.tournaments.find(
                t => t.tournament_id ===
                  current.tournament_id
              ) ?? null
            : null
        )

        setStreamTournament(current =>
          current
            ? data.tournaments.find(
                t => t.tournament_id ===
                  current.tournament_id &&
                  t.status !== 'completed' &&
                  t.status !== 'cancelled'
              ) ?? null
            : null
        )

      } catch (err) {
        if (!cancelled) {
          setError(
            typeof err === 'object' &&
            err !== null &&
            'message' in err
              ? String(err.message)
              : 'Impossibile caricare il calendario.'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    setLoading(true)
    void load()

    // Aggiorna gli stati ogni 30 secondi.

    const interval =
      window.setInterval(load, 30000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }

  }, [seasonId, refreshKey])

  useEffect(() => {
    if (!initialTournamentId || loading) return

    const event = tournaments.find(
      t => t.tournament_id === initialTournamentId
    )

    if (event) {
      setSelectedTournament(event)
    }

    // Apertura iniziale gestita dal componente padre.

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTournamentId, loading])

  useEffect(() => {
    if (!showFinale || loading) return

    document
      .getElementById('season-finale')
      ?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
  }, [showFinale, loading])

  const weeks = [
    ...new Set(
      tournaments.map(t => t.week_number)
    ),
  ].sort((a, b) => a - b)

  function handleRegister(tournament: Tournament) {
    if (
      registrationReady &&
      tournament.registration_is_open &&
      tournament.status === 'registration'
    ) {
      onRegister?.(tournament)
    }
  }

  if (loading) {
    return (
      <section className="rr-calendar">

        <div className="rr-loading">
          <LoaderCircle size={35} />
          Loading Tournament Calendar...
        </div>

      </section>
    )
  }

  if (error) {
    return (
      <section className="rr-calendar">

        <div className="rr-calendar-error">
          {error}

          <button
            className="rr-action"
            onClick={() =>
              setRefreshKey(key => key + 1)
            }
          >
            <RefreshCw size={17} />
            Riprova
          </button>
        </div>

      </section>
    )
  }

  return (
    <section className="content-section rr-calendar">

      <div className="section-heading">

        <div className="eyebrow">
          <CalendarDays size={18} />

          SEASON SCHEDULE
        </div>

        <h2>
          CALENDARIO <span>TORNEI</span>
        </h2>

        <p>
          Ogni settimana una nuova sfida.
          Ogni vittoria conta.
        </p>

      </div>

      {weeks.length === 0 && (
        <div className="rr-loading">
          Nessun torneo programmato.
        </div>
      )}

      {weeks.map(week => {

        const events = tournaments.filter(
          event => event.week_number === week
        )

        return (
          <section
            key={week}
            className="rr-week"
          >

            <div className="rr-week-heading">

              <Swords size={25} />

              <h3>
                WEEK{' '}
                <span>
                  {String(week).padStart(2, '0')}
                </span>
              </h3>

              <div className="rr-week-line" />

              <small>
                {events.length} TOURNAMENTS
              </small>

            </div>

            <div className="rr-week-grid">

              {events.map(tournament => (
                <TournamentCard
                  key={tournament.tournament_id}
                  tournament={tournament}
                  registrationReady={
                    registrationReady &&
                    Boolean(onRegister)
                  }
                  onDetails={() =>
                    setSelectedTournament(tournament)
                  }
                  onLive={() =>
                    setStreamTournament(tournament)
                  }
                  onRegister={() =>
                    handleRegister(tournament)
                  }
                  tuesdayBonus={tuesdayBonus}
                  saturdayBonus={saturdayBonus}
                />
              ))}

            </div>

          </section>
        )
      })}

      <SeasonFinale finale={finale} />

      {selectedTournament && !streamTournament && (
        <TournamentDetails
          tournament={selectedTournament}
          registrationReady={
            registrationReady &&
            Boolean(onRegister)
          }
          onClose={() =>
            setSelectedTournament(null)
          }
          onLive={() =>
            setStreamTournament(selectedTournament)
          }
          onRegister={() =>
            handleRegister(selectedTournament)
          }
          tuesdayBonus={tuesdayBonus}
          saturdayBonus={saturdayBonus}
        />
      )}

      {streamTournament && (
        <StreamingModal
          tournament={streamTournament}
          onClose={() =>
            setStreamTournament(null)
          }
        />
      )}

    </section>
  )
}
