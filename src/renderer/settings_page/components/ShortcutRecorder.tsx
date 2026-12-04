import { useState, useEffect, useRef } from 'react'
import { debounce } from 'lodash'
import { ArrowBigUp, ChevronUp, Command, Option } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { shortcutKeyLabel } from '../../../shared/shortcutLabel'

const HotkeyPill = ({ accelerator }: { accelerator: any }) => {
  const humanizedKey = (key: string) => {
    const keyMap: Record<string, any> = {
      Meta: <Command size={12} strokeWidth={1.5} />,
      Control: <ChevronUp size={12} strokeWidth={1.5} />,
      Alt: <Option size={12} strokeWidth={1.5} />,
      Shift: <ArrowBigUp size={12} strokeWidth={1.5} />
    }

    return window.electronAPI.isMac ? keyMap[key] || key : shortcutKeyLabel(key, false)
  }

  return (
    <span className="hotkey-pill">
      {accelerator.map((key: string) => (
        <span key={key} className="key">
          {humanizedKey(key)}
        </span>
      ))}
    </span>
  )
}

const ShortcutRecorder = ({
  accelerator,
  onCheck,
  onChange
}: {
  accelerator: any
  onCheck: (...args: any[]) => any
  onChange: (...args: any[]) => any
}) => {
  const { t } = useTranslation()
  const isMac = window.electronAPI.isMac

  const [isRecording, setIsRecording] = useState(false)
  const [currentKeys, setCurrentKeys] = useState<any>([])
  const inputRef = useRef<any>(null)

  const codeToKey = (code: string) => {
    if (code.startsWith('Key') && code.length === 4) {
      return code.slice(3).toUpperCase() // 'KeyA' -> 'A'
    }

    if (code.startsWith('Digit') && code.length === 6) {
      return code.slice(5) // 'Digit1' -> '1'
    }

    const punctuation: Record<string, string> = {
      Minus: '-',
      Equal: '=',
      BracketLeft: '[',
      BracketRight: ']',
      Semicolon: ';',
      Quote: "'",
      Backquote: '`',
      Period: '.',
      Slash: '/'
    }
    if (punctuation[code]) {
      return punctuation[code]
    }

    return null
  }

  const validateShortcut = (keys: any) => {
    if (!keys) {
      return true
    }

    const modifiers = ['Meta', 'Control', 'Alt', 'Shift']
    const hasModifier = keys.some((part: string) => modifiers.includes(part))
    const hasNonModifier = keys.some((part: string) => !modifiers.includes(part))

    if (!hasModifier) {
      return false
    }

    if (!hasNonModifier) {
      return false
    }

    const systemShortcuts = [
      // Render Window
      'Meta+C',
      'Control+C',
      'Meta+V',
      'Control+V',
      'Meta+Z',
      'Meta+Shift+Z',
      'Control+Z',
      'Control+Shift+Z',
      // Settings
      'Meta+,',
      'Control+,',
      // App Quit
      'Meta+Q',
      'Control+Q',
      // Main Window
      'Meta+W', // Close window
      'Control+W'
    ]

    if (systemShortcuts.includes(keys.join('+'))) {
      return false
    }

    return true
  }

  const startRecording = () => {
    if (isRecording) {
      return
    }

    setIsRecording(true)
    setCurrentKeys([])

    if (inputRef.current) {
      inputRef.current.focus()
    }
  }

  const stopRecording = async (keys: any) => {
    if (validateShortcut(keys)) {
      const electronKey = keys.join('+')

      if (await onCheck(electronKey)) {
        onChange(electronKey)
      }
    }

    setIsRecording(false)
    setCurrentKeys([])
  }
  const debouncedStopRecording = useRef(debounce((keys) => stopRecording(keys), 200)).current

  const handleKeyDown = (event: any) => {
    event.preventDefault()
    event.stopPropagation()

    if (event.repeat) {
      return
    }
    if (event.key === 'Dead') {
      return
    }

    const modifiers = []

    if (isMac) {
      if (event.metaKey) {
        modifiers.push('Meta')
      }
      if (event.ctrlKey && !event.metaKey) {
        modifiers.push('Control')
      }
    } else {
      if (event.ctrlKey) {
        modifiers.push('Control')
      }
    }

    if (event.altKey) {
      modifiers.push('Alt')
    }
    if (event.shiftKey) {
      modifiers.push('Shift')
    }

    const mainKey = codeToKey(event.code)
    if (mainKey) {
      modifiers.push(mainKey)
    }

    setCurrentKeys(modifiers)
  }

  const handleKeyUp = (event: any) => {
    event.preventDefault()
    event.stopPropagation()

    debouncedStopRecording(currentKeys)
  }

  const handleBlur = () => {
    debouncedStopRecording(currentKeys)
  }

  useEffect(() => {
    if (!isRecording) {
      return
    }

    document.addEventListener('keydown', handleKeyDown, { capture: true })
    document.addEventListener('keyup', handleKeyUp, { capture: true })
    document.addEventListener('blur', handleBlur, { capture: true })

    return () => {
      document.removeEventListener('keydown', handleKeyDown, { capture: true })
      document.removeEventListener('keyup', handleKeyUp, { capture: true })
      document.removeEventListener('blur', handleBlur, { capture: true })

      debouncedStopRecording.cancel()
    }
  }, [isRecording, currentKeys])

  const recordingContent =
    currentKeys.length > 0 ? (
      <HotkeyPill accelerator={currentKeys} />
    ) : (
      <div className="placeholder">{t('settings.recordingShortcut')}</div>
    )

  const idleContent =
    !accelerator || accelerator === '[NULL]' ? (
      <div className="placeholder">{t('settings.recordShortcut')}</div>
    ) : (
      <HotkeyPill accelerator={accelerator.split('+')} />
    )

  return (
    <div className="shortcut-recorder">
      {isRecording && (
        <input
          ref={inputRef}
          type="text"
          onChange={() => {}}
          onBlur={handleBlur}
          className="shortcut-input"
          readOnly
          autoFocus
        />
      )}

      <div onClick={startRecording} className={`record-block${isRecording ? ' recording' : ''}`}>
        {isRecording ? recordingContent : idleContent}
      </div>
    </div>
  )
}

export default ShortcutRecorder
