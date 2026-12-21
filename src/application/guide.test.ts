import { describe, expect, it } from 'vitest'
import { guideFor, waitingForPatient, type GuideInput } from './guide'

const base: GuideInput = {
  phase: 'room',
  askedCount: 0,
  askedTotal: 5,
  examCount: 0,
  examTotal: 3,
  memoCount: 0,
  sortedCount: 0,
  assessmentChosen: false,
  decisionChosen: false,
}

describe('guideFor', () => {
  it('受付は 0 番目', () => {
    expect(guideFor({ ...base, phase: 'reception' }).current).toBe(0)
  })
  it('質問が残っていれば問診。あと何個かを出す', () => {
    const g = guideFor({ ...base, askedCount: 2, memoCount: 2 })
    expect(g.current).toBe(1)
    expect(g.next).toContain('あと3個')
  })
  it('質問が済めば診察', () => {
    const g = guideFor({ ...base, askedCount: 5, examCount: 1, memoCount: 6 })
    expect(g.current).toBe(2)
    expect(g.next).toContain('あと2個')
  })
  it('診察が済めばカルテ。振り分けが終われば判断へ促す', () => {
    const all = { ...base, askedCount: 5, examCount: 3, memoCount: 8 }
    expect(guideFor({ ...all, sortedCount: 3 }).next).toContain('あと5個')
    const done = guideFor({ ...all, sortedCount: 8 })
    expect(done.current).toBe(3)
    expect(done.next).toContain('判断へ進みましょう')
  })
  it('判断は A → P → 答え合わせの順に案内する', () => {
    const d = { ...base, phase: 'decision' as const }
    expect(guideFor(d).next).toContain('（A）')
    expect(guideFor({ ...d, assessmentChosen: true }).next).toContain('（P）')
    expect(guideFor({ ...d, assessmentChosen: true, decisionChosen: true }).next).toContain('答え合わせ')
    expect(guideFor(d).current).toBe(4)
  })
  it('結果は最後の段階', () => {
    expect(guideFor({ ...base, phase: 'result' }).current).toBe(5)
  })
})


it('入室時だけ待ち、3Dが表示できない場合や診察中に立った場合は続けられる', () => {
  const arrival = { phase: 'room' as const, sceneUnavailable: false, seated: false, waitedOut: false, collectedCount: 0 }
  expect(waitingForPatient(arrival)).toBe(true)
  expect(waitingForPatient({ ...arrival, seated: true })).toBe(false)
  expect(waitingForPatient({ ...arrival, sceneUnavailable: true })).toBe(false)
  expect(waitingForPatient({ ...arrival, waitedOut: true })).toBe(false)
  expect(waitingForPatient({ ...arrival, collectedCount: 1 })).toBe(false)
})
