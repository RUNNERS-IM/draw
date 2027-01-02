import { describe, expect, it } from 'vitest'
import { shortcutKeyLabel, shortcutLabel } from '../src/shared/shortcutLabel'

describe('단축키 표시', () => {
  it('윈도에서는 되돌리기와 지우기를 Ctrl로 표시한다', () => {
    expect(shortcutLabel('Control+Z', false)).toBe('Ctrl+Z')
    expect(shortcutLabel('Control+Shift+K', false)).toBe('Ctrl+Shift+K')
    expect(shortcutKeyLabel('Alt', false)).toBe('Alt')
  })

  it('맥에서는 기존 단축키 기호를 쓰고 미지정 키는 숨긴다', () => {
    expect(shortcutLabel('Meta+Z', true)).toBe('⌘Z')
    expect(shortcutLabel('Control+Alt+K', true)).toBe('⌃⌥K')
    expect(shortcutLabel('[NULL]', false)).toBeNull()
  })
})
