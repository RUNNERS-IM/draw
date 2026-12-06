// release 빌드 전에 앱 번호를 올린다. 다섯 앱이 이 파일을 그대로 복사해 쓰고, 고칠 때는 runners-app-kit 에서 고친다.
// 사용법: node scripts/bump-release.ts [--no-notes]     새 번호 한 줄을 출력한다. Node 22.18 이상이 필요하다.
//
// 번호는 2.{연도 끝자리}.{MMDD}{NN} 이다. 날짜는 출시일(한국 시간), NN 은 그날 몇 번째 출시인지 두 자리(01~99)이고,
// 1월 5일 첫 판은 앞의 0 을 떼고 2.6.10501 이다. 셋째 칸이 날짜 순서대로 커지므로 electron-updater 의 semver 비교가 맞는다.
// 옛 규칙 태그도 그날 번호로 읽는다(v2.6.1105 → 01, v2.6.1105.3 → 03). 그래서 다음 판은 언제나 옛 판보다 크다.
//
// 종료 코드: 1 바뀐 점이 없거나 지난 판과 같음, 3 하루 99 번을 넘음.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const KST_MS = 9 * 60 * 60_000
const MAX_SERIAL = 99
const NOTES = 'RELEASE_NOTES.md'

/** 한국 시간으로 그날의 번호 앞부분. 예: 2.6.1105, 1월 5일은 2.6.105. */
export function releaseDay(now: Date): string {
  const kst = new Date(now.getTime() + KST_MS)
  const monthDay = (kst.getUTCMonth() + 1) * 100 + kst.getUTCDate()
  return `2.${kst.getUTCFullYear() % 10}.${monthDay}`
}

/** 태그가 그날의 몇 번째 판인가. 그날 태그가 아니면 null. */
export function serialOfTag(tag: string, day: string): number | null {
  const start = `v${day}`
  if (!tag.startsWith(start)) {
    return null
  }
  const suffix = tag.slice(start.length)
  if (suffix === '') {
    return 1
  }
  const match = /^\.(\d+)$/.exec(suffix) ?? /^(\d{2})$/.exec(suffix)
  return match ? Number(match[1]) : null
}

/**
 * 다음 번호. 하루 99 번을 넘으면 null.
 * package.json 이 이미 오늘의 더 큰 번호이면 멈춘 배포를 다시 돌리는 것이므로 그 번호를 그대로 쓴다.
 */
export function nextVersion(day: string, tags: string[], current: string): string | null {
  const last = Math.max(0, ...tags.map((tag) => serialOfTag(tag, day) ?? 0))
  const stopped = current.startsWith(day) ? /^\d{2}$/.exec(current.slice(day.length)) : null
  if (stopped && Number(stopped[0]) > last) {
    return current
  }
  return last < MAX_SERIAL ? `${day}${String(last + 1).padStart(2, '0')}` : null
}

/** 바뀐 점 글의 문제. 칸마다 「- 」 줄이 하나는 있어야 한다. 괜찮으면 null. */
export function notesProblem(text: string): string | null {
  for (const heading of ['한국어', 'English']) {
    const body = new RegExp(`^##\\s+${heading}\\s*$(.*?)(?=^##\\s|(?![\\s\\S]))`, 'ms').exec(text)
    if (!body?.[1].split(/\r\n|\r|\n/).some((line) => /^\s*-\s+\S/.test(line))) {
      return `${NOTES}: '## ${heading}' 아래에 '- ' 줄이 없습니다. 이번 판의 바뀐 점을 적어 주세요.`
    }
  }
  return null
}

/** package.json 의 version 한 줄만 바꾼다. 들여쓰기 · 키 순서가 그대로라 다른 줄과 충돌하지 않는다. */
export function withPackageVersion(text: string, version: string): string {
  const next = text.replace(
    /^(\s*"version":\s*")[^"]*(")/m,
    (_all, head: string, tail: string) => head + version + tail
  )
  if (JSON.parse(next).version !== version) {
    throw new Error('package.json version was not updated')
  }
  return next
}

/** Cargo.toml 의 첫 version 줄을 바꾼다. 앱 정보 창과 네이티브 모듈의 번호가 어긋나지 않게 한다. */
export function withCargoVersion(text: string, version: string): string {
  return text.replace(/^version = ".*"$/m, () => `version = "${version}"`)
}

/** 스크립트 폴더에서 위로 올라가며 가장 가까운 package.json 이 있는 폴더. Split 은 app/ 이다. */
function packageFolder(from: string): string {
  let folder = from
  while (!existsSync(join(folder, 'package.json'))) {
    const parent = dirname(folder)
    if (parent === folder) {
      throw new Error(`package.json not found above ${from}`)
    }
    folder = parent
  }
  return folder
}

function fail(message: string, code: number): never {
  console.error(message)
  process.exit(code)
}

function writeIfChanged(path: string, change: (text: string) => string) {
  const text = readFileSync(path, 'utf8')
  const next = change(text)
  if (next !== text) {
    writeFileSync(path, next)
  }
}

function main() {
  const here = import.meta.dirname
  const git = (args: string[], root = here) =>
    execFileSync('git', ['-C', root, ...args], {
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024
    })
  const root = git(['rev-parse', '--show-toplevel']).toString().trim()
  const tags = git(['tag', '--list', 'v*', '--sort=-v:refname'], root)
    .toString()
    .split('\n')
    .filter(Boolean)

  // 바뀐 점이 GitHub 릴리스 본문이 되고 업데이트 창이 그 목록을 보여 준다.
  // Prompt 는 출시 글을 워크플로가 만들어서 --no-notes 로 부른다.
  if (!process.argv.includes('--no-notes')) {
    const path = join(root, NOTES)
    const notes = existsSync(path) ? readFileSync(path) : Buffer.alloc(0)
    const problem = notesProblem(notes.toString('utf8'))
    if (problem) {
      fail(problem, 1)
    }
    const lastTag = tags[0]
    if (lastTag) {
      let old: Buffer | null = null
      try {
        old = git(['show', `${lastTag}:${NOTES}`], root)
      } catch {
        // 그 태그에 바뀐 점 파일이 없으면 견줄 것이 없다.
      }
      if (old?.equals(notes)) {
        fail(
          `${NOTES} 가 지난 릴리스(${lastTag})와 같습니다. 이번 판의 바뀐 점으로 고쳐 주세요.`,
          1
        )
      }
    }
  }

  const folder = packageFolder(here)
  const packageJson = join(folder, 'package.json')
  const day = releaseDay(new Date())
  const version = nextVersion(day, tags, JSON.parse(readFileSync(packageJson, 'utf8')).version)
  if (!version) {
    fail(`오늘(${day}) 이미 ${MAX_SERIAL} 번 출시했습니다. 두 자리 번호를 넘으므로 멈춥니다.`, 3)
  }
  writeIfChanged(packageJson, (text) => withPackageVersion(text, version))
  const cargo = join(folder, 'native/Cargo.toml')
  if (existsSync(cargo)) {
    writeIfChanged(cargo, (text) => withCargoVersion(text, version))
  }
  console.log(version)
}

// 저장소가 심볼릭 링크 아래에 있어도 실행되게 실제 경로로 견준다. 안 맞으면 말없이 아무 일도 안 하기 때문이다.
if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  main()
}
