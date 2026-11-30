
import { useEffect } from 'react'

import {
  Radio,
  PlayCircle,
  ExternalLink,
  X,
} from 'lucide-react'

import type { Tournament } from '../lib/tournamentService'

type Props = {
  tournament: Tournament
  onClose: () => void
}

export default function StreamingModal({
  tournament,
  onClose,
}: Props) {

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
        className="rr-modal rr-stream-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Red Roc Live"
        onClick={event => event.stopPropagation()}
      >

        <button
          className="rr-modal-close"
          onClick={onClose}
          aria-label="Chiudi"
        >
          <X size={24} />
        </button>

        <Radio
          size={55}
          className="rr-stream-icon"
        />

        <div className="rr-kicker">
          OFFICIAL RED ROC BROADCAST
        </div>

        <h2>
          RED ROC <span>LIVE</span>
        </h2>

        <p>
          Scegli la piattaforma sulla quale
          seguire il torneo.
        </p>

        {tournament.youtube_live_url ? (
          <a
            href={tournament.youtube_live_url}
            target="_blank"
            rel="noopener noreferrer"
            className="rr-platform rr-youtube"
          >
            <PlayCircle size={26} />

            Watch on YouTube

            <ExternalLink size={18} />
          </a>
        ) : (
          <button
            className="rr-action"
            disabled
          >
            YouTube — Coming Soon
          </button>
        )}

        {tournament.twitch_live_url ? (
          <a
            href={tournament.twitch_live_url}
            target="_blank"
            rel="noopener noreferrer"
            className="rr-platform rr-twitch"
          >
            <Radio size={26} />

            Watch on Twitch

            <ExternalLink size={18} />
          </a>
        ) : (
          <button
            className="rr-action"
            disabled
          >
            Twitch — Coming Soon
          </button>
        )}

        <small className="rr-muted">
          Live coverage of the Red Roc League
        </small>

      </section>
    </div>
  )
}
