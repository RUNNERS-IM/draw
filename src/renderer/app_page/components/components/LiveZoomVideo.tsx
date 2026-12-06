import type { CSSProperties } from 'react'
import type { LiveZoomView } from '../../../../shared/liveZoom'

import { useEffect, useRef } from 'react'

export type LiveZoom = { stream: MediaStream; view: LiveZoomView }

// 받은 화면 영상을 Draw 창 자리에 맞춰 그린다. 겉 칸이 확대 · 이동을 맡고, 영상은 창 밖 부분을 잘라 낸다.
const LiveZoomVideo = ({
  live,
  className,
  style,
  onTransitionEnd,
  onAnimationEnd
}: {
  live: LiveZoom
  className: string
  style: CSSProperties
  onTransitionEnd?: () => void
  onAnimationEnd?: () => void
}) => {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current

    if (!video) {
      return
    }

    video.srcObject = live.stream

    return () => {
      video.srcObject = null
    }
  }, [live.stream])

  return (
    <div
      className={`${className} live_zoom`}
      style={style}
      onTransitionEnd={onTransitionEnd}
      onAnimationEnd={onAnimationEnd}
    >
      <video
        ref={videoRef}
        className="live_zoom__video"
        autoPlay
        muted
        playsInline
        style={{
          width: live.view.width,
          height: live.view.height,
          left: -live.view.offsetX,
          top: -live.view.offsetY
        }}
      />
    </div>
  )
}

export default LiveZoomVideo
