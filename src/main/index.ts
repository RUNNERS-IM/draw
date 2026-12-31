// 오류 자동 수집은 다른 코드보다 먼저 켠다.
import { flushErrorReport } from './errorReport'
import { beginSharing, shareTarget } from './capture-session'
import { foregroundWindow, saveCapture } from './capture'
import { createPresentation } from './presentation'
import { pageUrl, preloadPath } from './pages'
import {
  app,
  Tray,
  Menu,
  BrowserWindow,
  screen,
  globalShortcut,
  shell,
  ipcMain,
  nativeTheme,
  systemPreferences,
  dialog,
  clipboard,
  desktopCapturer,
  autoUpdater
} from 'electron'
import Store from 'electron-store'
import { isDeepStrictEqual } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import {
  getPointerToolbarOffset,
  getPointerToolbarPosition,
  isToolbarReversed,
  type ToolbarPosition
} from '../shared/toolbarPosition'
import { fixedDrawingDisplay, startDrawingDisplay } from '../shared/drawingDisplay'
import { t, setLocale, currentLocale } from '../shared/i18n'
import { loginItemsAllowed } from './loginItems'
import { startUpdates, checkNow, registerUpdatePage } from './updates'
import { startAccount, accountForTest } from './account'
import { prepareTestShots, readTestShots } from './runners/test-shots'
import { runDrawTestShots } from './testShots'
import { allowsShotAccount, runDrawLiveStartup } from './test-shot-isolation'

// 시험 촬영 모드(RUNNERS_TEST_SHOTS). 출시 빌드에는 들어가지 않는다.
const testShots = DRAW_TEST_BUILD ? readTestShots() : null
prepareTestShots(testShots, app.commandLine)
const videoShots = testShots?.scopes.includes('video') ?? false
const shotData = testShots ? fs.mkdtempSync(path.join(tmpdir(), 'draw-test-shots-')) : null
if (shotData) {
  app.setPath('userData', shotData)
  app.on('quit', () => {
    fs.rmSync(shotData, { recursive: true, force: true, maxRetries: 3 })
  })
}

const isDevelopment = process.env.NODE_ENV === 'development'
const isDebugLoggingEnabled = process.env.DRAW_DEBUG === '1'
const isLoggingEnabled = isDevelopment || isDebugLoggingEnabled

const isMac = process.platform === 'darwin'
const isLinux = process.platform === 'linux'
const isWin = process.platform === 'win32'

const KEY_SHOW_HIDE_APP = 'CmdOrCtrl+Shift+A'
const KEY_SHOW_HIDE_TOOLBAR = 'CmdOrCtrl+T'
const KEY_CLEAR_DESK = 'CmdOrCtrl+K'
const KEY_SETTINGS = 'CmdOrCtrl+,'
const KEY_Q = 'CmdOrCtrl+Q'
const KEY_NULL = '[NULL]'

// 첫 판은 그리기만 한다. 화이트보드와 확대는 코드만 두고 단축키를 비워 꺼 둔다.
const KEY_SHOW_HIDE_WHITEBOARD = KEY_NULL
const KEY_START_ZOOM = KEY_NULL

const EXTENDED_TOOLBAR_WINDOW_MARGIN = 10
const EXTENDED_TOOLBAR_WINDOW_PADDING = 5
const EXTENDED_TOOLBAR_MODE_SWITCHER_WIDTH = 44
const EXTENDED_TOOLBAR_MODE_SWITCHER_HEIGHT = 56
const EXTENDED_TOOLBAR_SLIDER_SIZE = 17

// Reserve an arrow slot on both sides so flipping it never moves the native window or icon.
const EXTENDED_TOOLBAR_HORIZONTAL_WINDOW_SIZE = {
  width:
    EXTENDED_TOOLBAR_WINDOW_MARGIN +
    EXTENDED_TOOLBAR_MODE_SWITCHER_WIDTH +
    2 * EXTENDED_TOOLBAR_SLIDER_SIZE +
    EXTENDED_TOOLBAR_WINDOW_PADDING,
  height:
    EXTENDED_TOOLBAR_WINDOW_MARGIN +
    EXTENDED_TOOLBAR_MODE_SWITCHER_HEIGHT +
    EXTENDED_TOOLBAR_WINDOW_PADDING
}
const EXTENDED_TOOLBAR_VERTICAL_WINDOW_SIZE = {
  width:
    EXTENDED_TOOLBAR_WINDOW_MARGIN +
    EXTENDED_TOOLBAR_MODE_SWITCHER_WIDTH +
    EXTENDED_TOOLBAR_WINDOW_PADDING,
  height:
    EXTENDED_TOOLBAR_WINDOW_MARGIN +
    EXTENDED_TOOLBAR_MODE_SWITCHER_HEIGHT +
    2 * EXTENDED_TOOLBAR_SLIDER_SIZE +
    EXTENDED_TOOLBAR_WINDOW_PADDING
}

const PANEL_WIDTH = 300
const PANEL_GAP = 4
const PANEL_BLUR_GUARD_MS = 300
const PANEL_REOPEN_GUARD_MS = 300
const HELP_URL = 'https://github.com/RUNNERS-IM/draw/issues'
// 「로그인할 때 열기」를 처음 한 번 켰다는 표시 파일(앱 데이터 폴더).
const LAUNCH_ON_LOGIN_APPLIED = 'open-at-login-default'

// 설정 창 크기는 Split 설정 창과 같다(2026-11-08 창 통일 결정).
const SETTINGS_WIDTH = 656
const SETTINGS_HEIGHT = 700
const SETTINGS_MIN_HEIGHT = 420
const SETTINGS_TABS = ['draw', 'general', 'account', 'about'] as const
type SettingsTab = (typeof SETTINGS_TABS)[number]

let lastShortcutTime = 0
const throttleDelay = 250
const updateStoreDelay = 300

const schema = {
  capture_folder: {
    type: 'string',
    default: path.join(app.getPath('home'), 'prompt-inbox', 'Draw')
  },
  key_binding_capture: { type: 'string', default: 'CmdOrCtrl+Shift+S' },
  show_whiteboard: {
    type: 'boolean',
    default: false
  },
  whiteboard_color: {
    type: 'string',
    default: 'white'
  },
  whiteboard_layout: {
    type: 'object',
    default: {
      x: 10,
      y: 10,
      width: 80,
      height: 80
    }
  },
  whiteboard_opacity: {
    type: 'number',
    default: 100
  },
  whiteboard_style: {
    type: 'string',
    default: 'dots'
  },
  whiteboard_spacing: {
    type: 'number',
    default: 40
  },
  show_tool_bar: {
    type: 'boolean',
    default: true
  },
  disable_toolbar_in_pointer_mode: {
    type: 'boolean',
    default: false
  },
  tool_bar_orientation: {
    type: 'string',
    enum: ['horizontal', 'vertical'],
    default: 'vertical'
  },
  tool_bar_x: {
    type: 'number',
    default: 16
  },
  tool_bar_y: {
    type: 'number',
    default: 120
  },
  tool_bar_active_tool: {
    type: 'string',
    default: 'pen'
  },
  tool_bar_active_color_index: {
    type: 'number',
    default: 1
  },
  tool_bar_color_palette: {
    type: 'object',
    default: {
      color_1: '#529BE0',
      color_2: '#E05252',
      color_3: '#52E06C',
      color_4: '#E0A552',
      color_5: '#FFFFFF',
      color_6: '#1E1E1E'
    }
  },
  tool_bar_active_weight_index: {
    type: 'number',
    default: 2
  },
  tool_bar_default_brush: {
    type: 'string',
    default: 'pen'
  },
  tool_bar_default_figure: {
    type: 'string',
    default: 'arrow'
  },
  tool_bar_collapsed: {
    type: 'boolean',
    default: false
  },
  active_monitor_id: {
    // show on what monitor we renderED draw window last time
    type: 'number'
  },
  show_drawing_border: {
    type: 'boolean',
    default: true
  },
  cursor_highlight: { type: 'boolean', default: false },
  key_binding_spotlight: { type: 'string', default: KEY_NULL },
  cute_cursor_mode: {
    type: 'string',
    enum: ['permanent', 'fade', 'dot', 'hidden'],
    default: 'permanent'
  },
  pen_smoothing: {
    type: 'boolean',
    default: true
  },
  app_icon_color: {
    type: 'string',
    default: 'default'
  },
  launch_on_login: {
    type: 'boolean',
    default: false
  },
  auto_check_updates: {
    type: 'boolean',
    default: true
  },
  update_checked_at: {
    type: 'number',
    default: 0
  },
  update_later_on: {
    type: 'string',
    default: ''
  },
  update_ready: {
    type: ['object', 'null'],
    default: null
  },
  key_binding_show_hide_app: {
    type: 'string',
    default: KEY_SHOW_HIDE_APP
  },
  key_binding_show_hide_toolbar: {
    type: 'string',
    default: KEY_SHOW_HIDE_TOOLBAR
  },
  key_binding_show_hide_whiteboard: {
    type: 'string',
    default: KEY_SHOW_HIDE_WHITEBOARD
  },
  key_binding_clear_desk: {
    type: 'string',
    default: KEY_CLEAR_DESK
  },
  fade_disappear_after_ms: {
    type: 'number',
    default: 1500
  },
  fade_out_duration_time_ms: {
    type: 'number',
    default: 1000
  },
  laser_time: {
    type: 'number',
    default: 2000
  },
  swap_colors_indexes: {
    type: 'array',
    default: [1, 2]
  },
  // 예전 판 「켤 때 작은 막대 띄우기」 값. 2026-12-14 「작은 막대 설정 두 칸」 1A 로 칸을 없애 더 읽지 않는다.
  starts_hidden: {
    type: 'boolean',
    default: false
  },
  first_launch_done: {
    type: 'boolean',
    default: false
  },
  show_tray_icon: {
    type: 'boolean',
    default: true
  },
  clear_drawings_on_hide: {
    type: 'boolean',
    default: false
  },
  drawing_monitor: {
    type: 'object',
    default: {
      mode: 'auto', // auto | fixed
      display_id: null,
      label: null
    }
  }
}

