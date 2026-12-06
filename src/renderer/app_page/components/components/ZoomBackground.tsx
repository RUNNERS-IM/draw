import type { Callback } from '../types'
import type { CSSProperties } from 'react'
import type { LiveZoom } from './LiveZoomVideo'
import './ZoomBackground.scss'

import { zoomLevels } from '../constants'
import { useTranslation } from 'react-i18next'
import LiveZoomVideo from './LiveZoomVideo'

const ZoomBackground = ({
  imageDataUrl,
  live,
  showLiveKey,
  currentFocusPoint,
  currentZoomIndex,
  onStartExitZoom
}: {
  imageDataUrl: string
  live: LiveZoom | null
  showLiveKey: boolean
  currentFocusPoint: { x: number; y: number }
  currentZoomIndex: number
  onStartExitZoom: Callback
}) => {
  const { t } = useTranslation()
  const zoom = zoomLevels[currentZoomIndex]
  const imageStyle = {
    '--background-zoom': zoom,
    '--cursor-x': `${currentFocusPoint.x}px`,
    '--cursor-y': `${currentFocusPoint.y}px`
  } as CSSProperties

  const handleHintClick = (event: any) => {
    event.stopPropagation()

    onStartExitZoom()
  }

  return (
    <div id="zoom_background">
      {live ? (
        <LiveZoomVideo live={live} className="zoom_background__image" style={imageStyle} />
      ) : (
        <img className="zoom_background__image" src={imageDataUrl} style={imageStyle} />
      )}

      <div className="zoom_background__hint" title={t('zoom.frozenHint')} onClick={handleHintClick}>
        <div className="zoom_background__hint-main">
          <div className="zoom_background__hint-title">
            {t(live ? 'zoom.liveFrozen' : 'zoom.frozen')}
          </div>
          {showLiveKey && (
            <div className="zoom_background__hint-sub">
              {t(live ? 'zoom.liveStop' : 'zoom.liveStart')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ZoomBackground
