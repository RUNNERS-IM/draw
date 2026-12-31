import { it, expect, afterEach } from 'vitest'
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  renameSync,
  existsSync,
  unlinkSync,
  readFileSync
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { CaptureLibrary, retention, safeName } from '../src/main/capture-library'
import { chunk } from '../src/main/capture-share'
const root = mkdtempSync(join(tmpdir(), 'draw-pair-'))
let count = 0
function setup() {
  const folder = join(root, String(++count))
  mkdirSync(folder)
  const trash = async (file: string) => renameSync(file, `${file}.trash`)
  const lib = new CaptureLibrary(folder, root, 'one', trash)
  const file = join(folder, 'a.png')
  const md = join(folder, 'a.md')
  writeFileSync(file, 'a')
  writeFileSync(md, 'b')
  const item = lib.register(file)!
  return { lib, file, md, item, folder, trash }
}
afterEach(() => rmSync(join(root, String(count)), { recursive: true, force: true }))
it('그림이 사라진 뒤 짝 메모를 옮기고 복원하면 새 번호를 쓴다', async () => {
  const { lib, file, md, item } = setup()
  renameSync(file, join(root, 'restored.tmp'))
  await lib.scan()
  expect(await lib.scan()).toHaveLength(1)
  expect(existsSync(`${md}.trash`)).toBe(true)
  renameSync(join(root, 'restored.tmp'), file)
  await lib.scan()
  expect(lib.list().items[0].id).not.toBe(item.id)
  await lib.remove(lib.list().deleted[0])
  expect(existsSync(file)).toBe(true)
})
it('메모만 사라지거나 이름이 바뀌어도 지우지 않는다', async () => {
  const { lib, file, md } = setup()
  unlinkSync(md)
  await lib.scan()
  expect(lib.list().items[0].hasNote).toBe(false)
  renameSync(file, `${file}2.png`)
  await lib.scan()
  expect(await lib.scan()).toEqual([])
  expect(lib.list().items[0].name).toBe('a.png2.png')
})
it('폴더가 없어지거나 바뀌면 지우지 않는다', async () => {
  const { lib, folder, trash } = setup()
  renameSync(folder, `${folder}old`)
  expect(await lib.scan()).toEqual([])
  mkdirSync(folder)
  expect(await lib.scan()).toEqual([])
  expect(new CaptureLibrary(`${folder}old`, root, 'one', trash).list().items).toEqual([])
  rmSync(`${folder}old`, { recursive: true })
})
it('같은 이름, 같은 그림도 별개로 두며 지운 것은 받지 않는다', async () => {
  const { lib, item, folder, trash } = setup()
  const id = crypto.randomUUID()
  lib.receive({ ...item, id }, Buffer.from('a'))
  expect(readFileSync(join(folder, 'a (2).png'), 'utf8')).toBe('a')
  await lib.remove({ id, deletedAt: Date.now() })
  lib.receive({ ...item, id }, Buffer.from('a'))
  expect(lib.list().items).toHaveLength(1)
  expect(new CaptureLibrary(folder, root, 'two', trash).list().items).toEqual([])
})
it('오래 꺼진 기기는 옛 파일을 보내지 않는다', () => {
  const { lib, folder, trash, item } = setup()
  lib.state.files[item.id].item.takenAt -= retention + 1000
  lib.state.lastSeen = Date.now() - retention - 1
  lib.save()
  const old = new CaptureLibrary(folder, root, 'one', trash)
  expect(old.list().items).toEqual([])
  expect(() => old.read(item.id, 'png')).toThrow()
})
it('조각 크기와 합친 내용', () => {
  const data = Buffer.alloc(500000, 42)
  const parts = Array.from({ length: chunk(data, 0).total }, (_, i) => chunk(data, i))
  expect(parts.every((p) => JSON.stringify(p).length < 256000)).toBe(true)
  expect(Buffer.concat(parts.map((p) => Buffer.from(p.data, 'base64'))).equals(data)).toBe(true)
})
it.each(['../a.png', '.a.png', 'a/b.png', 'a..png', 'a\\b.png'])('이름 거절 %s', (n) =>
  expect(safeName(n)).toBe(false)
)
it('계정을 바꾸면 진행 중이던 수신과 삭제를 중단한다', async () => {
  const { lib, folder, trash, file, item } = setup()
  let active = true
  const first = new CaptureLibrary(folder, root, 'one', trash, () => active)
  active = false
  first.receive({ ...item, id: crypto.randomUUID() }, Buffer.from('a'))
  await first.remove({ id: item.id, deletedAt: Date.now() })
  expect(existsSync(file)).toBe(true)
  expect(lib.list().items).toHaveLength(1)
  expect(existsSync(join(folder, 'a (2).png'))).toBe(false)
})
it('모르는 파일이 사라져도 지운 기록을 만들지 않는다', async () => {
  const { lib, folder } = setup()
  const other = join(folder, 'other.png')
  writeFileSync(other, 'a')
  await lib.scan()
  unlinkSync(other)
  await lib.scan()
  expect(await lib.scan()).toEqual([])
})
it('지운 기록은 목록의 다음 쪽에서도 빠지지 않는다', async () => {
  const { lib } = setup()
  for (let i = 0; i < 105; i++) {
    lib.state.deleted[crypto.randomUUID()] = Date.now()
  }
  const page = lib.list()
  expect(page.more).toBe(true)
  const after = [...page.items, ...page.deleted]
    .map((x) => x.id)
    .sort()
    .at(-1)
  const last = lib.list(after)
  expect(last.more).toBe(false)
  expect(page.deleted.length + last.deleted.length).toBe(105)
  expect(Buffer.byteLength(JSON.stringify(page))).toBeLessThan(200000)
})