// rawLog('[STORE PATH]:', app.getPath('userData') + '/config.json');
const store = new Store<Record<string, any>>({
  schema: schema as any
})

if (videoShots) {
  store.set({
    show_drawing_border: false,
    tool_bar_x: 7,
    tool_bar_y: 40,
    cute_cursor_mode: 'hidden'
  })
}

store.onDidChange('show_tool_bar', () => {
  updateExternalToolbarVisibility()
  updateContextMenu()
})
store.onDidChange('show_whiteboard', () => {
  updateContextMenu()
})

if (isLoggingEnabled) {
  rawLog('Initial store: ', store.store)

  store.onDidAnyChange((newStore, oldStore) => {
    const storeDiff = Object.fromEntries(
      Object.entries(newStore).filter(([key, value]) => !isDeepStrictEqual(value, oldStore?.[key]))
    )

    rawLog('Updated store: ', storeDiff)
  })
}

let tray: Tray | null = null
let mainWindow: BrowserWindow
let extendedToolbarWindow: BrowserWindow
let settingsWindow: BrowserWindow | null = null
// 설정 창이 처음 열릴 때 보여 줄 탭. 화면이 get_configuration 으로 한 번 받아 간다.
let settingsTab: SettingsTab = 'draw'
let panelWindow: BrowserWindow
let panelOpenedAt = 0
let panelClosedAt = 0

let isQuitting = false
let startAsHidden = false
let drawingMode = false
const presentation = createPresentation(() => mainWindow || null)
let zoomMode = false
let zoomModeStarting = false

let placedToolbarPosition: ToolbarPosition | undefined
let extendedToolbarPositionStoreTimeout: ReturnType<typeof setTimeout> | null = null

const iconSrc = {
  WHITE: path.resolve(__dirname, '../renderer/assets/trayIconWhite.png'),
  BLACK: path.resolve(__dirname, '../renderer/assets/trayIconBlack.png'),
  DARWIN_TEMPLATE: path.resolve(__dirname, '../renderer/assets/trayIconTemplate@2x.png')
}

function getTrayIconPath() {
  if (isMac) {
    return iconSrc.DARWIN_TEMPLATE
  }

  const appIconColor = store.get('app_icon_color')

  if (appIconColor === 'white') {
    return iconSrc.WHITE
  }
  if (appIconColor === 'black') {
    return iconSrc.BLACK
  }

  if (isWin && nativeTheme.shouldUseDarkColors) {
    return iconSrc.WHITE
  }
  if (isWin) {
    return iconSrc.BLACK
  }

  if (isLinux) {
    return iconSrc.WHITE
  }

  return iconSrc.BLACK
}

function updateContextMenu() {
  rawLog('Updating context menu...')

  if (!tray) {
    return
  }

  const key_show_hide_app = store.get('key_binding_show_hide_app')
  const key_show_hide_toolbar = store.get('key_binding_show_hide_toolbar')
  const key_clear_desk = store.get('key_binding_clear_desk')

  const accelForTray = (accel: string) => {
    if (!accel) {
      return undefined
    }
    if (accel === KEY_NULL) {
      return undefined
    }

    if (isLinux) {
      return undefined
    } // Disable tray menu accelerators on Linux

    return accel
  }

  const withAccelHint = (label: string, accel: string) => {
    if (!accel) {
      return label
    }
    if (accel === KEY_NULL) {
      return label
    }

    if (isLinux) {
      return `${label} (${normalizeAcceleratorForUI(accel)})`
    }

    return label
  }

  sendPanelState()

  // 맥은 메뉴 막대 패널을 쓴다. 윈도우 · 리눅스는 패널을 옮기기 전까지 기본 메뉴를 쓴다.
  if (isMac) {
    return
  }

  const contextMenu = Menu.buildFromTemplate([
    {
      label: withAccelHint(t('menu.toggleDraw'), key_show_hide_app),
      accelerator: accelForTray(key_show_hide_app),
      click: toggleDrawOrPointerMode
    },
    {
      label: withAccelHint(t('menu.toolbar'), key_show_hide_toolbar),
      accelerator: accelForTray(key_show_hide_toolbar),
      click: toggleToolbar
    },
    {
      label: withAccelHint(t('menu.clear'), key_clear_desk),
      accelerator: accelForTray(key_clear_desk),
      click: resetScreen
    },
    { type: 'separator' },
    {
      label: withAccelHint(t('panel.settings'), KEY_SETTINGS),
      accelerator: accelForTray(KEY_SETTINGS),
      click: () => showSettingsWindow()
    },
    {
      label: t('panel.help'),
      click: () => shell.openExternal(HELP_URL)
    },
    { type: 'separator' },
    {
      label: withAccelHint(t('panel.quit'), KEY_Q),
      accelerator: accelForTray(KEY_Q),
      click: quitApp
    }
  ])

  tray.setContextMenu(contextMenu)
}

function registerTrayTheme() {
  nativeTheme.on('updated', () => {
    tray?.setImage(getTrayIconPath())
  })
}

// 「메뉴 막대에 아이콘 보이기」를 끄면 아이콘을 없앤다. 다시 열 때는 Split 처럼 Draw 를 한 번 더 열면 설정이 뜬다.
function updateTray() {
  if (testShots) {
    return
  }
  if (!store.get('show_tray_icon')) {
    hidePanel()
    tray?.destroy()
    tray = null
    return
  }

  if (tray) {
    return
  }

  tray = new Tray(getTrayIconPath())
  tray.setToolTip('Draw')

  if (isMac) {
    tray.on('click', togglePanel)
    tray.on('right-click', togglePanel)
  }

  if (isWin || isLinux) {
    tray.on('click', () => {
      toggleDrawOrPointerMode()
    })
  }

  updateContextMenu()
}

function setShowTrayIcon(value: boolean) {
  rawLog('Setting show tray icon:', value)

  store.set('show_tray_icon', value)
  updateTray()

  return isTrayShown()
}

function isTrayShown() {
  return !!tray && !tray.isDestroyed()
}

// Draw 를 다시 열었을 때: 아이콘을 숨겼으면 설정을 열어 되돌릴 길을 준다. 아이콘이 있으면 예전처럼 그리기를 켠다.
function openedAgain() {
  if (!store.get('show_tray_icon')) {
    showSettingsWindow('general')
    return
  }

  if (mainWindow) {
    enableDrawMode()
  }
}

function createPanelWindow() {
  panelWindow = new BrowserWindow({
    type: isMac ? 'panel' : undefined, // 맥 패널 창: 눌러도 맨 앞 앱이 바뀌지 않는다
    width: PANEL_WIDTH,
    height: 480,
    useContentSize: true,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: !videoShots,
    hasShadow: true,
    roundedCorners: true,
    title: 'Draw',
    vibrancy: 'menu',
    visualEffectState: 'active',
    backgroundColor: '#00000000',
    webPreferences: {
      nodeIntegration: false,
      backgroundThrottling: false,
      preload: preloadPath('panel_page')
    }
  })

  panelWindow.setAlwaysOnTop(true, 'pop-up-menu')
  panelWindow.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true
  })
  panelWindow.loadURL(pageUrl('panel_page'))

  panelWindow.on('blur', () => {
    rawLog('Panel blur', Date.now() - panelOpenedAt)

    // 패널을 여는 클릭이 곧바로 포커스 잃음을 보내는 일이 있어 잠깐은 무시한다.
    if (Date.now() - panelOpenedAt < PANEL_BLUR_GUARD_MS) {
      return
    }

    hidePanel()
  })

  panelWindow.on('closed', () => {
    panelWindow = null!
  })
}

