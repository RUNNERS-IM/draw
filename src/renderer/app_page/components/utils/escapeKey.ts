type EscapeKey = Pick<KeyboardEvent, 'key' | 'repeat' | 'defaultPrevented'>

export function isSingleEscape(event: EscapeKey): boolean {
  return event.key.toLowerCase() === 'escape' && !event.repeat && !event.defaultPrevented
}

export function whiteboardKeyAction(
  event: EscapeKey,
  resizing: boolean,
  sidebarOpen: boolean,
  editingText: boolean
): 'finish-resize' | 'close-sidebar' | undefined {
  if (editingText || event.repeat || event.defaultPrevented) {
    return undefined
  }
  if (resizing && (event.key === 'Enter' || isSingleEscape(event))) {
    return 'finish-resize'
  }
  if (sidebarOpen && isSingleEscape(event)) {
    return 'close-sidebar'
  }
  return undefined
}
