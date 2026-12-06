import { describe, expect, it } from 'vitest'
import { isLiveZoomToggle, liveZoomView } from '../src/shared/liveZoom'

const f8 = { code: 'F8', key: 'F8', repeat: false, defaultPrevented: false }

describe('실시간 확대 바꾸기 키', () => {
  it('맥에서 확대 중일 때만 F8 한 번으로 바꾼다', () => {
    expect(isLiveZoomToggle(f8, 'zooming', true)).toBe(true)
    expect(isLiveZoomToggle(f8, 'resuming', true)).toBe(true)
    expect(isLiveZoomToggle(f8, 'drawing', true)).toBe(true)
  })

  it('확대 밖 · 확대 시작과 끝내는 중 · 윈도에서는 바꾸지 않는다', () => {
    expect(isLiveZoomToggle(f8, 'inactive', true)).toBe(false)
    expect(isLiveZoomToggle(f8, 'capturing', true)).toBe(false)
    expect(isLiveZoomToggle(f8, 'exiting', true)).toBe(false)
    expect(isLiveZoomToggle(f8, 'zooming', false)).toBe(false)
  })

  it('누른 채 반복 · 앞에서 쓴 키 · 다른 키는 무시한다', () => {
    expect(isLiveZoomToggle({ ...f8, repeat: true }, 'zooming', true)).toBe(false)
    expect(isLiveZoomToggle({ ...f8, defaultPrevented: true }, 'zooming', true)).toBe(false)
    expect(isLiveZoomToggle({ code: 'Space', key: ' ' }, 'zooming', true)).toBe(false)
    expect(isLiveZoomToggle({ code: 'F7', key: 'F7' }, 'zooming', true)).toBe(false)
  })
})

describe('실시간 확대 화면 자리', () => {
  it('메뉴 막대 아래 Draw 창에 맞춰 화면 영상을 위로 올린다', () => {
    const display = { bounds: { x: 0, y: 0, width: 1496, height: 967 } }
    const windowBounds = { x: 0, y: 29, width: 1496, height: 938 }

    expect(liveZoomView(display, windowBounds)).toEqual({
      width: 1496,
      height: 967,
      offsetX: 0,
      offsetY: 29
    })
  })

  it('보조 화면은 그 화면 왼쪽 위에서 잰다', () => {
    const display = { bounds: { x: 1496, y: -200, width: 2560, height: 1440 } }
    const windowBounds = { x: 1496, y: -175, width: 2560, height: 1415 }

    expect(liveZoomView(display, windowBounds)).toMatchObject({ offsetX: 0, offsetY: 25 })
  })
})
