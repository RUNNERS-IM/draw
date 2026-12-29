import { it, expect } from 'vitest'
import { mkdtemp, readFile, rm, writeFile, mkdir, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { saveCapture } from './capture'

it('같은 초에 찍어도 사진과 설명을 덮어쓰지 않는다', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'draw-save-'))
  try {
    const folder = path.join(dir, 'Draw')
    const image = {
      getSize: () => ({ width: 123, height: 456 }),
      toPNG: () => Buffer.from([1, 2, 3])
    } as Electron.NativeImage
    const now = new Date(2026, 11, 29, 8, 9, 2)
    await mkdir(folder)
    await writeFile(path.join(folder, '20261229-080902-A_B.md'), '기존')
    const paths = await Promise.all([1, 2].map(() => saveCapture(folder, image, ['A/B', ''], now)))
    expect(new Set(paths).size).toBe(2)
    expect(paths.map((file) => path.basename(file)).sort()).toEqual([
      '20261229-080902-A_B-1.png',
      '20261229-080902-A_B-2.png'
    ])
    expect(await readdir(folder)).toHaveLength(5)
    for (const file of paths) {
      expect(await readFile(file)).toEqual(image.toPNG())
      const note = await readFile(`${file.slice(0, -4)}.md`, 'utf8')
      expect(note).toContain(path.basename(file))
      expect(note).toContain('123 × 456')
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
