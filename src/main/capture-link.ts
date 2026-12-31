import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import type { Relay } from './runners/relay-core'
import type { Link } from './capture-share'

export function captureLink(relay: Relay, get: (a: Record<string, unknown>) => unknown): Link {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/capture-peer.js'),
      sandbox: true,
      backgroundThrottling: false
    }
  })
  const page = window.webContents
  const ready = window.loadURL('about:blank')
  const open = new Set<string>()
  const openings = new Map<string, (ok: boolean) => void>()
  const pending = new Map<string, (value: unknown) => void>()
  let seq = 0
  function send(peer: string, data: unknown) {
    if (!window.isDestroyed()) {
      page.send('capture-send', peer, JSON.stringify(data))
    }
  }
  page.ipc.on('capture-open', (_, peer) => {
    open.add(peer)
    openings.get(peer)?.(true)
  })
  page.ipc.on('capture-closed', (_, peer) => open.delete(peer))
  page.ipc.on('capture-description', (_, peer, description) => {
    void relay
      .ask(peer, 'capture.rtc', { phase: description.type, description })
      .catch(() => openings.get(peer)?.(false))
  })
  page.ipc.on('capture-data', (_, peer, data) => {
    try {
      const msg = JSON.parse(data)
      if (msg.name === 'capture.get') {
        send(peer, { request: msg.request, result: get(msg.args) })
      } else {
        pending.get(`${peer}:${msg.request}`)?.(msg.result)
      }
    } catch {
      /* 잘못된 조각은 받는 쪽에서 다시 요청한다. */
    }
  })
  return {
    async connect(peer) {
      await ready
      if (window.isDestroyed()) {
        return false
      }
      if (open.has(peer)) {
        return true
      }
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          page.send('capture-signal', peer, 'close')
          finish(false)
        }, 15000)
        function finish(ok: boolean) {
          clearTimeout(timer)
          openings.delete(peer)
          resolve(ok)
        }
        openings.set(peer, finish)
        page.send('capture-signal', peer, 'start')
      })
    },
    ask(peer, args) {
      const request = ++seq
      const key = `${peer}:${request}`
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(key)
          open.delete(peer)
          reject(new Error('timeout'))
        }, 8000)
        pending.set(key, (result) => {
          clearTimeout(timer)
          pending.delete(key)
          resolve(result)
        })
        send(peer, { request, name: 'capture.get', args })
      })
    },
    signal(peer, { phase, description }) {
      if (phase === 'offer' || phase === 'answer' || phase === 'close') {
        void ready.then(() => {
          if (!window.isDestroyed()) {
            page.send('capture-signal', peer, phase, description)
          }
        })
      }
    },
    close() {
      for (const done of openings.values()) {
        done(false)
      }
      for (const done of pending.values()) {
        done(null)
      }
      window.destroy()
    }
  }
}
