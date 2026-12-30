import { app, shell } from 'electron'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { accountForTest } from './account'
import { CaptureLibrary } from './capture-library'
import { captureLink } from './capture-link'
import { share } from './capture-share'

let current: ReturnType<typeof share> | undefined
export function beginSharing(folder: () => string) {
  const account = accountForTest()
  const root = app.getPath('userData')
  const device = join(root, 'draw-device-id')
  if (!existsSync(device)) {
    writeFileSync(device, randomUUID(), { flag: 'wx' })
  }
  const id = readFileSync(device, 'utf8')
  let previous = ''
  function update() {
    const owner = account.current()
    const key = JSON.stringify([owner, folder()])
    if (previous === key) {
      return
    }
    previous = key
    current?.stop()
    current = undefined
    if (!owner) {
      return
    }
    try {
      const lib = new CaptureLibrary(
        folder(),
        join(root, 'captures'),
        owner,
        (file) => shell.trashItem(file),
        () => previous === key && owner === account.current()
      )
      current = share(
        lib,
        {
          accessToken: account.accessToken,
          refresh: account.refresh,
          owner: account.current,
          onChange: account.onChange
        },
        'wss://server.system.runners.im/api/relay',
        id,
        captureLink
      )
    } catch {
      previous = ''
    }
  }
  account.onChange(update)
  app.on('before-quit', () => {
    previous = ''
    current?.stop()
  })
  update()
  return update
}
export function shareTarget() {
  return current
}