function placePanelUnderTray() {
  if (!tray) {
    return
  }

  const [width, height] = panelWindow.getSize()
  const icon = tray.getBounds()
  const display = screen.getDisplayNearestPoint({ x: icon.x, y: icon.y })
  const area = display.workArea
  const x = Math.round(icon.x + icon.width / 2 - width / 2)
  const y = icon.y + icon.height + PANEL_GAP

  panelWindow.setPosition(
    Math.min(Math.max(x, area.x + PANEL_GAP), area.x + area.width - width - PANEL_GAP),
    Math.min(Math.max(y, area.y), area.y + area.height - height),
    false
  )
}

function togglePanel() {
  if (!panelWindow) {
    return
  }

  if (panelWindow.isVisible()) {
    hidePanel()
    return
  }

  // 패널이 열려 있을 때 아이콘을 누르면 먼저 포커스를 잃어 닫히므로, 그 클릭으로 다시 열지 않는다.
  if (Date.now() - panelClosedAt < PANEL_REOPEN_GUARD_MS) {
    return
  }

  showPanel()
}

function showPanel() {
  // 클릭 모드로 돌아올 때 앱을 숨기므로(releaseFocusBack), 먼저 숨김을 풀어야 패널이 보인다.
  if (!videoShots && isMac && app.isHidden()) {
    app.show()
  }

  sendPanelState()
  placePanelUnderTray()
  panelOpenedAt = Date.now()
  panelWindow.show()
  panelWindow.focus()
}

function hidePanel() {
  if (!panelWindow || !panelWindow.isVisible()) {
    return
  }

  panelClosedAt = Date.now()
  panelWindow.hide()

  // 그리는 중이었다면 키 입력이 다시 그림판으로 가게 한다.
  if (drawingMode && mainWindow) {
    mainWindow.focus()
  }
}

function getPanelState() {
  return {
    version: app.getVersion(),
    drawing: drawingMode,
    showToolbar: store.get('show_tool_bar'),
    keys: {
      draw: normalizeKeyForPanel(store.get('key_binding_show_hide_app')),
      toolbar: normalizeKeyForPanel(store.get('key_binding_show_hide_toolbar')),
      capture: normalizeKeyForPanel(store.get('key_binding_capture')),
      clear: normalizeKeyForPanel(store.get('key_binding_clear_desk')),
      settings: normalizeKeyForPanel(KEY_SETTINGS),
      quit: normalizeKeyForPanel(KEY_Q)
    }
  }
}

function normalizeKeyForPanel(accelerator: string) {
  if (!accelerator || accelerator === KEY_NULL) {
    return undefined
  }

  if (!isMac) {
    return accelerator.replace('CmdOrCtrl', 'Ctrl')
  }

  return accelerator
    .replace('CmdOrCtrl', '⌘')
    .replace('Command', '⌘')
    .replace('Shift', '⇧')
    .replace('Alt', '⌥')
    .replace('Control', '⌃')
    .replaceAll('+', '')
}

function sendPanelState() {
  if (!panelWindow || panelWindow.isDestroyed()) {
    return
  }

  panelWindow.webContents.send('panel_state_changed', getPanelState())
}

const panelActions = {
  toggle_draw: () => toggleDrawOrPointerMode(),
  toggle_toolbar: () => toggleToolbar(),
  capture: () => void capture(),
  clear: () => resetScreen(),
  settings: () => showSettingsWindow(),
  help: () => shell.openExternal(HELP_URL),
  quit: () => quitApp()
}

function createMainWindow() {
  const currentDisplay = getLockedMonitor() || getActiveMonitor() || getUnderCursorMonitor()

  if (store.get('active_monitor_id') !== currentDisplay.id) {
    store.set('active_monitor_id', currentDisplay.id)
  }

  let {
    x: displayX,
    y: displayY,
    width: displayWidth,
    height: displayHeight
  } = currentDisplay.workArea

  let isResizable = false
  let hasDevTools = false

  if (videoShots) {
    displayWidth = 580
    displayHeight = 552
  } else if (isDevelopment) {
    displayWidth = 500
    displayHeight = 500
    isResizable = true
    hasDevTools = true
  }

  mainWindow = new BrowserWindow({
    show: false,
    x: displayX,
    y: displayY,
    width: displayWidth,
    height: displayHeight,
    transparent: true,
    backgroundColor: '#00000000', // 8-symbol ARGB
    resizable: isResizable,
    minimizable: false,
    maximizable: false,
    frame: false,
    hasShadow: false,
    alwaysOnTop: !videoShots,
    skipTaskbar: true,
    opacity: 0.9999999, // Fix transparency rendering artifacts
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      backgroundThrottling: !videoShots,
      nodeIntegration: false,
      preload: preloadPath('app_page')
    }
  })

  mainWindow.loadURL(pageUrl('app_page'))
  if (!videoShots) {
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    mainWindow.setAlwaysOnTop(true)
  }

  mainWindow.on('close', function (event) {
    rawLog('Main window: on close')

    if (isQuitting) {
      return
    }

    event.preventDefault()

    hideApp()
  })

  mainWindow.on('closed', function () {
    mainWindow = null!

    app.quit()
  })

  mainWindow.webContents.setVisualZoomLevelLimits(1, 1)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (
      (input.control || input.meta) &&
      ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())
    ) {
      event.preventDefault()
    }
  })
  mainWindow.webContents.on('did-finish-load', () => presentation.rendererLoaded())
  mainWindow.webContents.on('did-start-loading', () => {
    zoomModeStarting = false
    presentation.setCapturing(false)
    zoomMode = false

    updateContextMenu()
  })

  rawLog('Main Window:', currentDisplay.workArea)
}

function createExtendedToolbarWindow() {
  let hasDevTools = false

  if (isDevelopment) {
    hasDevTools = true
  }

  extendedToolbarWindow = new BrowserWindow({
    show: false,
    ...getExtendedToolbarWindowSize(),
    transparent: true,
    backgroundColor: '#00000000', // 8-symbol ARGB
    resizable: false,
    minimizable: false,
    maximizable: false,
    frame: false,
    hasShadow: false,
    alwaysOnTop: !videoShots,
    skipTaskbar: true,
    opacity: 0.9999999, // Fix transparency rendering artifacts
    autoHideMenuBar: true,
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: preloadPath('extended_toolbar_page')
    }
  })

  extendedToolbarWindow.loadURL(pageUrl('extended_toolbar_page'))
  if (!videoShots) {
    extendedToolbarWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    extendedToolbarWindow.setAlwaysOnTop(true)
  }

  extendedToolbarWindow.on('close', function (event) {
    rawLog('Extended toolbar window: on close')

    if (isQuitting) {
      return
    }

    event.preventDefault()

    hideApp()
  })

  extendedToolbarWindow.on('closed', () => {
    if (extendedToolbarPositionStoreTimeout) {
      clearTimeout(extendedToolbarPositionStoreTimeout)
      extendedToolbarPositionStoreTimeout = null
    }

    extendedToolbarWindow = null!

    app.quit()
  })

  extendedToolbarWindow.on('moved', () => {
    updateExtendedToolbarDirection()
    const { x, y } = extendedToolbarWindow.getBounds()
    if (placedToolbarPosition?.x === x && placedToolbarPosition.y === y) {
      return
    }
    placedToolbarPosition = undefined
    scheduleStoreToolbarPositionFromExtendedWindow()
  })

  extendedToolbarWindow.webContents.once('did-finish-load', () => {
    if (startAsHidden) {
      return
    }

    if (store.get('first_launch_done')) {
      enablePointerMode()
      return
    }

    // 설치 뒤 맨 처음 켤 때만 바로 그려 볼 수 있게 그리기 모드로 시작한다.
    store.set('first_launch_done', true)
    startDrawingWhenMainWindowLoaded()
  })

  extendedToolbarWindow.webContents.setVisualZoomLevelLimits(1, 1)
  extendedToolbarWindow.webContents.on('before-input-event', (event, input) => {
    if (
      (input.control || input.meta) &&
      ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())
    ) {
      event.preventDefault()
    }
  })
}

function showSettingsWindow(tab?: SettingsTab) {
  if (zoomModeStarting) {
    return
  }

  withThrottle(() => {
    if (settingsWindow) {
      if (tab) {
        settingsWindow.webContents.send('open_settings_tab', tab)
      }
      if (isMac) {
        app.focus({ steal: true })
      }
      settingsWindow.show()
      settingsWindow.focus()
    } else {
      settingsTab = tab ?? 'draw'
      createSettingsWindow()
    }

    if (drawingMode) {
      enablePointerMode()
    }
  })
}

