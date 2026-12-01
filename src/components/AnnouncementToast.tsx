import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../lib'
import { ToastIcon } from './Toast'
import './Toast.css'

/**
 * Annonce ponctuelle aux joueurs (nouveautés). Pour en publier une autre : changer `id` (sinon ceux
 * qui ont fermé la précédente ne la verraient pas), le texte et la date de fin, puis déployer.
 * `until` : l'annonce disparaît d'elle-même après cette date.
 */
const ANNOUNCEMENT = {
  id: 'photos-carrousel-2027',
  text: 'Nouvelles photos ! Ouvre la fiche d’une candidate pour les faire défiler.',
  action: { label: 'Voir', to: '/candidates' },
  until: new Date('2026-12-08T23:59:59+01:00'),
}

const storageKey = `announcement-dismissed:${ANNOUNCEMENT.id}`

function isDismissed(): boolean {
  try {
    return localStorage.getItem(storageKey) === '1'
  } catch {
    return false
  }
}

/**
 * Toast d'annonce (joueurs connectés), en haut avec « Nouvelle version disponible ». Revient à chaque ouverture de
 * l'app jusqu'à la date de fin, sauf si le joueur l'a fermé (ou a suivi le lien) : c'est retenu
 * sur l'appareil.
 */
export function AnnouncementToast() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [visible, setVisible] = useState(() => Date.now() < ANNOUNCEMENT.until.getTime() && !isDismissed())

  // Une fois connecté seulement : sur la page de connexion, « Voir » ne mènerait nulle part.
  if (!visible || !user) return null

  function dismiss() {
    setVisible(false)
    try {
      localStorage.setItem(storageKey, '1')
    } catch {
      // Stockage indisponible (navigation privée) : l'annonce reviendra, sans gravité.
    }
  }

  return (
    <div className="toast toast--info toast--action">
      <ToastIcon tone="info" />
      <span className="toast__text">{ANNOUNCEMENT.text}</span>
      <button
        type="button"
        className="toast__button"
        onClick={() => {
          dismiss()
          navigate(ANNOUNCEMENT.action.to)
        }}
      >
        {ANNOUNCEMENT.action.label}
      </button>
      <button type="button" className="toast__close" aria-label="Fermer l’annonce" onClick={dismiss}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor"
          strokeWidth="2.4" strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  )
}
