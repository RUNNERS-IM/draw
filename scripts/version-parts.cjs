// 앱 번호를 화면 · Windows 파일 버전에 적을 모양으로 나눈다. 빌드 설정이 require 하므로 .cjs 다.
// Windows 파일 버전은 숫자 넷이고 칸마다 65535 까지라 2.6.110504 를 그대로 못 적어 2.6.1105.4 로 적는다.
// 1월(2.6.10501)처럼 한도 안에 드는 날짜 번호도 똑같이 나눈다. 안 나누면 2.6.10501.0 이 2월 2.6.201.1 보다 커 보여 순서가 뒤집힌다.
// 날짜로 읽히지 않는 번호(1.4.214, 0.0.60)는 넷째 칸만 0 을 붙이고, 그 밖의 큰 숫자는 거절한다.
// semver 비교는 package.json 값으로 하므로 이 값과 상관없다.
const MAX_PART = 65534
// 가장 작은 날짜 번호: 1월 1일 첫 출시(1 01 01).
const MIN_DAY_VERSION = 10101
const MAX_DAY_VERSION = 123199

function windowsFileVersionParts(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?(?:\+([0-9A-Za-z.-]+))?$/.exec(version ?? '')
  if (!match) {
    throw new Error(`Invalid Windows executable version: ${version}`)
  }
  const [major, minor, patch] = match.slice(1, 4).map(Number)
  // 옛 규칙의 같은 날 판 2.6.1105+2 는 넷째 칸이 그날 번호다. prerelease 나 글자가 든 + 꼬리는 파일 버전에 안 적는다.
  const sameDay = !match[4] && /^\d+$/.test(match[5] ?? '') ? Number(match[5]) : 0
  let parts = [major, minor, patch, sameDay]
  if (patch >= MIN_DAY_VERSION) {
    const day = Math.floor(patch / 100)
    const serial = patch % 100
    const month = Math.floor(day / 100)
    const date = day % 100
    if (
      patch <= MAX_DAY_VERSION &&
      month >= 1 &&
      month <= 12 &&
      date >= 1 &&
      date <= 31 &&
      serial >= 1
    ) {
      parts = [major, minor, day, serial]
    }
  }
  if (parts.some((part) => part > MAX_PART)) {
    throw new Error(`Invalid Windows executable version: ${version}`)
  }
  return parts
}

function windowsFileVersion(version) {
  return windowsFileVersionParts(version).join('.')
}

/** shown 은 맥 CFBundleShortVersionString 등 화면에 적을 값, file 은 Windows 파일 버전이다. */
function versionParts(version) {
  const text = String(version)
  const file = windowsFileVersion(text)
  const core = /^\d+\.\d+\.\d+/.exec(text)[0]
  return { shown: text.includes('+') ? file : core, file }
}

module.exports = { versionParts, windowsFileVersion, windowsFileVersionParts }
