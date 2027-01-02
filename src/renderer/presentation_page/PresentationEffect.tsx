import { useEffect, useId, useRef, useState } from 'react'
import type { PresentationFrame } from '../../shared/presentation'
import './presentation.css'

export function PresentationLayer({
  clicks = false,
  behindDrawings = false
}: {
  clicks?: boolean
  behindDrawings?: boolean
}) {
  const [frame, setFrame] = useState<PresentationFrame | null>(null)
  const [rings, setRings] = useState<{ id: number; x: number; y: number; color: string }[]>([])
  const nextRingId = useRef(0)
  const clickColor = useRef<string | null>(null)
  useEffect(
    () =>
      window.electronAPI.onPresentationFrame((next) => {
        clickColor.current = next?.highlight ? next.color : null
        setFrame(next)
      }),
    []
  )
  useEffect(() => {
    if (!clicks) {
      return
    }
    const recordClick = (event: PointerEvent) => {
      const color = clickColor.current
      if (!color || event.button !== 0) {
        return
      }
      const ring = { id: nextRingId.current++, x: event.clientX, y: event.clientY, color }
      setRings((previous) => [...previous, ring])
    }
    document.addEventListener('pointerdown', recordClick, true)
    return () => document.removeEventListener('pointerdown', recordClick, true)
  }, [clicks])
  return (
    <>
      <PresentationEffect frame={frame} behindDrawings={behindDrawings} />
      {rings.map(({ id, x, y, color }) => (
        <div
          key={id}
          className="presentation-click-ring"
          style={{ left: x, top: y, borderColor: color }}
          onAnimationEnd={() => setRings((previous) => previous.filter((ring) => ring.id !== id))}
        />
      ))}
    </>
  )
}

function PresentationEffect({
  frame,
  behindDrawings
}: {
  frame: PresentationFrame | null
  behindDrawings: boolean
}) {
  const maskId = useId()
  if (!frame) {
    return null
  }
  const { x, y, color, highlight, spotlight } = frame
  return (
    <>
      {spotlight && (
        <div
          className={
            behindDrawings
              ? 'presentation-effect presentation-effect--behind'
              : 'presentation-effect'
          }
          aria-hidden="true"
        >
          <svg className="presentation-spotlight">
            <mask id={maskId}>
              <rect width="100%" height="100%" fill="white" />
              <circle cx={x} cy={y} r={120} fill="black" />
            </mask>
            <rect width="100%" height="100%" fill="black" opacity={0.6} mask={`url(#${maskId})`} />
          </svg>
        </div>
      )}
      {highlight && (
        <div
          className="presentation-highlight"
          aria-hidden="true"
          style={{ left: x, top: y, backgroundColor: color }}
        />
      )}
    </>
  )
}
