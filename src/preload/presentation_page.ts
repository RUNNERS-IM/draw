import { contextBridge, ipcRenderer } from 'electron'
import type { PresentationFrame } from '../shared/presentation'

// 별도 창은 화면 상태만 읽는다. 공용 런타임 파일을 불러오지 않도록 이 파일에서 구독한다.
let currentFrame: PresentationFrame | null = null
const subscribers = new Set<(frame: PresentationFrame | null) => void>()

ipcRenderer.on('presentation_frame', (_event, frame: PresentationFrame | null) => {
  currentFrame = frame
  for (const subscribe of subscribers) {
    subscribe(frame)
  }
})

function onPresentationFrame(callback: (frame: PresentationFrame | null) => void) {
  subscribers.add(callback)
  callback(currentFrame)
  return () => {
    subscribers.delete(callback)
  }
}

contextBridge.exposeInMainWorld('electronAPI', { onPresentationFrame })
