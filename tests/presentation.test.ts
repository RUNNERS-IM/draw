import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  nextBadgeNumber,
  badgePoints,
  badgeTextColor
} from '../src/renderer/app_page/components/utils/numberBadge'

const { cursor, auxiliary, main, bounds, screen } = vi.hoisted(() => {
  const bounds = [
    { x: -1680, y: 40, width: 1680, height: 1000 },
    { x: 0, y: 0, width: 1280, height: 800 }
  ]
  const cursor = { x: 300, y: 220 }
  const displays = [
    { id: 1, bounds: bounds[0], scaleFactor: 1 },
    { id: 2, bounds: bounds[1], scaleFactor: 2 }
  ]
  const screen = {
    getCursorScreenPoint: vi.fn(() => cursor),
    getDisplayNearestPoint: vi.fn((point) => displays[Number(point.x >= 0)]),
    getDisplayMatching: vi.fn(() => displays[1])
  }
  const auxiliary = {
    webContents: { once: vi.fn(), send: vi.fn() },
    setIgnoreMouseEvents: vi.fn(),
    setAlwaysOnTop: vi.fn(),
    setVisibleOnAllWorkspaces: vi.fn(),
    loadURL: vi.fn(),
    getBounds: vi.fn(() => bounds[1]),
    setBounds: vi.fn(),
    isVisible: vi.fn(() => true),
    showInactive: vi.fn(),
    hide: vi.fn(),
    destroy: vi.fn()
  }
  const main = {
    ...auxiliary,
    webContents: { send: vi.fn() },
    isDestroyed: vi.fn(() => false)
  }
  return { cursor, auxiliary, main, bounds, screen }
})

vi.mock('electron', () => ({
  BrowserWindow: class {
    constructor() {
      return auxiliary
    }
  },
  screen
}))

import type { BrowserWindow } from 'electron'
import { createPresentation } from '../src/main/presentation'

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  cursor.x = 300
  cursor.y = 220
})

describe('발표 도구', () => {
  it('켜져 있을 때만 커서를 읽고 배율이 다른 화면으로 스포트라이트를 옮긴다', () => {
    vi.useFakeTimers()
    const presentation = createPresentation(() => main as unknown as BrowserWindow)
    try {
      presentation.setActive(true)
      vi.advanceTimersByTime(60)
      expect(screen.getCursorScreenPoint).not.toHaveBeenCalled()

      presentation.setHighlight(true)
      presentation.toggleSpotlight()
      expect(main.webContents.send).toHaveBeenLastCalledWith(
        'presentation_frame',
        expect.objectContaining({ x: 300, y: 220, spotlight: true, highlight: true })
      )

      cursor.x = -1300
      vi.advanceTimersByTime(30)
      auxiliary.webContents.once.mock.calls[0][1]()
      expect(auxiliary.setIgnoreMouseEvents).toHaveBeenCalledWith(true)
      expect(auxiliary.setBounds).toHaveBeenCalledWith(bounds[0])
      expect(auxiliary.webContents.send).toHaveBeenLastCalledWith(
        'presentation_frame',
        expect.objectContaining({ x: 380, y: 180, spotlight: true, highlight: true })
      )
      expect(main.webContents.send).toHaveBeenLastCalledWith('presentation_frame', null)

      presentation.setCapturing(true)
      expect(auxiliary.hide).toHaveBeenCalled()
      presentation.setCapturing(false)
      cursor.x = 300
      vi.advanceTimersByTime(30)
      expect(main.webContents.send).toHaveBeenLastCalledWith(
        'presentation_frame',
        expect.objectContaining({ x: 300, spotlight: true })
      )
    } finally {
      presentation.stop()
    }
  })

  it('남아 있는 가장 큰 번호를 이어 쓰고 그림을 모두 지우면 1부터 다시 쓴다', () => {
    const badge = (text: string, erased = false) => ({
      type: 'number',
      text,
      erased
    })
    expect(nextBadgeNumber([badge('1'), badge('2', true), badge('3')])).toBe(4)
    expect(nextBadgeNumber([badge('1'), badge('2', true)])).toBe(2)
    expect(nextBadgeNumber([badge('1'), badge('2')])).toBe(3)
    expect(nextBadgeNumber([badge('1', true)])).toBe(1)
    expect(badgePoints(100, 100, 2)).toEqual([
      [82, 82],
      [118, 118]
    ])
  })

  it('번호 글자는 실제 배경색과 대비가 더 큰 흰색 또는 검은색을 쓴다', () => {
    expect(badgeTextColor('#529be0')).toBe('#000')
    expect(badgeTextColor('#1e1e1e')).toBe('#fff')
    expect(badgeTextColor('', 60)).toBe('#000')
    expect(badgeTextColor('', 240)).toBe('#fff')
  })
})