function createSettingsWindow() {
  rawLog('Creating settings window...')

  let hasDevTools = false

  if (isDevelopment) {
    hasDevTools = true
  }

  settingsWindow = new BrowserWindow({
    show: false,
    width: SETTINGS_WIDTH,
    height: SETTINGS_HEIGHT,
    minWidth: SETTINGS_WIDTH,
    minHeight: SETTINGS_MIN_HEIGHT,
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    title: t('settings.title'),
    // 맥은 창 단추 옆에 제목을 그리지 않고, 화면이 가운데에 지금 탭 이름을 그린다(Split 과 같음).
    ...(isMac ? { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 12, y: 10 } } : {}),
    webPreferences: {
      devTools: hasDevTools,
      nodeIntegration: false,
      preload: preloadPath('settings_page')
    }
  })
  settingsWindow.center()

  settingsWindow.loadURL(pageUrl('settings_page'))
  settingsWindow.on('page-title-updated', (event) => event.preventDefault())

  settingsWindow.on('closed', () => {
    settingsWindow = null
  })

  // 정보 탭의 링크는 브라우저로 연다.
  settingsWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)

    return { action: 'deny' }
  })

  settingsWindow.webContents.on('did-finish-load', () => {
    if (isMac) {
      app.focus({ steal: true })
    }
    settingsWindow?.show()
    settingsWindow?.focus()
  })

  settingsWindow.webContents.setVisualZoomLevelLimits(1, 1)
  settingsWindow.webContents.on('before-input-event', (event, input) => {
    if (
      (input.control || input.meta) &&
      ['+', '=', '-', '0', 'numadd', 'numsub'].includes(input.key.toLowerCase())
    ) {
      event.preventDefault()
    }
  })
}

// Must be before "app.whenReady()"
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0) // return is forbidden in this context
}

app.on('second-instance', () => {
  openedAgain()
})

// 맥에서 Finder · Launchpad 로 Draw 를 다시 열었을 때. 아이콘을 숨겼을 때만 설정을 연다.
app.on('activate', () => {
  if (!store.get('show_tray_icon')) {
    showSettingsWindow('general')
  }
})

app.commandLine.appendSwitch('disable-pinch')

app.whenReady().then(() => {
  setLocale(
    testShots ? [testShots.langs[0]] : [...app.getPreferredSystemLanguages(), app.getLocale()]
  )

  hideDock()

  runDrawLiveStartup(Boolean(testShots), () => {
    startAsHiddenCheck()
    applyLaunchOnLoginDefault()
    startAccount()
    store.onDidChange(
      'capture_folder',
      beginSharing(() => store.get('capture_folder'))
    )
    logDisplays()
  })
  if (testShots && !videoShots && allowsShotAccount(process.env.DRAW_API_URL)) {
    startAccount()
  } else if (testShots) {
    ipcMain.handle('account_email', () => null)
    ipcMain.handle('account_profile', () => ({ email: null, nickname: null, custom: false }))
  }

  createMainWindow()
  presentation.setHighlight(store.get('cursor_highlight') === true)
  createExtendedToolbarWindow()
  createPanelWindow()

  setApplicationMenu()
  runDrawLiveStartup(Boolean(testShots), () => {
    registerTrayTheme()
    updateTray()
  })
  updateContextMenu()

  // 아이콘을 숨겨 둔 채 켜면 되돌릴 길이 보이도록 설정을 연다(Split 과 같음).
  if (!store.get('show_tray_icon') && !startAsHidden) {
    showSettingsWindow('general')
  }

  registerUpdatePage()
  runDrawLiveStartup(Boolean(testShots), () => {
    startUpdates({
      store,
      beforeInstall: () => {
        isQuitting = true
        flushExtendedToolbarPosition()
      }
    })
  })

  if (DRAW_TEST_BUILD && testShots) {
    runDrawTestShots(testShots, {
      setLanguage: setTestLanguage,
      enableDrawMode,
      enablePointerMode,
      showPanel,
      hidePanel,
      showSettingsWindow,
      setShowTrayIcon,
      isTrayShown,
      openedAgain,
      settingsAccelerator: settingsMenuAccelerator,
      getWindows: () => ({
        mainWindow,
        extendedToolbarWindow,
        panelWindow,
        settingsWindow
      }),
      isDrawing: () => drawingMode,
      account: accountForTest
    })
  }

  runDrawLiveStartup(Boolean(testShots), () => {
    registerGlobalShortcuts()
    setApplicationName()
    screen.on('display-added', handleDisplayChange)
    screen.on('display-removed', handleDisplayChange)
    screen.on('display-metrics-changed', handleDisplayChange)
  })
})

app.on('before-quit', () => {
  isQuitting = true
  flushExtendedToolbarPosition()
})

autoUpdater.on('before-quit-for-update', () => {
  isQuitting = true
  flushExtendedToolbarPosition()
})

app.on('will-quit', () => {
  rawLog('Will quit app... (Unregister all shortcuts)')

  unRegisterGlobalShortcuts()
  presentation.stop()
})

app.on('window-all-closed', () => {
  rawLog('All windows closed.')

  app.quit()
})

// 시험 촬영에서 언어를 바꾼다. 메인 글(메뉴 · 메뉴 막대)을 다시 만들고, 창은 preload 가 언어를 다시 읽게 새로 불러온다.
async function setTestLanguage(lang: string) {
  if (currentLocale() === lang) {
    return
  }
  setLocale([lang])
  setApplicationMenu()
  updateTray()
  updateContextMenu()
  settingsWindow?.close()
  const reloads = [mainWindow, extendedToolbarWindow, panelWindow].map(
    (window) =>
      new Promise<void>((resolve) => {
        window.webContents.once('did-finish-load', () => resolve())
        window.webContents.reload()
      })
  )
  await Promise.all(reloads)
  await new Promise((resolve) => setTimeout(resolve, 800))
}

function startDrawingWhenMainWindowLoaded() {
  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', enableDrawMode)
    return
  }

  enableDrawMode()
}

function startAsHiddenCheck() {
  if (safeWasOpenedAtLogin()) {
    startAsHidden = true
  }
}

function hideDock() {
  if (isMac) {
    app.dock?.hide()
  }
}

ipcMain.on('get_locale', (event) => {
  event.returnValue = currentLocale()
})

ipcMain.handle('panel_state', () => getPanelState())

ipcMain.handle('panel_action', (_event, name) => {
  hidePanel()
  panelActions[name as keyof typeof panelActions]?.()

  return null
})

ipcMain.handle('fit_window_height', (event, height) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    return null
  }

  const [width] = window.getContentSize()
  window.setContentSize(width, height)

  return null
})

// https 주소만 연다. 잘못된 값이 다른 프로그램을 띄우지 못하게 한다.
ipcMain.handle('open_external', (_event, url) => {
  try {
    if (new URL(url).protocol === 'https:') {
      shell.openExternal(url)
    }
  } catch {
    rawLog('Bad url:', url)
  }

  return null
})

ipcMain.handle('set_show_tray_icon', (_event, value) => {
  return setShowTrayIcon(!!value)
})

ipcMain.handle('check_update', () => {
  checkNow()

  return null
})

ipcMain.handle('set_auto_check_updates', (_event, value) => {
  store.set('auto_check_updates', value)

  return null
})

ipcMain.handle('get_app_version', () => {
  return app.getVersion()
})

