import { describe, expect, it } from 'vitest'
import {
  isSingleEscape,
  whiteboardKeyAction
} from '../src/renderer/app_page/components/utils/escapeKey'

const escape = { key: 'Escape', repeat: false, defaultPrevented: false }

describe('그리기 Esc', () => {
  it('Esc 한 번을 처리하며 키 반복과 앞에서 소비한 Esc는 무시한다', () => {
    expect(isSingleEscape(escape)).toBe(true)
    expect(isSingleEscape({ ...escape, repeat: true })).toBe(false)
    expect(isSingleEscape({ ...escape, defaultPrevented: true })).toBe(false)
  })

  it('화이트보드 크기 조절을 마치거나 옆 판만 닫는다', () => {
    expect(whiteboardKeyAction(escape, true, false, false)).toBe('finish-resize')
    expect(whiteboardKeyAction(escape, false, true, false)).toBe('close-sidebar')
    expect(whiteboardKeyAction(escape, false, false, false)).toBeUndefined()
  })

  it('글 입력이 먼저 Esc를 처리하고 아직 열린 화이트보드 옆 판을 닫지 않는다', () => {
    expect(whiteboardKeyAction(escape, false, true, true)).toBeUndefined()
    expect(
      whiteboardKeyAction({ ...escape, defaultPrevented: true }, false, true, false)
    ).toBeUndefined()
  })
})
