import type { Callback } from '../types'
import { useTranslation } from 'react-i18next'
import { currentLocale } from '../../../../shared/i18n'

const WHITEBOARD_THEMES = [
  { name: 'white', title: 'whiteboard.themeWhite' },
  { name: 'cream', title: 'whiteboard.themeCream' },
  { name: 'blue', title: 'whiteboard.themeBlue' },
  { name: 'slate', title: 'whiteboard.themeSlate' },
  { name: 'black', title: 'whiteboard.themeBlack' }
]
const WHITEBOARD_STYLES = [
  { name: 'plain', title: 'whiteboard.stylePlain' },
  { name: 'dots', title: 'whiteboard.styleDots' },
  { name: 'grid', title: 'whiteboard.styleGrid' }
]
export const WHITEBOARD_STYLE_NAMES = WHITEBOARD_STYLES.map((style) => style.name)

const WhiteboardSidebar = ({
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
  const { t } = useTranslation()

  return (
    <div className="whiteboard-sidebar">
      {/* 그림판은 화면 좌표 때문에 왼쪽→오른쪽으로 두지만, 글을 읽는 이 칸만은 아랍어에서 방향을 뒤집는다. */}
      <div className="whiteboard-sidebar-panel" dir={currentLocale() === 'ar' ? 'rtl' : 'ltr'}>
        <div className="whiteboard-sidebar__head">{t('whiteboard.settings')}</div>

        <div className="whiteboard-sidebar__body">
          <div className="whiteboard-sidebar__section">
            <div className="whiteboard-sidebar__section-header">
              <div className="whiteboard-sidebar__label">{t('whiteboard.theme')}</div>
            </div>
            <div className="whiteboard-sidebar__section-body">
              <div className="whiteboard-sidebar__theme-list">
                {WHITEBOARD_THEMES.map((whiteboardTheme) => (
                  <div
                    key={whiteboardTheme.name}
                    className={`whiteboard-sidebar__theme${theme === whiteboardTheme.name ? ' active' : ''}`}
                    onClick={() => onChangeTheme(whiteboardTheme.name)}
                  >
                    <div
                      className={`whiteboard-sidebar__theme-preview whiteboard-sidebar__theme-preview--${whiteboardTheme.name}`}
                    />

                    <div>{t(whiteboardTheme.title)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="whiteboard-sidebar__section">
            <div className="whiteboard-sidebar__section-header">
              <div className="whiteboard-sidebar__label">{t('whiteboard.style')}</div>
            </div>
            <div className="whiteboard-sidebar__section-body">
              <div className="whiteboard-sidebar__style-list">
                {WHITEBOARD_STYLES.map((whiteboardStyle) => (
                  <div
                    key={whiteboardStyle.name}
                    className={`whiteboard-sidebar__style${patternStyle === whiteboardStyle.name ? ' active' : ''}`}
                    onClick={() => onChangePatternStyle(whiteboardStyle.name)}
                  >
                    <div className="whiteboard-sidebar__style-preview-wrapper">
                      <div
                        className={`whiteboard-sidebar__style-preview whiteboard-sidebar__style-preview--${whiteboardStyle.name}`}
                      />
                    </div>

                    <div>{t(whiteboardStyle.title)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default WhiteboardSidebar