ipcMain.handle('get_settings', () => {
  return {
    show_whiteboard: store.get('show_whiteboard'),
    whiteboard_color: store.get('whiteboard_color'),
    whiteboard_layout: store.get('whiteboard_layout'),
    whiteboard_opacity: store.get('whiteboard_opacity'),
    whiteboard_style: store.get('whiteboard_style'),
    whiteboard_spacing: store.get('whiteboard_spacing'),
    show_tool_bar: store.get('show_tool_bar'),
    tool_bar_orientation: store.get('tool_bar_orientation'),
    show_drawing_border: store.get('show_drawing_border'),
    cute_cursor_mode: store.get('cute_cursor_mode'),
    pen_smoothing: store.get('pen_smoothing'),
    tool_bar_x: store.get('tool_bar_x'),
    tool_bar_y: store.get('tool_bar_y'),
    tool_bar_active_tool: store.get('tool_bar_active_tool'),
    tool_bar_active_color_index: store.get('tool_bar_active_color_index'),
    tool_bar_color_palette: store.get('tool_bar_color_palette'),
    tool_bar_active_weight_index: store.get('tool_bar_active_weight_index'),
    tool_bar_default_brush: store.get('tool_bar_default_brush'),
    tool_bar_default_figure: store.get('tool_bar_default_figure'),
    tool_bar_collapsed: store.get('tool_bar_collapsed'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    fade_disappear_after_ms: store.get('fade_disappear_after_ms'),
    fade_out_duration_time_ms: store.get('fade_out_duration_time_ms'),
    laser_time: store.get('laser_time'),
    clear_drawings_on_hide: store.get('clear_drawings_on_hide'),

    key_binding_show_hide_toolbar: normalizeAcceleratorForUI(
      store.get('key_binding_show_hide_toolbar')
    ),
    key_binding_show_hide_whiteboard: normalizeAcceleratorForUI(
      store.get('key_binding_show_hide_whiteboard')
    ),
    key_binding_capture: normalizeAcceleratorForUI(store.get('key_binding_capture')),
    key_binding_clear_desk: normalizeAcceleratorForUI(store.get('key_binding_clear_desk')),
    key_binding_open_settings: normalizeAcceleratorForUI(KEY_SETTINGS),
    key_binding_start_zoom: normalizeAcceleratorForUI(KEY_START_ZOOM)
  }
})

ipcMain.handle('set_settings', (_event, newSettings) => {
  rawLog('Updating settings from Renderer:')

  store.set({ ...store.store, ...newSettings })

  return null
})

ipcMain.handle('commit_toolbar_position', (_event, position) => {
  rawLog('Committing toolbar position from Renderer:')

  store.set({
    tool_bar_x: position.tool_bar_x,
    tool_bar_y: position.tool_bar_y
  })

  return null
})

ipcMain.handle('close_app', () => {
  hideApp()

  return null
})

ipcMain.handle('enable_pointer_mode', (event) => {
  if (event.sender === mainWindow?.webContents && drawingMode) {
    enablePointerMode()
  }
})

ipcMain.handle('toggle_draw_or_pointer_window', () => {
  toggleDrawOrPointerMode()

  return null
})

ipcMain.handle('open_settings', () => {
  showSettingsWindow()

  return null
})

ipcMain.handle('request_zoom_start', () => {
  startZoomMode()

  return null
})

ipcMain.handle('capture_zoom_image', () => {
  captureZoomImage()

  return null
})

ipcMain.handle('reject_zoom_start', () => {
  zoomModeStarting = false
  presentation.setCapturing(false)

  return null
})

ipcMain.handle('exit_zoom', () => {
  exitZoomMode()
  updateContextMenu()

  return null
})

ipcMain.handle('capture', capture)
ipcMain.handle('open_capture_folder', async () => {
  try {
    const folder = store.get('capture_folder')
    await fs.promises.mkdir(folder, { recursive: true })
    if (await shell.openPath(folder)) {
      throw new Error('폴더 열기 실패')
    }
  } catch {
    dialog.showErrorBox('Draw', t('notify.exportFailed'))
  }
})

ipcMain.handle('open_notification', (_event, info) => {
  if (info.action === 'open_security_preferences') {
    enablePointerMode()

    if (isMac) {
      shell.openExternal(
        'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
      )
    }

    return null
  }
})

ipcMain.handle('reset_to_originals', () => {
  resetApp()

  return null
})

ipcMain.handle('get_extended_window_configuration', () => {
  rawLog('Getting extended window configuration...')

  return {
    tool_bar_orientation: store.get('tool_bar_orientation'),
    isReversed: getExtendedToolbarDirection()
  }
})

ipcMain.handle('get_configuration', () => {
  rawLog('Getting configuration...')

  return {
    app_version: app.getVersion(),
    is_mac: isMac,
    open_tab: settingsTab,
    show_tray_icon: store.get('show_tray_icon'),

    show_drawing_border: store.get('show_drawing_border'),
    cute_cursor_mode: store.get('cute_cursor_mode'),
    pen_smoothing: store.get('pen_smoothing'),
    tool_bar_color_palette: store.get('tool_bar_color_palette'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    fade_disappear_after_ms: store.get('fade_disappear_after_ms'),
    fade_out_duration_time_ms: store.get('fade_out_duration_time_ms'),
    laser_time: store.get('laser_time'),

    displays: getAllDisplaysInfo(),
    drawing_monitor: store.get('drawing_monitor'),
    app_icon_color: store.get('app_icon_color'),
    launch_on_login: store.get('launch_on_login'),
    auto_check_updates: store.get('auto_check_updates'),
    clear_drawings_on_hide: store.get('clear_drawings_on_hide'),
    disable_toolbar_in_pointer_mode: store.get('disable_toolbar_in_pointer_mode'),
    tool_bar_orientation: store.get('tool_bar_orientation'),

    key_binding_show_hide_app: normalizeAcceleratorForUI(store.get('key_binding_show_hide_app')),
    key_binding_show_hide_app_default: normalizeAcceleratorForUI(
      schema.key_binding_show_hide_app.default
    ),

    key_binding_show_hide_toolbar: normalizeAcceleratorForUI(
      store.get('key_binding_show_hide_toolbar')
    ),
    key_binding_show_hide_toolbar_default: normalizeAcceleratorForUI(
      schema.key_binding_show_hide_toolbar.default
    ),

    key_binding_show_hide_whiteboard: normalizeAcceleratorForUI(
      store.get('key_binding_show_hide_whiteboard')
    ),
    key_binding_show_hide_whiteboard_default: normalizeAcceleratorForUI(
      schema.key_binding_show_hide_whiteboard.default
    ),

    key_binding_capture: normalizeAcceleratorForUI(store.get('key_binding_capture')),
    key_binding_clear_desk: normalizeAcceleratorForUI(store.get('key_binding_clear_desk')),
    capture_folder: store.get('capture_folder'),
    key_binding_capture_default: normalizeAcceleratorForUI(schema.key_binding_capture.default),
    key_binding_clear_desk_default: normalizeAcceleratorForUI(
      schema.key_binding_clear_desk.default
    ),
    cursor_highlight: store.get('cursor_highlight'),
    key_binding_spotlight: normalizeAcceleratorForUI(store.get('key_binding_spotlight'))
  }
})

ipcMain.handle('set_cursor_highlight', (_event, value: unknown) => {
  if (typeof value === 'boolean') {
    store.set('cursor_highlight', value)
    presentation.setHighlight(value)
  }
})

ipcMain.on('presentation_color', (event, color: unknown) => {
  if (
    event.sender === mainWindow?.webContents &&
    typeof color === 'string' &&
    color.length <= 160
  ) {
    presentation.setColor(color)
  }
})

ipcMain.handle('can_register_shortcut', async (_event, value) => {
  rawLog('Checking shortcut registration:', value)

  const accelerator = deNormalizeAcceleratorFromUI(value)

  const shortcutsInUse = [
    store.get('key_binding_show_hide_app'),
    store.get('key_binding_show_hide_toolbar'),
    store.get('key_binding_show_hide_whiteboard'),
    store.get('key_binding_capture'),
    store.get('key_binding_clear_desk'),
    KEY_START_ZOOM,
    store.get('key_binding_spotlight')
  ].filter((s) => s && s !== KEY_NULL)

  if (shortcutsInUse.includes(accelerator)) {
    return false
  }

  if (globalShortcut.isRegistered(accelerator)) {
    return false
  }

  try {
    const success = globalShortcut.register(accelerator, () => {})
    if (success) {
      globalShortcut.unregister(accelerator)
    }

    return success
  } catch {
    return false
  }
})

ipcMain.handle('set_shortcut', (_event, key, value) => {
  rawLog('Setting shortcut:', key, value)
  const accelerator = deNormalizeAcceleratorFromUI(value)

  unRegisterGlobalShortcuts()

  if (accelerator) {
    store.set(key, accelerator)
  } else {
    store.delete(key)
  }

  registerGlobalShortcuts()
  updateContextMenu()

  if (key !== 'key_binding_spotlight') {
    mainWindow.reload()
  }

  return null
})

ipcMain.handle('set_launch_on_login', (_event, value) => {
  rawLog('Setting launch on login:', value)

  safeSetLoginItemSettings({ openAtLogin: value })

  store.set('launch_on_login', value)

  return null
})

ipcMain.handle('set_clear_drawings_on_hide', (_event, value) => {
  rawLog('Setting clear drawings on hide:', value)

  store.set('clear_drawings_on_hide', value)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_show_drawing_border', (_event, value) => {
  rawLog('Setting drawing border:', value)

  store.set('show_drawing_border', value)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_cute_cursor_mode', (_event, value) => {
  rawLog('Setting cute cursor mode:', value)

  store.set('cute_cursor_mode', value)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_pen_smoothing', (_event, value) => {
  rawLog('Setting pen smoothing:', value)

  store.set('pen_smoothing', value)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_swap_colors', (_event, value) => {
  rawLog('Setting swap colors:', value)

  store.set('swap_colors_indexes', value)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_toolbar_color', (_event, colorId, normalizedColor) => {
  rawLog('Setting toolbar color:', colorId, normalizedColor)

  store.set(`tool_bar_color_palette.${colorId}`, normalizedColor)

  refreshSettingsInRenderer()

  return null
})

ipcMain.handle('set_fade_disappear_after_ms', (_event, value) => {
  rawLog('Setting fade disappear after:', value)

  store.set('fade_disappear_after_ms', value)

  mainWindow.reload()

  return null
})

ipcMain.handle('set_fade_out_duration_time_ms', (_event, value) => {
  rawLog('Setting fade out duration time:', value)

  store.set('fade_out_duration_time_ms', value)

  mainWindow.reload()

  return null
})

ipcMain.handle('set_laser_time', (_event, value) => {
  rawLog('Setting laser time:', value)

  store.set('laser_time', value)

  mainWindow.reload()

  return null
})

ipcMain.handle('set_app_icon_color', (_event, value) => {
  rawLog('Setting app icon color:', value)

  store.set('app_icon_color', value)

  tray?.setImage(getTrayIconPath())
  return null
})

ipcMain.handle('set_drawing_monitor', (_event, value) => {
  rawLog('Setting drawing monitor:', value)

  store.set('drawing_monitor', value)

  return null
})

ipcMain.handle('set_disable_toolbar_in_pointer_mode', (_event, value) => {
  rawLog('Setting disable toolbar in pointer mode:', value)

  store.set('disable_toolbar_in_pointer_mode', value)

  updateExternalToolbarVisibility()

  return null
})

ipcMain.handle('set_toolbar_orientation', (_event, value) => {
  rawLog('Setting toolbar orientation:', value)

  flushExtendedToolbarPosition()
  const currentDisplay =
    getLockedMonitor() || getUnderToolbarMonitor() || getActiveMonitor() || getUnderCursorMonitor()
  store.set('tool_bar_orientation', value)

  const { width, height } = getExtendedToolbarWindowSize()
  extendedToolbarWindow.setSize(width, height)
  updateExtendedToolbarWindowPosition(currentDisplay)

  mainWindow.reload()
  extendedToolbarWindow.reload()

  return null
})

function refreshSettingsInRenderer() {
  mainWindow.webContents.send('refresh_settings', {
    whiteboard_color: store.get('whiteboard_color'),
    whiteboard_layout: store.get('whiteboard_layout'),
    whiteboard_opacity: store.get('whiteboard_opacity'),
    whiteboard_style: store.get('whiteboard_style'),
    whiteboard_spacing: store.get('whiteboard_spacing'),
    show_drawing_border: store.get('show_drawing_border'),
    cute_cursor_mode: store.get('cute_cursor_mode'),
    pen_smoothing: store.get('pen_smoothing'),
    tool_bar_color_palette: store.get('tool_bar_color_palette'),
    swap_colors_indexes: store.get('swap_colors_indexes'),
    clear_drawings_on_hide: store.get('clear_drawings_on_hide')
  })
}

function updateToolbarPositionInRenderer() {
  mainWindow.webContents.send('update_toolbar_position', {
    tool_bar_x: store.get('tool_bar_x'),
    tool_bar_y: store.get('tool_bar_y')
  })
}

function registerGlobalShortcuts() {
  if (testShots) {
    return
  }
  rawLog('REGISTER global shortcuts...')

  const keyApp = store.get('key_binding_show_hide_app')
  safeRegisterGlobalShortcut(keyApp, toggleDrawOrPointerMode)
  safeRegisterGlobalShortcut(store.get('key_binding_spotlight'), presentation.toggleSpotlight)
}

function unRegisterGlobalShortcuts() {
  rawLog('UNREGISTER global shortcuts...')

  globalShortcut.unregisterAll()
}

function withThrottle(callback: (...args: any[]) => any) {
  rawLog('withThrottle called...')

  const now = Date.now()
  if (now < lastShortcutTime + throttleDelay) {
    return
  }
  lastShortcutTime = now

  callback()
}

function toggleDrawOrPointerMode() {
  if (zoomModeStarting) {
    return
  }

  if (zoomMode) {
    exitZoomMode()
    updateContextMenu()
    return
  }

  withThrottle(() => {
    rawLog('Toggling draw mode...')

    if (drawingMode) {
      enablePointerMode()
    } else {
      enableDrawMode()
    }
  })
}

function enableDrawMode() {
  if (zoomModeStarting) {
    return
  }

  rawLog('Enable drawing mode...')

  exitZoomMode()
  flushExtendedToolbarPosition()

  setMainWindowClickThrough(false)
  showMainWindow()
  hideWindow(extendedToolbarWindow)

  drawingMode = true
  presentation.setActive(true)
  updateContextMenu()
}

function enablePointerMode() {
  if (zoomModeStarting) {
    return
  }

  rawLog('Enable pointer mode...')

  exitZoomMode()
  resetScreenOnHide()

  // 그린 그림은 화면에 남기고, 클릭만 아래 앱으로 통과시킨다.
  if (mainWindow.isVisible()) {
    setMainWindowClickThrough(true)
  }
  showExtendedToolbarWindow()

  drawingMode = false
  presentation.setActive(true)
  updateContextMenu()

  releaseFocusBack()
}

function setMainWindowClickThrough(on: boolean) {
  mainWindow.setIgnoreMouseEvents(on)
  mainWindow.setFocusable(!on)
  mainWindow.webContents.send('set_pointer_mode', on)
}

function hideApp() {
  if (zoomModeStarting) {
    return
  }

  rawLog('Hiding app...')

  exitZoomMode()
  resetScreenOnHide()

  hideWindow(mainWindow)
  setMainWindowClickThrough(false)
  hideWindow(extendedToolbarWindow)

  drawingMode = false
  presentation.setActive(false)
  updateContextMenu()

  releaseFocusBack()
}

function resetScreenOnHide() {
  if (store.get('clear_drawings_on_hide')) {
    sendResetScreen()
  }
}

function handleDisplayChange() {
  store.delete('active_monitor_id')
  hideApp()
}

function updateExternalToolbarVisibility() {
  if (drawingMode) {
    return
  }

  if (store.get('disable_toolbar_in_pointer_mode')) {
    hideWindow(extendedToolbarWindow)
    return
  }

  if (store.get('show_tool_bar')) {
    showExtendedToolbarWindow()
  } else {
    hideWindow(extendedToolbarWindow)
  }
}

function toggleToolbar() {
  withThrottle(() => {
    rawLog('Toggling toolbar...')

    store.set('show_tool_bar', !store.get('show_tool_bar'))
    mainWindow.webContents.send('toggle_toolbar') // Roundtrip request ...
  })
}

function resetApp() {
  if (zoomModeStarting) {
    return
  }

  withThrottle(() => {
    rawLog('Resetting app to original settings...')

    unRegisterGlobalShortcuts()

    store.clear()
    presentation.setActive(false)
    presentation.setHighlight(false)
    // 처음 설정으로 돌려도 다음 실행을 맨 처음 실행으로 치지 않는다.
    store.set('first_launch_done', true)

    registerGlobalShortcuts()

    if (safeIsOpenAtLogin()) {
      safeSetLoginItemSettings({ openAtLogin: false })
    }

    // 처음 설정으로 돌리면 아이콘 보이기도 켬으로 돌아온다.
    updateTray()
    tray?.setImage(getTrayIconPath())

    const { width, height } = getExtendedToolbarWindowSize()
    extendedToolbarWindow.setSize(width, height)

    enablePointerMode()

    mainWindow.reload()
    extendedToolbarWindow.reload()

    if (settingsWindow) {
      // 「처음 설정으로」 단추가 있는 일반 탭에 그대로 둔다.
      settingsTab = 'general'
      settingsWindow.reload()
    }
  })
}

// 모두 지우기(막대 휴지통 · 단축키 · 메뉴)는 ⌘Z 로 되살릴 수 있게 그림판이 되돌리기 기록 한 칸으로 남긴다(2026-12-31 사용자 답 1A).
// 숨길 때 저절로 지우기는 sendResetScreen 으로 기록까지 비운다.
function resetScreen() {
  withThrottle(() => mainWindow.webContents.send('clear_desk'))
}

function sendResetScreen() {
  rawLog('Resetting screen...')

  mainWindow.webContents.send('reset_screen')
}

function startZoomMode() {
  if (zoomMode || zoomModeStarting) {
    return
  }

  if (!drawingMode) {
    enableDrawMode()
  }

  zoomModeStarting = true
  presentation.setCapturing(true)
  mainWindow.webContents.send('prepare_zoom_capture')
}

function getInitialZoomPoint() {
  const cursor = screen.getCursorScreenPoint()
  const windowBounds = mainWindow.getBounds()

  return {
    x: Math.max(0, Math.min(windowBounds.width, cursor.x - windowBounds.x)),
    y: Math.max(0, Math.min(windowBounds.height, cursor.y - windowBounds.y))
  }
}

async function captureZoomImage() {
  if (!zoomModeStarting) {
    return
  }

  try {
    const image = await captureMainWindowImage()

    const imageDataUrl = image.toDataURL()
    const initialZoomPoint = getInitialZoomPoint()

    if (!zoomModeStarting) {
      return
    }

    zoomModeStarting = false
    presentation.setCapturing(false)
    zoomMode = true
    updateContextMenu()

    mainWindow.webContents.send('show_zoom', {
      imageDataUrl: imageDataUrl,
      initialZoomPoint: initialZoomPoint
    })
  } catch (error) {
    if (!zoomModeStarting && !zoomMode) {
      return
    }

    zoomModeStarting = false
    presentation.setCapturing(false)
    zoomMode = false
    updateContextMenu()

    mainWindow.webContents.send('stop_zoom')

    sendNotification({
      title: t('notify.zoomFailed'),
      body: (error as Error).message,
      button_label: isMac ? t('notify.settings') : null,
      button_action: isMac ? 'open_security_preferences' : null,
      button_data: null
    })
  }
}

function exitZoomMode() {
  if (!zoomMode) {
    return
  }

  zoomMode = false
  mainWindow.webContents.send('stop_zoom')
}

function quitApp() {
  withThrottle(() => {
    rawLog('Quitting app...')

    app.quit()
  })
}

let capturingDrawing = false
async function capture() {
  if (testShots || capturingDrawing || zoomModeStarting) {
    return
  }
  capturingDrawing = true
  const display = mainWindow.isVisible()
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : getLockedMonitor() || getUnderCursorMonitor()
  const restoreExtended = extendedToolbarWindow.isVisible()
  const hidden = !mainWindow.isVisible()
  try {
    hidePanel()
    if (restoreExtended) {
      extendedToolbarWindow.hide()
    }
    await mainWindow.webContents.executeJavaScript(`new Promise(resolve=>{
    document.documentElement.setAttribute('data-capturing','')
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))
  })`)
    const info = await foregroundWindow()
    const image = await captureDisplayImage(display)
    const target = shareTarget()
    const file = await saveCapture(store.get('capture_folder'), image, info)
    if (target && target === shareTarget()) {
      try {
        target.add(file)
      } catch {
        console.warn('그린 화면 나누기 등록 실패')
      }
    }
    clipboard.writeText(file)
    sendNotification({ title: 'Draw', body: t('notify.captured') })
  } catch {
    const denied = isMac && systemPreferences.getMediaAccessStatus('screen') !== 'granted'
    sendNotification({
      title: 'Draw',
      body: t(denied ? 'notify.capturePermission' : 'notify.exportFailed'),
      button_label: denied ? t('notify.settings') : null,
      button_action: denied ? 'open_security_preferences' : null
    })
  } finally {
    if (hidden && !drawingMode && !mainWindow.isDestroyed()) {
      mainWindow.setBounds(display.workArea)
      setMainWindowClickThrough(true)
      mainWindow.showInactive()
      setTimeout(() => {
        if (!drawingMode && !mainWindow.isDestroyed() && !capturingDrawing) {
          mainWindow.hide()
        }
      }, 5500)
    }
    capturingDrawing = false
    if (!mainWindow.isDestroyed()) {
      await mainWindow.webContents
        .executeJavaScript("document.documentElement.removeAttribute('data-capturing')")
        .catch(() => {})
    }
    if (restoreExtended && !drawingMode && !extendedToolbarWindow.isDestroyed()) {
      extendedToolbarWindow.showInactive()
    }
  }
}

async function captureDisplayImage(display: Electron.Display) {
  if (isMac) {
    const status = systemPreferences.getMediaAccessStatus('screen')

    if (status !== 'granted') {
      // NOTE: Adds an app to Screen & System Audio Recording list
      try {
        await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 1, height: 1 }
        })
      } catch {}

      throw new Error('Screen Recording permission is not granted.')
    }
  }

  const thumbnailSize = {
    width: Math.round(display.size.width * (display.scaleFactor || 1)),
    height: Math.round(display.size.height * (display.scaleFactor || 1))
  }

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize
  })

  if (sources.length === 0) {
    throw new Error('No screen sources available for capture.')
  }

  const source =
    sources.find((item) => String(item.display_id ?? '') === String(display.id)) ||
    sources.find((item) => {
      const { width, height } = item.thumbnail.getSize()
      return width === thumbnailSize.width && height === thumbnailSize.height
    }) ||
    sources[0]

  const image = source.thumbnail

  if (capturingDrawing && sources.length > 1 && String(source.display_id) !== String(display.id)) {
    throw new Error('화면을 구별할 수 없습니다')
  }
  if (!image || image.isEmpty()) {
    throw new Error('Could not capture the screen.')
  }

  return image
}

