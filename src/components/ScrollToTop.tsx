import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * Remonte en haut de la page à chaque nouvelle page (lien, redirection). Pas au retour arrière
 * (POP) : le navigateur rend alors la position d'avant, par exemple dans la liste des candidates.
 */
export function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  useLayoutEffect(() => {
    if (navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, navigationType])

  return null
}
