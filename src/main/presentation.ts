import { BrowserWindow, screen } from 'electron'
import { isDeepStrictEqual } from 'node:util'
import type { PresentationFrame } from '../shared/presentation'
import { pageUrl, preloadPath } from './pages'

export function createPresentation(getMainWindow: () => BrowserWindow | null) {
  let overlay: BrowserWindow | null = null
  let ready = false
  let active = false
  let highlight = false
  let spotlight = false
  let color = '#ff383c'
  let capturing = false
  let timer: ReturnType<typeof setInterval> | undefined
  let lastMain: PresentationFrame | null = null
  let lastOverlay: PresentationFrame | null = null

  function ensureOverlay() {
    if (overlay) {
      return
    }
    overlay = new BrowserWindow({
      show: false,
      frame: false,
      transparent: true,
      focusable: false,
      resizable: false,
      skipTaskbar: true,
      hasShadow: false,
      enableLargerThanScreen: true,
      webPreferences: {
        backgroundThrottling: false,
        preload: preloadPath('presentation_page')
      }
    })
    overlay.setIgnoreMouseEvents(true)
    overlay.setAlwaysOnTop(true)
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    overlay.webContents.once('did-finish-load', () => {
      ready = true
      update()
    })
    void overlay.loadURL(pageUrl('presentation_page'))
  }

  function showOverlay(display: Electron.Display, frame: PresentationFrame) {
    ensureOverlay()
    if (!overlay || !ready) {
      return
    }
    if (!isDeepStrictEqual(overlay.getBounds(), display.bounds)) {
      overlay.setBounds(display.bounds)
    }
    if (!isDeepStrictEqual(frame, lastOverlay)) {
      overlay.webContents.send('presentation_frame', frame)
      lastOverlay = frame
    }
    if (!overlay.isVisible()) {
      overlay.showInactive()
    }
  }

  function update() {
    const window = getMainWindow()
    const main = window && !window.isDestroyed() ? window : null
    let mainFrame: PresentationFrame | null = null
    let overlayDisplayed = false
    const showHighlight = active && highlight
    if ((showHighlight || spotlight) && !capturing) {
      const point = screen.getCursorScreenPoint()
      const display = screen.getDisplayNearestPoint(point)
      const inMain =
        main?.isVisible() && screen.getDisplayMatching(main.getBounds()).id === display.id
      const bounds = inMain && main ? main.getBounds() : display.bounds
      const frame = {
        x: point.x - bounds.x,
        y: point.y - bounds.y,
        color,
        spotlight,
        highlight: showHighlight
      }
      if (inMain) {
        mainFrame = frame
      } else {
        showOverlay(display, frame)
        overlayDisplayed = true
      }
    }
    if (!overlayDisplayed && overlay?.isVisible()) {
      overlay.hide()
    }
    if (main && !isDeepStrictEqual(mainFrame, lastMain)) {
      main.webContents.send('presentation_frame', mainFrame)
      lastMain = mainFrame
    }
  }

  function refresh() {
    if ((active && highlight) || spotlight) {
      timer ??= setInterval(update, 30)
    } else {
      clearInterval(timer)
      timer = undefined
    }
    update()
  }

  return {
    setActive(value: boolean) {
      active = value
      if (!active) {
        spotlight = false
      }
      refresh()
    },
    setHighlight(value: boolean) {
      highlight = value
      refresh()
    },
    toggleSpotlight() {
      spotlight = !spotlight
      refresh()
    },
    setColor(value: string) {
      color = value
    },
    setCapturing(value: boolean) {
      capturing = value
      update()
    },
    rendererLoaded() {
      lastMain = null
      update()
    },
    stop() {
      clearInterval(timer)
      overlay?.destroy()
      overlay = null
    }
  }
}
