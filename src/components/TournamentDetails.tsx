
import { useEffect, useState } from 'react'

import { X } from 'lucide-react'

import TournamentCard from './TournamentCard'

import type { Tournament } from '../lib/tournamentService'

type Props = {
  tournament: Tournament
  registrationReady?: boolean
  onClose: () => void
  onLive: () => void
  onRegister: () => void
  tuesdayBonus?: number
  saturdayBonus?: number
}

export default function TournamentDetails({
  tournament,
  registrationReady = false,
  onClose,
  onLive,
  onRegister,
  tuesdayBonus,
  saturdayBonus,
}: Props) {

  const [copyStatus, setCopyStatus] = useState('')
  const shareUrl = `${window.location.origin}/events/${encodeURIComponent(tournament.tournament_id)}/`
  async function copyLink() {
    try { await navigator.clipboard.writeText(shareUrl); setCopyStatus('Link copiato') }
    catch { setCopyStatus('Copia il link dal campo sottostante') }
  }

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKey)

    return () => {
      window.removeEventListener('keydown', handleKey)
    }
  }, [onClose])

  return (
    <div
      className="rr-modal-overlay"
      onClick={onClose}
    >

      <section
        className="rr-modal rr-details-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Dettagli torneo"
        onClick={event => event.stopPropagation()}
      >

        <div className="rr-modal-heading">

          <span className="rr-kicker">
            OFFICIAL TOURNAMENT DETAILS
          </span>

          <button
            className="rr-close-inline"
            onClick={onClose}
            aria-label="Chiudi"
          >
            <X size={25} />
          </button>

        </div>

        <TournamentCard
          tournament={tournament}
          registrationReady={registrationReady}
          onDetails={onClose}
          onLive={onLive}
          onRegister={onRegister}
          tuesdayBonus={tuesdayBonus}
          saturdayBonus={saturdayBonus}
        />

        <div className="rr-details-notice">
          <button type="button" className="rr-action" onClick={() => void copyLink()}>Copia link evento</button>
          <input aria-label="Link evento" readOnly value={shareUrl} onFocus={e => e.currentTarget.select()} style={{width:'100%',marginTop:8}} />
          <p role="status">{copyStatus}</p>
        </div>
        <div className="rr-details-notice">

          <strong>
            COMPETITIVE TOURNAMENT
          </strong>

          <p>
            Presentati entro l'orario di ritrovo
            con il tuo mazzo, i DON!! e tutto il
            materiale necessario per partecipare.
          </p>

          <p>
            Durante il torneo potranno essere effettuati
            deckcheck. La decklist registrata dovrà
            corrispondere al mazzo utilizzato.
          </p>

        </div>

      </section>

    </div>
  )
}
