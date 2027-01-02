console.log('[DRAW]: Main page preloading...')

import { contextBridge, ipcRenderer } from 'electron'

import type { PresentationFrame } from '../shared/presentation'

// 샌드박스 안의 preload 는 빌드가 나눠 만든 공용 JS 파일을 require 할 수 없다.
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

const api = {
  onPresentationFrame,
  setPresentationColor: (color: string) => ipcRenderer.send('presentation_color', color),
  locale: ipcRenderer.sendSync('get_locale'),
  isMac: process.platform === 'darwin',

  // Renderer -> Main
  invokeCloseApp: () => ipcRenderer.invoke('close_app'),
  invokePointerMode: () => ipcRenderer.invoke('enable_pointer_mode'),
  invokeOpenSettings: () => ipcRenderer.invoke('open_settings'),
  capture: () => ipcRenderer.invoke('capture'),
  invokeRequestZoomStart: () => ipcRenderer.invoke('request_zoom_start'),
  invokeCaptureZoomImage: () => ipcRenderer.invoke('capture_zoom_image'),
  invokeRejectZoomStart: () => ipcRenderer.invoke('reject_zoom_start'),
  invokeExitZoom: () => ipcRenderer.invoke('exit_zoom'),
  invokeOpenNotification: (info: unknown) => ipcRenderer.invoke('open_notification', info),
  invokeGetSettings: () => ipcRenderer.invoke('get_settings'),
  invokeSetSettings: (settings: unknown) => ipcRenderer.invoke('set_settings', settings),
  invokeCommitToolbarPosition: (position: unknown) =>
    ipcRenderer.invoke('commit_toolbar_position', position),

  // Main -> Renderer
  onTestAction: DRAW_TEST_BUILD
    ? (callback: (...args: any[]) => any) => {
        ipcRenderer.on('test_action', (_event, action) => callback(action))
      }
    : undefined,
  onResetScreen: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('reset_screen', () => callback())
  },
  onClearDesk: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('clear_desk', () => callback())
  },
  onSetPointerMode: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('set_pointer_mode', (_event, on) => callback(on))
  },
  onToggleToolbar: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('toggle_toolbar', () => callback())
  },
  onToggleWhiteboard: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('toggle_whiteboard', () => callback())
  },
  onRefreshSettings: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('refresh_settings', (_event, newSettings) => callback(newSettings))
  },
  onUpdateToolbarPosition: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('update_toolbar_position', (_event, newSettings) => callback(newSettings))
  },
  onShowNotification: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('show_notification', (_event, data) => callback(data))
  },
  onPrepareZoomCapture: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('prepare_zoom_capture', () => callback())
  },
  onShowZoom: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('show_zoom', (_event, info) => callback(info))
  },
  onRequestExitZoom: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('request_exit_zoom', () => callback())
  },
  onStopZoom: (callback: (...args: any[]) => any) => {
    ipcRenderer.on('stop_zoom', () => callback())
  }
}

contextBridge.exposeInMainWorld('electronAPI', api)

export type AppApi = typeof api
