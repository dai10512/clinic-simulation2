import { describe, expect, it } from 'vitest'
import { guideFor, waitingForPatient, type GuideInput } from './guide'

const base: GuideInput = {
  phase: 'room',
  mode: 'interview',
  askedCount: 0,
  examCount: 0,
  memoCount: 0,
  sortedCount: 0,
  assessmentChosen: false,
  decisionChosen: false,
}

describe('guideFor', () => {
  it('受付は 0 番目', () => {
    expect(guideFor({ ...base, phase: 'reception' }).current).toBe(0)
  })
  it('問診・診察では、全部押すことを促さず、必要なものを選ぶよう案内する', () => {
    for (const [mode, current] of [['interview', 1], ['exam', 2]] as const) {
      const g = guideFor({ ...base, mode })
      expect(g.current).toBe(current)
      expect(g.next).toContain('必要だと思う')
      expect(g.next).toContain('減点')
    }
  })
  it('1つでも選んだら、次の段階への進み方を出す', () => {
    expect(guideFor({ ...base, askedCount: 1, memoCount: 1 }).next).toContain('「診察」へ')
    expect(guideFor({ ...base, mode: 'exam', examCount: 1, memoCount: 1 }).next).toContain('カルテ')
  })
  it('カルテでは振り分けの残りを出し、終われば判断へ促す', () => {
    const chart = { ...base, mode: 'chart' as const }
    expect(guideFor(chart).next).toContain('情報を集めましょう')
    expect(guideFor({ ...chart, memoCount: 8, sortedCount: 3 }).next).toContain('あと5個')
    const done = guideFor({ ...chart, memoCount: 8, sortedCount: 8 })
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
