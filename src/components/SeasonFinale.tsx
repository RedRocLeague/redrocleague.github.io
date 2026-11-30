
import {
  Trophy,
  CalendarDays,
  Crown,
  Sparkles,
  ChevronRight,
  Package,
} from 'lucide-react'

import {
  formatTournamentDate,
  tournamentStatuses,
} from '../lib/tournamentService'

import type {
  SeasonFinaleData,
} from '../lib/tournamentService'

type Props = {
  finale: SeasonFinaleData | null
  onExplore?: () => void
}

const particles = Array.from(
  { length: 25 },
  (_, i) => ({
    left: `${(i * 37.13) % 100}%`,
    top: `${(i * 19.73) % 100}%`,
    animationDelay: `${-(i % 9)}s`,
    animationDuration: `${5 + i % 7}s`,
  })
)

export default function SeasonFinale({
  finale,
  onExplore,
}: Props) {

  const state =
    tournamentStatuses[finale?.status ?? 'scheduled']

  return (
    <section
      className="rr-season-finale"
      id="season-finale"
    >

      <div className="rr-gold-rays" />

      <div
        className="rr-gold-particles"
        aria-hidden="true"
      >
        {particles.map((particle, i) => (
          <i key={i} style={particle} />
        ))}
      </div>

      <div className="rr-finale-content">

        <div className="rr-finale-eyebrow">
          <Crown size={18} />

          THE SEASON FINALE

          <Crown size={18} />
        </div>

        <div className="rr-finale-trophy">
          <Trophy size={90} strokeWidth={1.3} />
        </div>

        <div className="rr-finale-label">
          RED ROC LEAGUE · SEASON 01
        </div>

        <h2>WIN A CASE</h2>

        <h3>
          ONE SEASON. ONE FINAL CHALLENGE.
        </h3>

        <div className="rr-finale-prize">

          <Package size={25} />

          <span>
            Compete for a full case of the upcoming
            One Piece Card Game expansion.
          </span>

        </div>

        <div className="rr-finale-date">
          <CalendarDays size={20} />

          {finale?.event_date
            ? formatTournamentDate(finale.event_date)
            : 'DATE TO BE ANNOUNCED'}
        </div>

        <span
          className={`rr-status rr-status-${state.color}`}
        >
          <i />

          {state.label}
        </span>

        <p className="rr-finale-disclaimer">
          {finale?.is_confirmed
            ? 'Official Season Finale confirmed.'
            : finale?.minimum_players
              ? `Subject to a minimum of ${finale.minimum_players} players.`
              : 'Subject to minimum player attendance.'}
        </p>

        {onExplore && (
          <button
            className="rr-gold-button"
            onClick={onExplore}
          >
            <Sparkles size={19} />
            DISCOVER THE SEASON FINALE
            <ChevronRight size={18} />
          </button>
        )}

      </div>

    </section>
  )
}
