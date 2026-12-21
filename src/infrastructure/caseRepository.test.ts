import { describe, expect, it } from 'vitest'
import { bundledCaseRepository } from './caseRepository'

const cases = bundledCaseRepository.list()

describe('同梱の症例データ', () => {
  it('3例あり、id が重ならない', () => {
    expect(cases.length).toBeGreaterThanOrEqual(3)
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length)
  })

  for (const c of cases) {
    describe(c.id, () => {
      it('考えられること・次にすることの正解が、それぞれ1つだけ', () => {
        expect(c.assessment.filter((a) => a.correct)).toHaveLength(1)
        expect(c.decision.filter((d) => d.correct)).toHaveLength(1)
      })

      it('カルテの S は問診、O は診察の項目を指し、どれも必須', () => {
        const history = new Map(c.history.map((h) => [h.id, h]))
        const exams = new Map(c.exams.map((e) => [e.id, e]))
        for (const id of c.soap.S) expect(history.get(id)?.required, `S: ${id}`).toBe(true)
        for (const id of c.soap.O) expect(exams.get(id)?.required, `O: ${id}`).toBe(true)
      })

      it('選択肢の id が重ならない', () => {
        expect(new Set(c.assessment.map((a) => a.id)).size).toBe(c.assessment.length)
        expect(new Set(c.decision.map((d) => d.id)).size).toBe(c.decision.length)
      })
    })
  }
})
