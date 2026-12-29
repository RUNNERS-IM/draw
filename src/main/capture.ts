import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

export async function foregroundWindow(): Promise<[string, string]> {
  if (process.platform === 'darwin') {
    const script = `ObjC.import('AppKit')
    ObjC.import('CoreGraphics')

    const windows = ObjC.deepUnwrap($.CGWindowListCopyWindowInfo(17, 0))
    const row = windows.find(w => w.kCGWindowLayer === 0 && w.kCGWindowOwnerPID !== ${process.pid})
    JSON.stringify([row && row.kCGWindowOwnerName || ObjC.unwrap($.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName), row && row.kCGWindowName || ''])`
    try {
      const { stdout } = await promisify(execFile)(
        '/usr/bin/osascript',
        ['-l', 'JavaScript', '-e', script],
        { timeout: 1500 }
      )
      return JSON.parse(stdout) as [string, string]
    } catch {
      return ['', '']
    }
  }
  return ['', '']
}

export async function saveCapture(
  folder: string,
  image: Electron.NativeImage,
  [appName, title]: [string, string],
  now = new Date()
) {
  const stamp = [
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate(),
    '-',
    now.getHours(),
    now.getMinutes(),
    now.getSeconds()
  ]
    .map((v) => (v === '-' ? v : String(v).padStart(2, '0')))
    .join('')
  const base = `${stamp}-${appName.replace(/[\\/:*?"<>|\p{Cc}]/gu, '_').trim() || 'Draw'}`
  const { width, height } = image.getSize()
  const data = image.toPNG()
  await fs.mkdir(folder, { recursive: true })
  for (let n = 0; ; n++) {
    const name = `${base}${n ? `-${n}` : ''}.png`
    const file = path.resolve(folder, name)
    try {
      await fs.writeFile(file, data, { flag: 'wx', mode: 0o600 })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        continue
      }
      throw error
    }
    try {
      await fs.writeFile(
        `${file.slice(0, -4)}.md`,
        `시각 ${now.toISOString()}\n앱 ${appName}\n창 제목 ${title.replace(/[\r\n]/g, ' ')}\n화면 크기 ${width} × ${height}\n그림 ${name}\n`,
        { flag: 'wx', mode: 0o600 }
      )
      return file
    } catch (error) {
      await fs.unlink(file)
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error
      }
    }
  }
}
