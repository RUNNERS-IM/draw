import { hostname } from 'node:os'
import WebSocket from 'ws'
import { createRelay, type RelayAccount, type RelaySocket, type Relay } from './runners/relay-core'
import type { CaptureLibrary } from './capture-library'
import { digest, validId, safeName, type Item, type Deleted } from './capture-library'

export type Link = {
  connect: (peer: string) => Promise<boolean>
  ask: (peer: string, args: Record<string, unknown>) => Promise<unknown>
  signal: (peer: string, args: Record<string, unknown>) => void
  close: () => void
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const size = 120 * 1024
export function chunk(data: Buffer, seq: number, sha256 = digest(data)) {
  const total = Math.max(1, Math.ceil(data.length / size))
  if (!Number.isSafeInteger(seq) || seq < 0 || seq >= total) {
    throw new Error('seq')
  }
  return {
    seq,
    total,
    data: data.subarray(seq * size, (seq + 1) * size).toString('base64'),
    sha256
  }
}
export function share(
  lib: CaptureLibrary,
  account: RelayAccount,
  url: string,
  deviceId: string,
  makeLink: (relay: Relay, get: (args: Record<string, unknown>) => unknown) => Link
) {
  let active = true
  let busy = false
  let nextSend = 0
  let cache: { id: string; part: string; data: Buffer; hash: string } | undefined
  function get({ id, part, seq = 0 }: Record<string, unknown>) {
    if (
      !active ||
      typeof id !== 'string' ||
      (part !== 'png' && part !== 'md') ||
      lib.state.deleted[id]
    ) {
      throw new Error('invalid')
    }
    if (!cache || cache.id !== id || cache.part !== part) {
      const data = lib.read(id, part)
      cache = { id, part, data, hash: digest(data) }
    }
    return chunk(cache.data, Number(seq), cache.hash)
  }
  const relay = createRelay({
    url,
    projectName: 'DRAW',
    role: 'host',
    account,
    deviceId: () => deviceId,
    name: hostname,
    createSocket: (endpoint, token) =>
      new WebSocket(endpoint, {
        headers: { Authorization: `Bearer ${token}` }
      }) as unknown as RelaySocket,
    allow: (m) =>
      active &&
      !!m.from &&
      (m.fromRole === 'host' || m.fromRole === 'viewer') &&
      !!m.name?.startsWith('capture.'),
    commands: {
      'capture.list': async (a) => lib.list(String(a.after ?? '')),
      'capture.get': async (a) => {
        const now = Date.now()
        const at = Math.max(now, nextSend)
        nextSend = at + 200
        await pause(at - now)
        return get(a)
      },
      'capture.deleted': async (a) => {
        await lib.remove(a as Deleted)
        return {}
      },
      'capture.added': async () => {
        void sync()
        return {}
      },
      'capture.rtc': async (a, m) => {
        link.signal(m.from!, a)
        return {}
      }
    }
  })
  const link = makeLink(relay, get)
  const partial = new Map<string, Buffer[]>()
  async function receive(peer: string, item: Item, part: string, direct: boolean) {
    const key = item.id + part
    const parts = partial.get(key) ?? []
    if (partial.size >= 8 && !partial.has(key)) {
      partial.delete(partial.keys().next().value!)
    }
    partial.set(key, parts)
    for (;;) {
      if (!active || lib.state.deleted[item.id]) {
        throw new Error('stopped')
      }
      const args = { id: item.id, part, seq: parts.length }
      const reply = (await (direct
        ? link.ask(peer, args)
        : relay.ask(peer, 'capture.get', args))) as ReturnType<typeof chunk>
      if (
        !active ||
        reply.seq !== parts.length ||
        !Number.isSafeInteger(reply.total) ||
        reply.total <= reply.seq ||
        reply.total > (part === 'md' ? 4 : Math.max(1, Math.ceil(item.bytes / size))) ||
        (part === 'png' && reply.total !== Math.max(1, Math.ceil(item.bytes / size))) ||
        reply.data.length > 160 * 1024
      ) {
        throw new Error('invalid')
      }
      parts.push(Buffer.from(reply.data, 'base64'))
      if (parts.length === reply.total) {
        const data = Buffer.concat(parts)
        partial.delete(key)
        if (digest(data) !== reply.sha256 || (part === 'png' && item.sha256 !== reply.sha256)) {
          throw new Error('checksum')
        }
        return data
      }
      if (!direct) {
        await pause(200)
      }
    }
  }
  function notify(name: string, args: Record<string, unknown>) {
    for (const peer of relay.peers()) {
      void relay.ask(peer.deviceId, name, args).catch(() => {})
    }
  }
  async function sync() {
    if (!active || busy) {
      return
    }
    busy = true
    try {
      for (const deletion of await lib.scan()) {
        notify('capture.deleted', deletion)
      }
      if (!active || relay.status() !== 'connected') {
        return
      }
      const sources = new Map<string, { peer: string; item: Item }>()
      for (const { deviceId: peer } of relay.peers()) {
        let after = ''
        for (;;) {
          const page = (await relay.ask(peer, 'capture.list', { after })) as ReturnType<
            CaptureLibrary['list']
          >
          if (!active) {
            return
          }
          for (const record of page.deleted) {
            if (!lib.state.deleted[record.id]) {
              await lib.remove(record)
            }
          }
          for (const item of page.items) {
            if (
              validId(item.id) &&
              safeName(item.name) &&
              Number.isSafeInteger(item.bytes) &&
              item.bytes > 0 &&
              item.bytes <= 256 * 1024 * 1024 &&
              Number.isSafeInteger(item.takenAt) &&
              /^[0-9a-f]{64}$/.test(item.sha256) &&
              typeof item.takenBy === 'string' &&
              item.takenBy.length <= 255
            ) {
              sources.set(item.id, { peer, item })
            }
          }
          if (!page.more) {
            break
          }
          const next = [...page.items, ...page.deleted]
            .map((r) => r.id)
            .sort()
            .at(-1)
          if (!next || next <= after) {
            throw new Error('cursor')
          }
          after = next
        }
      }
      for (const { item, peer } of sources.values()) {
        if (!active || lib.state.deleted[item.id] || lib.state.files[item.id]) {
          continue
        }
        const direct = await link.connect(peer)
        const png = await receive(peer, item, 'png', direct)
        const md = item.hasNote ? await receive(peer, item, 'md', direct) : undefined
        lib.receive(item, png, md)
      }
      lib.state.lastSeen = Date.now()
      lib.save()
    } catch {
      /* 다음 점검 때 끊긴 조각부터 다시 받는다. */
    } finally {
      busy = false
    }
  }
  relay.onPeers(() => void sync())
  relay.start()
  const timer = setInterval(() => void sync(), 5000)
  return {
    sync,
    relay,
    add(file: string) {
      if (!active) {
        return
      }
      const item = lib.register(file)
      if (item) {
        notify('capture.added', { item })
      }
    },
    stop() {
      active = false
      clearInterval(timer)
      link.close()
      relay.stop()
      partial.clear()
      cache = undefined
    }
  }
}
