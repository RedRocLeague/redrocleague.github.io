
import {
  CalendarDays,
  Clock,
  Swords,
  MapPin,
  Ticket,
  Zap,
  Radio,
  PlayCircle,
  Layers,
  ChartPie,
  UserPlus,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'

import {
  formatTournamentDate,
  formatTournamentTime,
  getTournamentTitle,
  getTournamentWeek,
  tournamentStatuses,
} from '../lib/tournamentService'

import type { Tournament } from '../lib/tournamentService'

type Props = {
  tournament: Tournament
  registrationReady?: boolean
  onDetails: () => void
  onLive: () => void
  onRegister: () => void
  tuesdayBonus?: number
  saturdayBonus?: number
}

export default function TournamentCard({
  tournament,
  registrationReady = false,
  onDetails,
  onLive,
  onRegister,
  tuesdayBonus = 2,
  saturdayBonus = 1,
}: Props) {

  const tuesday =
    tournament.tournament_type === 'tuesday'

  const completed =
    tournament.status === 'completed'

  const cancelled =
    tournament.status === 'cancelled'

  const registrationOpen =
    tournament.status === 'registration' &&
    tournament.registration_is_open

  const state =
    tournamentStatuses[tournament.status] ??
    tournamentStatuses.scheduled

  const canWatchLive =
    !completed &&
    !cancelled &&
    Boolean(
      tournament.youtube_live_url ||
      tournament.twitch_live_url
    )

  const bonus =
    tuesday ? tuesdayBonus : saturdayBonus

  return (
    <article
      id={`tournament-${tournament.tournament_id}`}
      className={`rr-tournament-card rr-card-${state.color}`}
    >

      <div className="rr-card-header">

        <Swords
          size={32}
          className="rr-card-icon"
        />

        <span className={`rr-status rr-status-${state.color}`}>
          <i />
          {state.label}
        </span>

      </div>

      <div className="rr-kicker">
        RED ROC LEAGUE – W{getTournamentWeek(tournament)}
      </div>

      <h3>
        {getTournamentTitle(tournament)}
      </h3>

      {tournament.event_warning && <p className="rr-admin-warning">{tournament.event_warning}</p>}
      <div className="rr-event-info">

        <div className="rr-info-row">
          <CalendarDays size={19} />
          <span>
            {formatTournamentDate(
              tournament.tournament_date
            )}
          </span>
        </div>

        <div className="rr-times">

          <div className="rr-info-row">
            <Clock size={19} />

            <div>
              <small>RITROVO</small>
              <strong>
                {formatTournamentTime(
                  tournament.meeting_time
                )}
              </strong>
            </div>
          </div>

          <div className="rr-info-row">
            <Swords size={19} />

            <div>
              <small>START</small>
              <strong>
                {formatTournamentTime(
                  tournament.start_time
                )}
              </strong>
            </div>
          </div>

        </div>

        <div className="rr-location">

          <MapPin size={21} />

          <div>

            <strong>
              {tournament.venue_name}
            </strong>

            {tournament.maps_url ? (
              <a
                href={tournament.maps_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {tournament.venue_address}

                <ExternalLink size={13} />
              </a>
            ) : (
              <span>
                {tournament.venue_address}
              </span>
            )}

          </div>

        </div>

        <div className="rr-info-row">
          <Ticket size={19} />

          <span>
            Iscrizione:{' '}
            <strong>
              {Number(tournament.entry_fee).toLocaleString(
                'it-IT',
                {
                  style: 'currency',
                  currency: 'EUR',
                }
              )}
            </strong>
          </span>
        </div>

      </div>

      <div className="rr-bonus">
        <Zap size={18} />
        Bonus +{bonus} PT
      </div>

      <div className="rr-card-actions">
        {tournament.bandai_url && /^https:\/\//i.test(tournament.bandai_url) && <a className="rr-action" href={tournament.bandai_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18}/> Bandai TCG+</a>}

        <button
          className="rr-action rr-details-button"
          onClick={onDetails}
        >
          Dettagli torneo
          <ChevronRight size={18} />
        </button>

        <button
          className="rr-action rr-register"
          disabled={!registrationOpen || !registrationReady}
          onClick={onRegister}
          title={
            registrationOpen && !registrationReady
              ? 'Registrazione online non ancora disponibile'
              : undefined
          }
        >
          <UserPlus size={18} />
          Iscriviti e carica la decklist
        </button>

        {tuesday && !completed && !cancelled && (
          <button
            className="rr-action rr-live-button"
            disabled={!canWatchLive}
            onClick={onLive}
          >
            <Radio size={19} />
            Guarda la Live
          </button>
        )}

        {tuesday && completed && (
          tournament.youtube_replay_url ? (
            <a
              className="rr-action rr-replay-button"
              href={tournament.youtube_replay_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <PlayCircle size={19} />
              Guarda il Replay
            </a>
          ) : (
            <button
              className="rr-action"
              disabled
            >
              <PlayCircle size={19} />
              Guarda il Replay
            </button>
          )
        )}

        {!tuesday && (
          <>
            {completed && tournament.decklists_url ? (
              <a
                className="rr-action rr-media-button"
                href={tournament.decklists_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Layers size={18} />
                Guarda Decklist giocatori
              </a>
            ) : (
              <button
                className="rr-action"
                disabled
              >
                <Layers size={18} />
                Guarda Decklist giocatori
              </button>
            )}

            {completed && tournament.metareport_url ? (
              <a
                className="rr-action rr-media-button"
                href={tournament.metareport_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ChartPie size={18} />
                Guarda Metareport
              </a>
            ) : (
              <button
                className="rr-action"
                disabled
              >
                <ChartPie size={18} />
                Guarda Metareport
              </button>
            )}
          </>
        )}

      </div>

    </article>
  )
}
