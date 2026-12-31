const macModifiers: Record<string, string> = {
  Meta: '⌘',
  Control: '⌃',
  Alt: '⌥',
  Shift: '⇧'
}

export function shortcutKeyLabel(key: string, isMac: boolean) {
  if (isMac) {
    return macModifiers[key] ?? key
  }
  return key === 'Control' ? 'Ctrl' : key
}

export function shortcutLabel(shortcut: string, isMac: boolean) {
  if (!shortcut || shortcut === '[NULL]') {
    return null
  }
  return shortcut
    .split('+')
    .map((key) => shortcutKeyLabel(key, isMac))
    .join(isMac ? '' : '+')
}
