type DrawingMonitor = { mode: string; display_id?: string | null }

export function fixedDrawingDisplay<T extends { id: number }>(
  options: DrawingMonitor,
  displays: readonly T[]
): T | undefined {
  return options.mode === 'fixed'
    ? displays.find((display) => String(display.id) === options.display_id)
    : undefined
}

export function startDrawingDisplay<T extends { id: number }>(
  options: DrawingMonitor,
  displays: readonly T[],
  cursorDisplay: () => T
): T {
  return fixedDrawingDisplay(options, displays) ?? cursorDisplay()
}
