import { createHash, randomUUID } from 'node:crypto'
import {
  readFileSync,
  writeFileSync,
  renameSync,
  lstatSync,
  readdirSync,
  existsSync,
  unlinkSync,
  mkdirSync
} from 'node:fs'
import { join, basename } from 'node:path'
import { hostname } from 'node:os'

export type Item = {
  id: string
  name: string
  bytes: number
  sha256: string
  takenAt: number
  takenBy: string
  hasNote: boolean
}
export type Deleted = { id: string; deletedAt: number }
type Entry = { item: Item; inode: number; noteInode?: number; missing?: number }
type State = {
  files: Record<string, Entry>
  deleted: Record<string, number>
  lastSeen: number
  directory?: number
  cutoff?: number
}
export const retention = 90 * 86400000
export const digest = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
export const validId = (id: string) =>
  typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
export const safeName = (n: string) =>
  typeof n === 'string' &&
  /^[^./\\][^/\\]*\.png$/u.test(n) &&
  !n.includes('..') &&
  !n.includes(':') &&
  Array.from(n).every((c) => c.charCodeAt(0) >= 32) &&
  Buffer.byteLength(n) < 245
const note = (name: string) => `${name.slice(0, -4)}.md`
function inode(file: string) {
  try {
    const st = lstatSync(file)
    return st.isFile() ? st.ino : 0
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      return 0
    }
    throw e
  }
}
export class CaptureLibrary {
  state: State
  private index: string
  constructor(
    readonly folder: string,
    root: string,
    owner: string,
    private trash: (file: string) => Promise<void>,
    private alive: () => boolean = () => true
  ) {
    mkdirSync(root, { recursive: true })
    this.index = join(root, `${digest(owner)}-${digest(folder)}.json`)
    this.state = existsSync(this.index)
      ? JSON.parse(readFileSync(this.index, 'utf8'))
      : { files: {}, deleted: {}, lastSeen: Date.now() }
    if (Date.now() - this.state.lastSeen > retention) {
      this.state.cutoff = this.state.lastSeen
    }
  }
  save() {
    if (!this.alive()) {
      throw new Error('stopped')
    }
    writeFileSync(`${this.index}.tmp`, JSON.stringify(this.state), { mode: 0o600 })
    renameSync(`${this.index}.tmp`, this.index)
  }
  register(file: string) {
    const name = basename(file)
    if (!safeName(name) || join(this.folder, name) !== file || !inode(file)) {
      return
    }
    const data = readFileSync(file)
    const item = {
      id: randomUUID(),
      name,
      bytes: data.length,
      sha256: digest(data),
      takenBy: hostname(),
      takenAt: Date.now(),
      hasNote: !!inode(note(file))
    }
    this.track(item)
    return item
  }
  private track(item: Item) {
    const file = join(this.folder, item.name)
    this.state.files[item.id] = { item, inode: inode(file), noteInode: inode(note(file)) }
    this.state.directory = lstatSync(this.folder).ino
    this.save()
  }
  list(after = '') {
    const items: Item[] = [],
      deleted: Deleted[] = []
    const ids = [
      ...new Set([...Object.keys(this.state.deleted), ...Object.keys(this.state.files)])
    ].sort()
    let more = false
    for (const id of ids) {
      if (id <= after) {
        continue
      }
      if (items.length + deleted.length >= 100) {
        more = true
        break
      }
      const entry = this.state.files[id]
      if (this.state.deleted[id]) {
        deleted.push({ id, deletedAt: this.state.deleted[id] })
      } else if (entry && !entry.missing && entry.item.takenAt > (this.state.cutoff ?? 0)) {
        items.push(entry.item)
      }
    }
    return { items, deleted, more }
  }
  read(id: string, part: string) {
    const e = this.state.files[id]
    if (
      !validId(id) ||
      !e ||
      this.state.deleted[id] ||
      e.item.takenAt <= (this.state.cutoff ?? 0)
    ) {
      throw new Error('missing')
    }
    const file = join(this.folder, e.item.name)
    const target = part === 'png' ? file : note(file)
    if (!inode(target) || inode(target) !== (part === 'png' ? e.inode : e.noteInode)) {
      throw new Error('missing')
    }
    const bytes = readFileSync(target)
    if (part === 'png' && digest(bytes) !== e.item.sha256) {
      throw new Error('changed')
    }
    return bytes
  }
  receive(item: Item, png: Buffer, md?: Buffer) {
    if (
      !validId(item.id) ||
      !safeName(item.name) ||
      this.state.deleted[item.id] ||
      this.state.files[item.id] ||
      digest(png) !== item.sha256 ||
      png.length !== item.bytes ||
      !this.alive()
    ) {
      return
    }
    mkdirSync(this.folder, { recursive: true })
    for (let i = 1; ; i++) {
      const name = i === 1 ? item.name : `${item.name.slice(0, -4)} (${i}).png`
      const file = join(this.folder, name)
      if (existsSync(note(file))) {
        continue
      }
      try {
        writeFileSync(file, png, { flag: 'wx', mode: 0o600 })
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
          continue
        }
        throw e
      }
      try {
        if (md) {
          writeFileSync(note(file), md, { flag: 'wx', mode: 0o600 })
        }
      } catch (e) {
        unlinkSync(file)
        throw e
      }
      this.track({ ...item, name, hasNote: !!md })
      return
    }
  }
  async remove(record: Deleted) {
    const { id, deletedAt } = record
    if (!validId(id) || !Number.isFinite(deletedAt) || !this.alive()) {
      return
    }
    if (Object.hasOwn(this.state.deleted, id)) {
      return
    }
    this.state.deleted[id] = deletedAt
    this.save()
    const e = this.state.files[id]
    if (!e) {
      return
    }
    const file = join(this.folder, e.item.name)
    if (!existsSync(this.folder) || lstatSync(this.folder).ino !== this.state.directory) {
      return
    }
    if (inode(file) === e.inode && digest(readFileSync(file)) === e.item.sha256) {
      await this.trash(file)
    }
    if (this.alive() && e.noteInode && inode(note(file)) === e.noteInode) {
      await this.trash(note(file))
    }
  }
  async scan() {
    if (!existsSync(this.folder)) {
      return []
    }
    const names = readdirSync(this.folder)
    const dir = lstatSync(this.folder)
    if (!dir.isDirectory() || !this.alive() || this.state.directory !== dir.ino) {
      return []
    }
    const changes: Deleted[] = []
    const now = Date.now()
    for (const [id, at] of Object.entries(this.state.deleted)) {
      if (!this.state.files[id] && now - at > retention) {
        delete this.state.deleted[id]
      }
    }
    for (const [id, e] of Object.entries(this.state.files)) {
      const file = join(this.folder, e.item.name)
      if (this.state.deleted[id]) {
        if (now - this.state.deleted[id] > retention) {
          delete this.state.files[id]
          delete this.state.deleted[id]
        } else if (
          inode(file) &&
          digest(readFileSync(file)) === e.item.sha256 &&
          !Object.values(this.state.files).some(
            (other) =>
              other !== e && other.item.name === e.item.name && !this.state.deleted[other.item.id]
          )
        ) {
          this.register(file)
        }
        continue
      }
      if (inode(file) === e.inode) {
        delete e.missing
        e.item.hasNote = !!e.noteInode && inode(note(file)) === e.noteInode
        continue
      }
      const renamed = names.find((n) => safeName(n) && inode(join(this.folder, n)) === e.inode)
      if (renamed) {
        e.item.name = renamed
        delete e.missing
        continue
      }
      if (
        names.some(
          (n) =>
            safeName(n) &&
            inode(join(this.folder, n)) &&
            digest(readFileSync(join(this.folder, n))) === e.item.sha256 &&
            !Object.values(this.state.files).some((f) => f.inode === inode(join(this.folder, n)))
        )
      ) {
        continue
      }
      if (!e.missing) {
        e.missing = now
        continue
      }
      const record = { id, deletedAt: now }
      await this.remove(record)
      changes.push(record)
    }
    this.save()
    return changes
  }
}