async function captureMainWindowImage() {
  const currentDisplay = getLockedMonitor() || getActiveMonitor() || getUnderCursorMonitor()
  const image = await captureDisplayImage(currentDisplay)

  const imageSize = image.getSize()
  const windowBounds = mainWindow.getBounds()

  const scale = imageSize.width / currentDisplay.bounds.width

  const cropX = Math.round((windowBounds.x - currentDisplay.bounds.x) * scale)
  const cropY = Math.round((windowBounds.y - currentDisplay.bounds.y) * scale)

  const cropWidth = Math.round(windowBounds.width * scale)
  const cropHeight = Math.round(windowBounds.height * scale)

  return image.crop({
    x: cropX,
    y: cropY,
    width: cropWidth,
    height: cropHeight
  })
}

function sendNotification(data: Record<string, unknown>) {
  mainWindow.webContents.send('show_notification', data)
}

function hideWindow(targetWindow: Electron.BrowserWindow) {
  targetWindow.setOpacity(0)
  try {
    targetWindow.hide()
  } finally {
    targetWindow.setOpacity(1)
  }
}

function showWindow(targetWindow: Electron.BrowserWindow, { inactive = false } = {}) {
  if (videoShots) {
    return
  }
  targetWindow.setOpacity(0)

  try {
    if (inactive) {
      targetWindow.showInactive()
    } else {
      targetWindow.show()
    }
    targetWindow.moveTop()
  } finally {
    targetWindow.setOpacity(1)
  }
}

