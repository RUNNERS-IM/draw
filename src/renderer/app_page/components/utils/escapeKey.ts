type EscapeKey = Pick<KeyboardEvent, 'key' | 'repeat' | 'defaultPrevented'>

export function isSingleEscape(event: EscapeKey): boolean {
  return event.key.toLowerCase() === 'escape' && !event.repeat && !event.defaultPrevented
}

export function whiteboardKeyAction(
  event: EscapeKey,
  sidebarOpen: boolean,
  editingText: boolean
): 'close-sidebar' | undefined {
  if (editingText || event.repeat || event.defaultPrevented) {
    return undefined
  }
  if (sidebarOpen && isSingleEscape(event)) {
    return 'close-sidebar'
  }
  return undefined
}
