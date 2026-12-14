import { expect, it, vi } from 'vitest'
import { allowsShotAccount, runDrawLiveStartup } from '../src/main/test-shot-isolation'

it('촬영 중에는 실제 초기화 함수를 부르지 않는다', () => {
  const start = vi.fn()
  runDrawLiveStartup(true, start)
  expect(start).not.toHaveBeenCalled()
  runDrawLiveStartup(false, start)
  expect(start).toHaveBeenCalledOnce()
})

it('계정 사진 시험은 명시적인 로컬 시험 서버만 허용한다', () => {
  expect(allowsShotAccount(undefined)).toBe(false)
  expect(allowsShotAccount('https://server.system.runners.im')).toBe(false)
  expect(allowsShotAccount('http://127.0.0.1:9999')).toBe(true)
})
