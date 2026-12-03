/** 촬영 중 계정, 로그인 항목, 단축키 등의 실제 초기화 함수를 건너뛴다. */
export function runDrawLiveStartup(shooting: boolean, start: () => void) {
  if (!shooting) {
    start()
  }
}

/** 사진 시험에서 명시적으로 준 이 맥의 시험 서버만 계정 기능을 확인할 수 있다. */
export function allowsShotAccount(url: string | undefined) {
  if (!url) {
    return false
  }
  try {
    const endpoint = new URL(url)
    return (
      endpoint.protocol === 'http:' &&
      ['127.0.0.1', '[::1]', 'localhost'].includes(endpoint.hostname)
    )
  } catch {
    return false
  }
}
