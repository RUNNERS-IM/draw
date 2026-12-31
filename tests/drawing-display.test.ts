import { describe, expect, it, vi } from 'vitest'
import { startDrawingDisplay } from '../src/shared/drawingDisplay'
import { getPointerToolbarPosition } from '../src/shared/toolbarPosition'

const primary = { id: 1 }
const external = { id: 2 }

describe('그리기 시작 화면', () => {
  it('자동이면 기존 고정 화면 값이 남아 있어도 마우스 화면을 고른다', () => {
    expect(
      startDrawingDisplay({ mode: 'auto', display_id: '1' }, [primary, external], () => external)
    ).toBe(external)
  })

  it('고정한 화면이 있으면 마우스 위치를 읽지 않는다', () => {
    const cursor = vi.fn(() => external)
    expect(startDrawingDisplay({ mode: 'fixed', display_id: '1' }, [primary], cursor)).toBe(primary)
    expect(cursor).not.toHaveBeenCalled()
  })

  it('고정 화면이 빠지면 마우스 화면을 고른다', () => {
    expect(
      startDrawingDisplay({ mode: 'fixed', display_id: '1' }, [external], () => external)
    ).toBe(external)
  })

  it('도구 막대의 왼쪽 위에서 떨어진 거리와 화면의 시작 좌표를 함께 쓴다', () => {
    const workArea = { x: -800, y: 25, width: 800, height: 600 }
    expect(
      getPointerToolbarPosition(
        { x: 100, y: 100 },
        workArea,
        { width: 93, height: 71 },
        'horizontal',
        10
      )
    ).toEqual({ x: -727, y: 115 })
  })

  it.each([
    ['horizontal', { width: 93, height: 71 }, { x: -93, y: 554 }],
    ['vertical', { width: 59, height: 105 }, { x: -59, y: 520 }]
  ])('%s 막대를 작업 구역에 맞추고 저장 위치는 보존한다', (orientation, size, position) => {
    const anchor = Object.freeze({ x: 1400, y: 800 })
    const workArea = { x: -800, y: 25, width: 800, height: 600 }
    expect(getPointerToolbarPosition(anchor, workArea, size, orientation, 10)).toEqual(position)
    expect(anchor).toEqual({ x: 1400, y: 800 })
  })
})
