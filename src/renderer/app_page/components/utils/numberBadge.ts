import type { Figure, Point } from '../types'

/** 삭제된 표시는 다음 번호를 고를 때 세지 않는다. 실행 취소로 돌아오면 다시 센다. */
export function nextBadgeNumber(figures: readonly Figure[]): number {
  return figures.reduce((latest, figure) =>
    figure.type === 'number' && !figure.erased
      ? Math.max(latest, Number(figure.text))
      : latest, 0) + 1
}

export function badgePoints(x: number, y: number, widthIndex: number): Point[] {
  const radius = 12 + 3 * widthIndex
  return [[x - radius, y - radius], [x + radius, y + radius]]
}

export function resizeBadge(figure: Figure, widthIndex: number): Figure {
  const [start, end] = figure.points
  return {
    ...figure,
    widthIndex,
    points: badgePoints((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, widthIndex)
  }
}