function releaseFocusBack() {
  if (videoShots || !isMac) {
    return
  }

  if (settingsWindow) {
    settingsWindow.focus()
    return
  }

  app.hide()
}

function storeToolbarPositionFromExtendedWindow() {
  const currentDisplay = getLockedMonitor() || getUnderToolbarMonitor()
  if (!currentDisplay) {
    return
  }

  const { x: displayX, y: displayY } = currentDisplay.workArea
  const { x: extToolBarX, y: extToolBarY } = extendedToolbarWindow.getBounds()

  const offset = getPointerToolbarOffset(
    store.get('tool_bar_orientation'),
    EXTENDED_TOOLBAR_WINDOW_MARGIN
  )
  const toolBarX = extToolBarX - displayX + offset.x
  const toolBarY = extToolBarY - displayY + offset.y

  rawLog(
    `Update Toolbar: display: ${currentDisplay.id}, toolBarX: ${toolBarX}, toolBarY: ${toolBarY}`
  )

  store.set({
    tool_bar_x: toolBarX,
    tool_bar_y: toolBarY
  })

  updateMainWindowPosition(currentDisplay)
}

function flushExtendedToolbarPosition() {
  if (!extendedToolbarPositionStoreTimeout) {
    return
  }

  clearTimeout(extendedToolbarPositionStoreTimeout)
  extendedToolbarPositionStoreTimeout = null

  storeToolbarPositionFromExtendedWindow()
}

function scheduleStoreToolbarPositionFromExtendedWindow() {
  if (extendedToolbarPositionStoreTimeout) {
    clearTimeout(extendedToolbarPositionStoreTimeout)
  }

  extendedToolbarPositionStoreTimeout = setTimeout(() => {
    extendedToolbarPositionStoreTimeout = null
    storeToolbarPositionFromExtendedWindow()
  }, updateStoreDelay)
}

// - Enable Draw Mode (Click by Main Button or from Tray)
function showMainWindow() {
  if (!videoShots && isMac && app.isHidden()) {
    app.show()
  }

  const currentDisplay = startDrawingDisplay(
    store.get('drawing_monitor'),
    screen.getAllDisplays(),
    getUnderCursorMonitor
  )

  updateMainWindowPosition(currentDisplay)

  showWindow(mainWindow)
}

