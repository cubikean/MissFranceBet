import { useEffect, useRef, useState } from 'react'
import './PhotoCarousel.css'

interface Props {
  photos: string[]
  /** Nom accessible du carrousel, et base du texte alternatif de chaque photo. */
  label: string
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Carrousel de photos : défilement au doigt (scroll-snap natif), flèches et points pour aller
 * à une photo précise. La photo affichée est suivie par IntersectionObserver.
 */
export function PhotoCarousel({ photos, label }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const count = photos.length

  useEffect(() => {
    const track = trackRef.current
    if (!track || count < 2) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(Number((entry.target as HTMLElement).dataset.index))
        }
      },
      { root: track, threshold: 0.6 },
    )
    for (const slide of track.children) observer.observe(slide)
    return () => observer.disconnect()
  }, [count])

  function goTo(index: number) {
    const track = trackRef.current
    if (!track) return
    const target = (index + count) % count
    // Sans attendre la fin du défilement : deux clics rapides avancent bien de deux photos.
    setCurrent(target)
    track.scrollTo({
      left: target * track.clientWidth,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  if (count === 0) return null

  return (
    <div className="carousel" role="region" aria-roledescription="carrousel" aria-label={label}>
      <div className="carousel__track" ref={trackRef}>
        {photos.map((src, i) => (
          <div
            key={src}
            className="carousel__slide"
            data-index={i}
            role="group"
            aria-roledescription="photo"
            aria-label={`${i + 1} sur ${count}`}
            aria-hidden={count > 1 && i !== current}
          >
            <img
              src={src}
              alt={`${label}, photo ${i + 1}`}
              width="700"
              height="1050"
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
            />
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="carousel__arrow carousel__arrow--prev"
            aria-label="Photo précédente"
            onClick={() => goTo(current - 1)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            className="carousel__arrow carousel__arrow--next"
            aria-label="Photo suivante"
            onClick={() => goTo(current + 1)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
          <div className="carousel__dots">
            {photos.map((src, i) => (
              <button
                key={src}
                type="button"
                className="carousel__dot"
                aria-label={`Voir la photo ${i + 1} sur ${count}`}
                aria-current={i === current ? 'true' : undefined}
                onClick={() => goTo(i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
