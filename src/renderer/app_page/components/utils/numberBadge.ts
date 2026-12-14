import type { Figure, Point } from '../types'

/** 삭제된 표시는 다음 번호를 고를 때 세지 않는다. 실행 취소로 돌아오면 다시 센다. */
export function nextBadgeNumber(
  figures: readonly (Pick<Figure, 'type' | 'text'> & { erased?: boolean })[]
): number {
  return (
    figures.reduce(
      (latest, figure) =>
        figure.type === 'number' && !figure.erased ? Math.max(latest, Number(figure.text)) : latest,
      0
    ) + 1
  )
}

export function badgePoints(x: number, y: number, widthIndex: number): Point[] {
  const radius = 12 + 3 * widthIndex
  return [
    [x - radius, y - radius],
    [x + radius, y + radius]
  ]
}

export function resizeBadge(figure: Figure, widthIndex: number): Figure {
  const [start, end] = figure.points
  return {
    ...figure,
    widthIndex,
    points: badgePoints((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, widthIndex)
  }
}

/** 흰색과 검은색 중 배경과 대비가 더 큰 쪽을 고른다. */
export function badgeTextColor(hex: string, rainbowHue?: number): '#000' | '#fff' {
  const hue = (((rainbowHue ?? 0) % 360) + 360) % 360
  const channels =
    rainbowHue === undefined
      ? [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
      : [0, 8, 4].map((channel) => {
          const sector = (channel + hue / 30) % 12
          return 0.5 - 0.45 * Math.max(-1, Math.min(sector - 3, 9 - sector, 1))
        })
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
  return luminance > Math.sqrt(0.0525) - 0.05 ? '#000' : '#fff'
}
