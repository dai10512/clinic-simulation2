/// <reference types="node" />
/**
 * 安全の見張り（ハーネス）。コードを変えるたびに `npm test` で自動で確かめる。
 * - 危ない書き方（HTML の直書き・eval など）を入れない
 * - 外のサーバーへ送らない（fetch や外部の URL を使わない）
 * - 開発用の window の出し入れは、開発中だけ
 * - 学習用の注意書きと「開発版（サンプル）」の札を消さない
 * - 症例の人名は「（架空）」と書く
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundledCaseRepository } from './infrastructure/caseRepository'

const SRC = join(process.cwd(), 'src')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

/** 見張る対象：テスト以外の TS・TSX */
const files = walk(SRC)
  .filter((p) => /\.(ts|tsx)$/.test(p) && !/\.test\.ts$/.test(p))
  .map((p) => ({ path: relative(process.cwd(), p), text: readFileSync(p, 'utf8') }))

/** コメントを除いた本文（説明の中の URL などで誤って引っかからないように） */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

function offenders(pattern: RegExp) {
  return files.filter((f) => pattern.test(code(f.text))).map((f) => f.path)
}

describe('危ない書き方を入れない', () => {
  it('HTML の直書き（dangerouslySetInnerHTML・innerHTML・outerHTML・document.write）を使わない', () => {
    expect(offenders(/dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|document\.write\(/)).toEqual([])
  })
  it('文字列をコードとして動かす（eval・new Function・文字列の setTimeout）を使わない', () => {
    expect(offenders(/\beval\(|new Function\(|setTimeout\(\s*['"`]|setInterval\(\s*['"`]/)).toEqual([])
  })
  it('外のサーバーへ送らない（fetch・XMLHttpRequest・WebSocket・sendBeacon を使わない）', () => {
    expect(offenders(/\bfetch\(|XMLHttpRequest|new WebSocket\(|sendBeacon\(/)).toEqual([])
  })
  it('外部の URL をコードに書かない（素材は自分のサーバーから読む）', () => {
    expect(offenders(/['"`]https?:\/\/(?!localhost)/)).toEqual([])
  })
})

describe('開発用のつまみは本番に出さない', () => {
  it('window に __ で始まるものを出す行は、どれも同じ行で開発中だけ（import.meta.env.DEV）と確かめる', () => {
    const bad: string[] = []
    for (const f of files) {
      code(f.text).split('\n').forEach((line, i) => {
        if (!/\.__\w+\s*=/.test(line)) return
        if (!line.includes('import.meta.env.DEV')) bad.push(`${f.path}:${i + 1}`)
      })
    }
    expect(bad).toEqual([])
  })
})

describe('学習用であることを、いつも示す', () => {
  const notices = files.find((f) => f.path.endsWith('application/notices.ts'))!.text
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8')
  /** 画面の部品（presentation）のうち、その名前を使っているファイルの数 */
  const users = (name: string) => files.filter((f) => f.path.includes('presentation/') && new RegExp(`\\{\\s*${name}\\s*\\}`).test(code(f.text))).length

  it('注意書きと札の文は仕様書のとおり', () => {
    expect(notices).toContain("export const DISCLAIMER = '学習用の簡略化で、医療行為の判断には使わないでください'")
    expect(notices).toContain("export const DEV_BADGE = '開発版（サンプル）'")
  })
  it('画面の部品が、注意書きと札を出している（文字を直書きせず、notices.ts から使う）', () => {
    expect(users('DISCLAIMER')).toBeGreaterThanOrEqual(1)
    expect(users('DEV_BADGE')).toBeGreaterThanOrEqual(1)
    const direct = files.filter((f) => !f.path.endsWith('application/notices.ts') && /医療行為の判断には使わないでください|開発版（サンプル）/.test(code(f.text))).map((f) => f.path)
    expect(direct).toEqual([])
  })
  it('読み込み中の画面（index.html）にも、注意書きと札がある', () => {
    expect(html).toContain('学習用の簡略化で、医療行為の判断には使わないでください')
    expect(html).toContain('開発版（サンプル）')
  })
})

describe('症例の人は架空', () => {
  it('どの症例も、患者の名前に「（架空）」と書いてある', () => {
    for (const c of bundledCaseRepository.list()) expect(c.patient.name).toMatch(/（架空）$/)
  })
})

describe('ブラウザに残すものは最小限', () => {
  it('localStorage に書くキーは、このゲームの名前つきのものだけ', () => {
    // setItem の第1引数は、clinic-sim で始まる文字か、その文字を入れた大文字の定数（XXX_KEY）にする
    const bad: string[] = []
    for (const f of files) {
      const text = code(f.text)
      const consts = new Map([...text.matchAll(/const\s+([A-Z][A-Z0-9_]*)\s*=\s*['"`]([^'"`]+)['"`]/g)].map((m) => [m[1], m[2]]))
      for (const m of text.matchAll(/localStorage\??\.setItem\(\s*([^,\s)]+)/g)) {
        const arg = m[1]
        const value = /^['"`]/.test(arg) ? arg.slice(1, -1) : consts.get(arg)
        if (!value || !value.startsWith('clinic-sim')) bad.push(`${f.path}: ${arg}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('本番のビルドは、自分のサーバーのものだけを読む（CSP）', () => {
  const config = readFileSync(join(process.cwd(), 'vite.config.ts'), 'utf8')
  it('CSP を本番のビルドに入れている', () => {
    expect(config).toMatch(/plugins: \[[^\]]*cspOnBuild\(\)/)
    expect(config).toContain("apply: 'build'")
  })
  it('スクリプトは自分のサーバーのものだけ。eval・外のサーバー・埋め込みを許さない', () => {
    expect(config).toContain(`"script-src 'self'"`)
    expect(config).toContain(`"object-src 'none'"`)
    expect(config).toContain(`"form-action 'none'"`)
    expect(config).not.toMatch(/unsafe-eval|script-src[^"]*https?:|script-src[^"]*\*/)
  })
})
