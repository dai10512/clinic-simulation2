import type { CaseData, ExamItem, HistoryItem } from './case'

export type Review = {
  missedHistory: HistoryItem[]
  missedExams: ExamItem[]
  /** 必須でなく、大事な理由（why）も書かれていないのに行った問診・診察。1つ1点の減点 */
  extras: (HistoryItem | ExamItem)[]
  soapSMissing: string[]
  soapSExtra: string[]
  soapOMissing: string[]
  soapOExtra: string[]
  /** O に入れた正常の所見。入れなくてもよいが、入れても減点しない（実際のカルテでも、正常だった所見を O に書く） */
  soapONormal: string[]
  assessmentCorrect: boolean
  decisionCorrect: boolean
  score: number
  maxScore: number
}

type Progress = {
  askedHistory: string[]
  doneExams: string[]
  soapS: string[]
  soapO: string[]
  assessmentId: string | null
  decisionId: string | null
}

/**
 * 答え合わせ。点数は仮の付け方：
 * 必須の問診・診察を1つ1点、S・O が正解どおりなら各1点、考えられること・次にすることが正解なら各2点。
 * 必須でない問診・診察は1つ1点の減点（0点より下にはしない）。why があるものは、聞く意味があるので減点しない。
 */
export function review(c: CaseData, p: Progress): Review {
  const missedHistory = c.history.filter((h) => h.required && !p.askedHistory.includes(h.id))
  const missedExams = c.exams.filter((e) => e.required && !p.doneExams.includes(e.id))
  const extras = [
    ...c.history.filter((h) => p.askedHistory.includes(h.id)),
    ...c.exams.filter((e) => p.doneExams.includes(e.id)),
  ].filter((item) => !item.required && !item.why)
  const diff = (answer: string[], chosen: string[]) => ({
    missing: answer.filter((id) => !chosen.includes(id)),
    extra: chosen.filter((id) => !answer.includes(id)),
  })
  const s = diff(c.soap.S, p.soapS)
  const o = diff(c.soap.O, p.soapO)
  const normalExam = new Set(c.exams.filter((e) => !e.abnormal).map((e) => e.id))
  const oNormal = o.extra.filter((id) => normalExam.has(id))
  const oExtra = o.extra.filter((id) => !normalExam.has(id))
  const assessmentCorrect = c.assessment.find((a) => a.id === p.assessmentId)?.correct ?? false
  const decisionCorrect = c.decision.find((d) => d.id === p.decisionId)?.correct ?? false

  const requiredHistory = c.history.filter((h) => h.required).length
  const requiredExams = c.exams.filter((e) => e.required).length
  const maxScore = requiredHistory + requiredExams + 2 + 4
  const earned =
    requiredHistory -
    missedHistory.length +
    (requiredExams - missedExams.length) +
    (s.missing.length === 0 && s.extra.length === 0 ? 1 : 0) +
    (o.missing.length === 0 && oExtra.length === 0 ? 1 : 0) +
    (assessmentCorrect ? 2 : 0) +
    (decisionCorrect ? 2 : 0)
  const score = Math.max(0, earned - extras.length)

  return {
    missedHistory,
    missedExams,
    extras,
    soapSMissing: s.missing,
    soapSExtra: s.extra,
    soapOMissing: o.missing,
    soapOExtra: oExtra,
    soapONormal: oNormal,
    assessmentCorrect,
    decisionCorrect,
    score,
    maxScore,
  }
}