function updateMainWindowPosition(display: Electron.Display) {
  if (store.get('active_monitor_id') === display.id) {
    updateToolbarPositionInRenderer()
    return
  }

  mainWindow.setBounds(display.workArea)

  if (isDevelopment) {
    mainWindow.setBounds({
      width: 500,
      height: 500
    })
  }

  // 창 크기만 바꿔 화면 안의 그림과 실행 취소 기록을 유지한다.
  store.set('active_monitor_id', display.id)
  updateToolbarPositionInRenderer()
}

// - Cold Start
// - Enable Toolbar from Tray
// - Enable Pointer Mode (Click by Main Button or from Tray)
function showExtendedToolbarWindow() {
  if (store.get('disable_toolbar_in_pointer_mode')) {
    return
  }
  if (!store.get('show_tool_bar')) {
    return
  }

  const currentDisplay = getLockedMonitor() || getActiveMonitor() || getUnderCursorMonitor()

  updateExtendedToolbarWindowPosition(currentDisplay)

  showWindow(extendedToolbarWindow, { inactive: true })
}

function getExtendedToolbarWindowSize() {
  if (store.get('tool_bar_orientation') === 'vertical') {
    return EXTENDED_TOOLBAR_VERTICAL_WINDOW_SIZE
  }

  return EXTENDED_TOOLBAR_HORIZONTAL_WINDOW_SIZE
}

function getExtendedToolbarDirection() {
  const display =
    getLockedMonitor() || getUnderToolbarMonitor() || getActiveMonitor() || getUnderCursorMonitor()
  const orientation = store.get('tool_bar_orientation')
  const offset = getPointerToolbarOffset(orientation, EXTENDED_TOOLBAR_WINDOW_MARGIN)
  const bounds = extendedToolbarWindow.getBounds()
  return isToolbarReversed(
    {
      x: bounds.x - display.workArea.x + offset.x,
      y: bounds.y - display.workArea.y + offset.y
    },
    display.workArea,
    orientation
  )
}

function updateExtendedToolbarDirection() {
  extendedToolbarWindow.webContents.send('toolbar_direction', getExtendedToolbarDirection())
}

function updateExtendedToolbarWindowPosition(display: Electron.Display) {
  placedToolbarPosition = getPointerToolbarPosition(
    { x: store.get('tool_bar_x'), y: store.get('tool_bar_y') },
    display.workArea,
    getExtendedToolbarWindowSize(),
    store.get('tool_bar_orientation'),
    EXTENDED_TOOLBAR_WINDOW_MARGIN
  )
  extendedToolbarWindow.setBounds(placedToolbarPosition)
  updateExtendedToolbarDirection()
}

function getLockedMonitor() {
  return fixedDrawingDisplay(store.get('drawing_monitor'), screen.getAllDisplays())
}

function getActiveMonitor() {
  const activeMonitorId = store.get('active_monitor_id')

  return screen.getAllDisplays().find((display) => display.id === activeMonitorId)
}

function getUnderCursorMonitor() {
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
}

function getUnderToolbarMonitor() {
  if (!extendedToolbarWindow.isVisible()) {
    return null
  }

  return screen.getDisplayMatching(extendedToolbarWindow.getBounds())
}

function getAllDisplaysInfo() {
  const allDisplays = screen.getAllDisplays()

  return allDisplays.map((display) => {
    const displayName = display.label || `Display ${display.id}`
    const resolution = `${display.size.width}x${display.size.height}`

    return {
      id: String(display.id),
      label: `${displayName} (${resolution})`
    }
  })
}

function logDisplays() {
  const displays = screen.getAllDisplays()
  const primaryDisplayId = screen.getPrimaryDisplay().id

  rawLog(`Connected displays: ${displays.length}`)

  displays.forEach((display, index) => {
    rawLog(`Display ${index + 1}:`, {
      id: display.id,
      label: display.label,
      primary: display.id === primaryDisplayId,
      internal: display.internal,
      size: display.size,
      bounds: display.bounds,
      workArea: display.workArea,
      scaleFactor: display.scaleFactor,
      rotation: display.rotation,
      displayFrequency: display.displayFrequency
    })
  })
}

function normalizeAcceleratorForUI(value: string) {
  if (!value) {
    return value
  }

  const target = isMac ? 'Meta' : 'Control'
  return value.replace('CmdOrCtrl', target)
}

function deNormalizeAcceleratorFromUI(value: string) {
  if (!value) {
    return value
  }

  const target = isMac ? 'Meta' : 'Control'
  return value.replace(target, 'CmdOrCtrl')
}

function safeRegisterGlobalShortcut(accelerator: string, callback: (...args: any[]) => any) {
  if (!accelerator || accelerator === KEY_NULL) {
    return
  }

  try {
    if (globalShortcut.isRegistered(accelerator)) {
      rawLog('Global shortcut already registered:', accelerator)
      return
    }

    const success = globalShortcut.register(accelerator, callback)
    if (!success) {
      rawLog('Failed to register global shortcut:', accelerator)
    }
  } catch (error) {
    rawLog('Error registering global shortcut:', accelerator, error)
  }
}

// ⌘, 는 어느 Draw 창이 앞이든 설정을 연다. 맥은 앱 메뉴의 단축키로, 윈도우 · 리눅스는 창마다 키를 받아서 한다.
const settingsMenuAccelerator = KEY_SETTINGS

function setApplicationMenu() {
  if (!isMac) {
    app.on('web-contents-created', (_event, contents) => {
      contents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.control && !input.alt && input.key === ',') {
          event.preventDefault()
          showSettingsWindow()
        }
      })
    })
    return
  }

  // Draw 는 메뉴 막대에 자기 메뉴를 보이지 않지만, 앞에 있을 때 앱 메뉴의 단축키(⌘, · 복사 · 붙여넣기)는 쓴다.
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Draw',
        submenu: [
          { label: t('panel.about'), click: () => showSettingsWindow('about') },
          { type: 'separator' },
          {
            label: t('panel.settings'),
            accelerator: settingsMenuAccelerator,
            click: () => showSettingsWindow()
          },
          { type: 'separator' },
          { role: 'hide' },
          { role: 'hideOthers' },
          { role: 'unhide' },
          { type: 'separator' },
          { label: t('panel.quit'), accelerator: KEY_Q, click: quitApp }
        ]
      },
      { role: 'editMenu' },
      { role: 'windowMenu' }
    ])
  )
}

function setApplicationName() {
  if (isWin) {
    app.setAppUserModelId('im.runners.draw')
  }
}

function canUseLoginItems() {
  return loginItemsAllowed({
    isLinux,
    isPackaged: app.isPackaged,
    isTestBuild: DRAW_TEST_BUILD
  })
}

function safeWasOpenedAtLogin() {
  if (!canUseLoginItems()) {
    return false
  }

  try {
    return !!app.getLoginItemSettings().wasOpenedAtLogin
  } catch {
    return false
  }
}

function safeIsOpenAtLogin() {
  if (!canUseLoginItems()) {
    return false
  }

  try {
    return !!app.getLoginItemSettings().openAtLogin
  } catch {
    return false
  }
}

// 직접 받는 판은 맥마다 처음 한 번 「로그인할 때 열기」를 스스로 켠다. 표시 파일을 남겨, 그 뒤에 사람이 끄면 다시 켜지 않는다.
// 시험판은 지운 뒤에도 로그인 항목이 남으면 안 되므로 켜지 않는다.
function applyLaunchOnLoginDefault() {
  if (!canUseLoginItems()) {
    return
  }

  const marker = path.join(app.getPath('userData'), LAUNCH_ON_LOGIN_APPLIED)
  if (fs.existsSync(marker)) {
    return
  }

  safeSetLoginItemSettings({ openAtLogin: true })
  store.set('launch_on_login', true)
  try {
    fs.writeFileSync(marker, '')
  } catch {}
}

function safeSetLoginItemSettings(settings: Electron.Settings) {
  if (!canUseLoginItems()) {
    return
  }

  try {
    app.setLoginItemSettings(settings)
  } catch {}
}

function rawLog(message: string, ...args: unknown[]) {
  if (!isLoggingEnabled) {
    return
  }

  console.log(message, ...args)
}

process.on('uncaughtException', (error) => {
  console.log('[DRAW:FATAL] uncaughtException', error)
  void flushErrorReport().finally(() => app.quit())
})

process.on('unhandledRejection', (reason) => {
  console.log('[DRAW:FATAL] unhandledRejection', reason)
  void flushErrorReport().finally(() => app.quit())
})
