// 실시간 확대: 확대한 채로 그 뒤 바뀌는 화면(코드 입력 · 영상)을 계속 받아 키워 보여 준다.
// 맥에서만 F8 로 정지 확대와 바꾼다. 화면은 배율 1 크기로 받아 CPU 사용을 줄인다.

export type LiveZoomView = {
  // 받은 화면 영상을 그릴 크기(화면 전체, 점 단위)
  width: number
  height: number
  // Draw 창 왼쪽 위가 화면 왼쪽 위에서 떨어진 거리(메뉴 막대만큼 아래로 내려가 있다)
  offsetX: number
  offsetY: number
}

type Rect = { x: number; y: number; width: number; height: number }

export function liveZoomView(display: { bounds: Rect }, windowBounds: Rect): LiveZoomView {
  return {
    width: display.bounds.width,
    height: display.bounds.height,
    offsetX: windowBounds.x - display.bounds.x,
    offsetY: windowBounds.y - display.bounds.y
  }
}

export const liveZoomFrameRate = 30

type KeyLike = { code?: string; key?: string; repeat?: boolean; defaultPrevented?: boolean }

const liveZoomStates = new Set(['zooming', 'resuming', 'drawing'])

// 확대 중(움직이며 보기 · 고정하고 그리기)에만 F8 한 번으로 바꾼다. 누른 채 반복은 무시한다.
export function isLiveZoomToggle(event: KeyLike, zoomStatus: string, isMac: boolean): boolean {
  if (!isMac || event.repeat || event.defaultPrevented) {
    return false
  }
  if (!liveZoomStates.has(zoomStatus)) {
    return false
  }

  return (event.code || '').toLowerCase() === 'f8' || (event.key || '').toLowerCase() === 'f8'
}
