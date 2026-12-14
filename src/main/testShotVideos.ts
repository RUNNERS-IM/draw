import type { BrowserWindow } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { TestShotPass } from './runners/test-shots'

type Windows = { mainWindow: BrowserWindow; extendedToolbarWindow: BrowserWindow }

export async function drawTestVideos(pass: TestShotPass, windows: Windows) {
  const { mainWindow, extendedToolbarWindow } = windows
  const background = process.env.RUNNERS_TEST_WALLPAPERS
  if (!background) {
    for (const name of ['tools', 'click']) {
      pass.fail('video', name, 'RUNNERS_TEST_WALLPAPERS의 밝은·어두운 배경이 필요합니다')
    }
    return
  }

  try {
    const data = await readFile(join(background, `${pass.theme}.jpg`), 'base64')
    const backgroundCss = await mainWindow.webContents.insertCSS(
      `html { background: center / cover no-repeat url("data:image/jpeg;base64,${data}") !important }`
    )
    try {
      await recordScenes(pass, mainWindow, extendedToolbarWindow)
    } finally {
      await mainWindow.webContents.removeInsertedCSS(backgroundCss)
    }
  } catch (error) {
    pass.fail('video', '그림판', error instanceof Error ? error.message : String(error))
  }
}

async function recordScenes(pass: TestShotPass, window: BrowserWindow, toolbar: BrowserWindow) {
  const contents = window.webContents
  const send = (action: unknown) => contents.send('test_action', action)
  const setPointer = (on: boolean) => contents.send('set_pointer_mode', on)
  const figures = [
    {
      type: 'pen',
      widthIndex: 2,
      colorIndex: 2,
      rainbowColorDeg: 120,
      id: 1,
      points: Array.from({ length: 42 }, (_, i) => [225 + 7 * i, 115 + 30 * Math.sin(i / 5), 0.5])
    },
    {
      type: 'highlighter',
      widthIndex: 2,
      colorIndex: 4,
      rainbowColorDeg: 120,
      id: 2,
      points: [
        [225, 215],
        [520, 215]
      ]
    },
    {
      type: 'arrow',
      widthIndex: 2,
      colorIndex: 2,
      rainbowColorDeg: 120,
      id: 3,
      points: [
        [225, 295],
        [490, 370]
      ]
    }
  ]
  const phase = (count: number, progress = 1) => {
    const visible = figures.slice(0, count)
    const last = visible.at(-1)
    if (last && progress < 1) {
      const points = last.points
      const end = Math.max(1, Math.floor((points.length - 1) * progress))
      const partial =
        points.length > 2
          ? points.slice(0, end + 1)
          : [
              points[0],
              [
                points[0][0] + (points[1][0] - points[0][0]) * progress,
                points[0][1] + (points[1][1] - points[0][1]) * progress
              ]
            ]
      visible[count - 1] = { ...last, points: partial }
    }
    send({ type: 'figures', figures: visible })
  }

  const text = {
    type: 'text',
    widthIndex: 2,
    colorIndex: 2,
    rainbowColorDeg: 120,
    id: 4,
    points: [[225, 380]],
    text: pass.lang === 'ko' ? '여기를 보세요' : 'Look Here',
    width: 260,
    height: 60,
    scale: 1
  }
  const full = () => send({ type: 'figures', figures: [...figures, text] })

  setPointer(false)
  phase(0)
  await pause(250)
  await pass.video(window, 'tools', {
    durationMs: 4000,
    posterMs: 2900,
    async play(signal) {
      const tick = (ms: number) => pause(ms, undefined, { signal })
      try {
        await tick(200)
        for (let count = 1; count <= figures.length; count++) {
          send({ type: 'tool', tool: figures[count - 1].type })
          for (let part = 1; part <= 12; part++) {
            phase(count, part / 12)
            await tick(65)
          }
        }
        full()
        await tick(700)
        for (let count = figures.length - 1; count >= 0; count--) {
          phase(count)
          await tick(180)
        }
      } catch (error) {
        if (!signal.aborted) {
          throw error
        }
      }
    }
  })

  full()
  setPointer(false)
  const smallBar = (
    await toolbar.webContents.capturePage(undefined, { stayHidden: true })
  ).toDataURL()
  await contents.executeJavaScript(`(() => {
    const image = document.createElement('img')
    image.id = 'test-shot-pointer-bar'
    image.src = ${JSON.stringify(smallBar)}
    image.style.cssText = 'position:fixed;left:10px;top:40px;width:56px;display:none;z-index:99999;pointer-events:none'
    document.body.append(image)
  })()`)
  const pointer = async (on: boolean) => {
    setPointer(on)
    await contents.executeJavaScript(
      `document.getElementById('test-shot-pointer-bar').style.display = ${JSON.stringify(on ? 'block' : 'none')}`
    )
  }
  await pause(250)
  await pass.video(window, 'click', {
    durationMs: 3500,
    posterMs: 2000,
    async play(signal) {
      try {
        await pause(700, undefined, { signal })
        await pointer(true)
        await pause(2000, undefined, { signal })
        await pointer(false)
      } catch (error) {
        if (!signal.aborted) {
          throw error
        }
      }
    }
  })
  await pointer(false)
  await contents.executeJavaScript("document.getElementById('test-shot-pointer-bar')?.remove()")
}
