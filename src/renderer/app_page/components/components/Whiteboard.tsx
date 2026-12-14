import { whiteboardKeyAction } from '../utils/escapeKey'
import type { Callback } from '../types'
import { useEffect, useState } from 'react'
import './Whiteboard.scss'

import { LuSettings } from 'react-icons/lu'
import WhiteboardSidebar, { WHITEBOARD_STYLE_NAMES } from './WhiteboardSidebar'

// 칠판은 늘 화면 전체 · 불투명 · 무늬 간격 40px 이다(2026-12-14 사용자 답 「화이트보드 설정 줄이기」 1A 2A).
// 예전 판에서 줄 · 물방울 무늬를 고른 사람은 점 무늬로 보인다.
const shownPatternStyle = (patternStyle: string) =>
  WHITEBOARD_STYLE_NAMES.includes(patternStyle) ? patternStyle : 'dots'

const Whiteboard = ({
  theme,
  patternStyle,
  onChangeTheme,
  onChangePatternStyle
}: {
  theme: string
  patternStyle: string
  onChangeTheme: Callback
  onChangePatternStyle: Callback
}) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const style = shownPatternStyle(patternStyle)

  useEffect(() => {
    if (!isSidebarOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const editingText = event.target instanceof HTMLElement && event.target.isContentEditable
      if (!whiteboardKeyAction(event, isSidebarOpen, editingText)) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      setIsSidebarOpen(false)
    }

    // 앱 공용 키 처리보다 먼저 화이트보드의 Esc를 소비한다.
    window.addEventListener('keydown', handleKeyDown, true)

    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [isSidebarOpen])

  return (
    <div id="whiteboard" className={`${isSidebarOpen ? 'whiteboard--with-sidebar ' : ''}`}>
      <div
        className={`whiteboard-background whiteboard-theme--${theme} whiteboard--style-${style}`}
      />

      <WhiteboardSidebar
        theme={theme}
        patternStyle={style}
        onChangeTheme={onChangeTheme}
        onChangePatternStyle={onChangePatternStyle}
      />

      <div
        className={`whiteboard-toggle whiteboard-toggle--${theme}`}
        onClick={() => setIsSidebarOpen((prev) => !prev)}
      >
        <LuSettings className="whiteboard-toggle__icon" />
      </div>
    </div>
  )
}

export default Whiteboard
