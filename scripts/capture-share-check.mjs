import electron from 'electron'
const { app, shell } = electron
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { symlinkSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { stripTypeScriptTypes } from 'node:module'

const root = mkdtempSync(join(tmpdir(), 'draw-relay-'))
app.setPath('userData', root)
app.dock?.hide()
app.on('window-all-closed', () => {})
app
  .whenReady()
  .then(run)
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })
async function run() {
  const server = spawn(process.execPath, ['scripts/relay-dev.mjs', '18786'], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  })
  const sessions = []
  async function waitFor(test) {
    for (let i = 0; i < 150; i++) {
      if (await test()) {
        return
      }
      await delay(250)
    }
    throw new Error('시간 초과')
  }
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve)
      server.once('exit', reject)
    })
    mkdirSync(join(root, 'runners'))
    mkdirSync(join(root, 'preload'))
    writeFileSync(
      join(root, 'preload/capture-peer.js'),
      readFileSync('out/preload/capture-peer.js')
    )
    mkdirSync(join(root, 'main'))
    mkdirSync(join(root, 'main/runners'))
    writeFileSync(join(root, 'package.json'), JSON.stringify({ type: 'module' }))
    symlinkSync(resolve('node_modules'), join(root, 'node_modules'))

    for (const name of ['capture-share', 'capture-library', 'capture-link', 'runners/relay-core']) {
      const js = stripTypeScriptTypes(readFileSync(`src/main/${name}.ts`, 'utf8'), {
        mode: 'transform'
      }).replaceAll(/from '([.][^']+)'/g, "from '$1.js'")
      writeFileSync(
        join(root, 'main', `${name}.js`),
        `const __dirname = import.meta.dirname;\n${js}`
      )
    }
    const { share } = await import(join(root, 'main', 'capture-share.js'))
    const { CaptureLibrary } = await import(join(root, 'main', 'capture-library.js'))
    const { captureLink } = await import(join(root, 'main', 'capture-link.js'))
    const email = `${randomUUID()}@example.invalid`
    const url = 'http://127.0.0.1:18786'
    for (const mode of ['rtc', 'relay']) {
      let opened = false
      const folders = []
      for (let i = 0; i < 2; i++) {
        const folder = join(root, mode + i)
        folders.push(folder)
        mkdirSync(folder)
        const response = await fetch(`${url}/api/mobile/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password: `${randomUUID().replaceAll('-', '').slice(0, 16)}b1`,
            projectName: 'DRAW'
          })
        })
        const { data } = await response.json()
        const lib = new CaptureLibrary(folder, root, email, (f) => shell.trashItem(f))
        const session = share(
          lib,
          {
            accessToken: () => data.tokens.accessToken,
            refresh: async () => ({ ok: false, reason: 'network' })
          },
          'ws://127.0.0.1:18786/api/relay',
          randomUUID(),
          (relay, get) => {
            if (mode === 'rtc') {
              const link = captureLink(relay, get)
              return {
                ...link,
                ask: (peer, args) => {
                  opened = true
                  return link.ask(peer, args)
                }
              }
            }
            return {
              connect: async () => false,
              ask: async () => {
                throw new Error('중계 우회')
              },
              signal: () => {},
              close: () => {}
            }
          }
        )
        sessions.push(session)
      }
      await waitFor(() => sessions.every((s) => s.relay.peers().length))
      const a = join(folders[0], 'sample.png')
      const b = join(folders[1], 'sample.png')
      const bytes = Buffer.alloc(301000, 5)
      writeFileSync(a, bytes)
      writeFileSync(`${folders[0]}/sample.md`, '그림')
      sessions[0].add(a)
      await waitFor(() => existsSync(b))
      assert.deepEqual(readFileSync(b), bytes)
      assert.equal(readFileSync(`${folders[1]}/sample.md`, 'utf8'), '그림')
      assert.equal(opened, mode === 'rtc')
      await shell.trashItem(b)
      await waitFor(
        () =>
          !existsSync(a) &&
          !existsSync(`${folders[0]}/sample.md`) &&
          !existsSync(`${folders[1]}/sample.md`)
      )
      for (const s of sessions.splice(0)) {
        s.stop()
      }
      console.log(mode, '그림과 메모 수신 및 휴지통 확인')
    }
  } finally {
    for (const s of sessions) {
      s.stop()
    }
    server.kill()
    rmSync(root, { recursive: true, force: true })
    app.quit()
  }
}
