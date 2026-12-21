import { describe, expect, it } from 'vitest'
import case01 from '../infrastructure/cases/case-01-parkinsonism.json'
import { parseCase } from './case'
import { review } from './scoring'

const c = parseCase(case01)
const none = { askedHistory: [], doneExams: [], soapS: [], soapO: [], assessmentId: null, decisionId: null }

describe('review（答え合わせ）', () => {
  it('すべて正しく答えると満点になる', () => {
    const r = review(c, {
      askedHistory: c.history.map((h) => h.id),
      doneExams: c.exams.map((e) => e.id),
      soapS: c.soap.S,
      soapO: c.soap.O,
      assessmentId: c.assessment.find((a) => a.correct)!.id,
      decisionId: c.decision.find((d) => d.correct)!.id,
    })
    expect(r.score).toBe(r.maxScore)
    expect(r.missedHistory).toEqual([])
    expect(r.missedExams).toEqual([])
  })

  it('何もしないと0点で、必須の問診・診察がすべて聞き逃しに出る', () => {
    const r = review(c, none)
    expect(r.score).toBe(0)
    expect(r.missedHistory.map((h) => h.id)).toEqual(c.history.filter((h) => h.required).map((h) => h.id))
    expect(r.missedExams.map((e) => e.id)).toEqual(c.exams.filter((e) => e.required).map((e) => e.id))
  })

  it('必須でない診察はやらなくても聞き逃しに出ない', () => {
    const r = review(c, none)
    const optional = c.exams.filter((e) => !e.required).map((e) => e.id)
    expect(optional.length).toBeGreaterThan(0)
    expect(r.missedExams.some((e) => optional.includes(e.id))).toBe(false)
  })

  it('カルテに余計なものを入れると、足りないものと別に「入れないもの」として出る', () => {
    const r = review(c, { ...none, soapS: [...c.soap.S, c.soap.O[0]] })
    expect(r.soapSMissing).toEqual([])
    expect(r.soapSExtra).toEqual([c.soap.O[0]])
  })
})

describe('正常の所見を O に入れたとき', () => {
  it('「入れないもの」にせず、減点もしない', () => {
    const normal = c.exams.filter((e) => !e.abnormal).map((e) => e.id)
    expect(normal.length).toBeGreaterThan(0)
    const base = { ...none, soapS: [...c.soap.S], soapO: [...c.soap.O] }
    const withNormal = review(c, { ...base, soapO: [...c.soap.O, ...normal] })
    expect(withNormal.soapOExtra).toEqual([])
    expect(withNormal.soapONormal).toEqual(normal)
    expect(withNormal.score).toBe(review(c, base).score)
  })
})

describe('parseCase（症例データの検証）', () => {
  it('正解が2つある選択肢は弾く', () => {
    const broken = structuredClone(case01)
    broken.decision.forEach((d) => (d.correct = true))
    expect(() => parseCase(broken)).toThrow()
  })

  it('SOAP に存在しない id があると弾く', () => {
    const broken = structuredClone(case01)
    broken.soap.S.push('no-such-id')
    expect(() => parseCase(broken)).toThrow()
  })
})
