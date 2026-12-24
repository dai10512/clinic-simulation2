import { expect, it } from 'vitest'
import { bundledCaseRepository } from '../infrastructure/caseRepository'
import { useGame } from './gameStore'

it('判断からカルテに戻っても回答とメモを保持し、次の症例では初期化する', () => {
  const [first, next] = bundledCaseRepository.list()
  const game = useGame.getState()
  const question = first!.history[0]!
  const exam = first!.exams[0]!
  const assessment = first!.assessment.find((choice) => choice.correct)!
  const decision = first!.decision.find((choice) => choice.correct)!

  game.startCase(first!)
  game.ask(question.id)
  game.examine(exam.id)
  game.placeSoap('S', question.id)
  game.goDecision()
  game.setAssessment(assessment.id)
  game.setDecision(decision.id)
  game.backToRoom()

  expect(useGame.getState()).toMatchObject({
    phase: 'room', mode: 'chart', soapS: [question.id], doneExams: [exam.id],
    assessmentId: assessment.id, decisionId: decision.id,
  })
  game.goDecision()
  game.submit()
  expect(useGame.getState().phase).toBe('result')
  const saved = useGame.getState().bestScores[first!.id]
  expect(saved?.score).toBeGreaterThanOrEqual(4)

  game.startCase(next!)
  expect(useGame.getState()).toMatchObject({
    phase: 'room', mode: 'interview', askedHistory: [], doneExams: [], soapS: [], soapO: [],
    assessmentId: null, decisionId: null, feedback: null, lastPlacement: null,
  })
  expect(useGame.getState().bestScores[first!.id]).toBe(saved)
})

it('待合の番号で患者を呼び、診察中は番号が効かない', () => {
  useGame.getState().init(bundledCaseRepository)
  useGame.getState().backToReception()
  expect(useGame.getState()).toMatchObject({ phase: 'reception', caseData: null })
  const { cases, visits, callPatient } = useGame.getState()
  callPatient(cases.length)
  expect(useGame.getState().phase).toBe('reception')
  callPatient(1)
  expect(useGame.getState()).toMatchObject({ phase: 'room', caseData: cases[1], visits: visits + 1 })
  callPatient(0)
  expect(useGame.getState().caseData).toBe(cases[1])
})

it('患者を呼ぶと、その症例の判断の選択肢がそろい、判断から戻っても並びが変わらない', () => {
  const [first] = bundledCaseRepository.list()
  useGame.getState().startCase(first!)
  const { assessment, decision, goDecision, backToRoom } = useGame.getState()
  expect(new Set(assessment)).toEqual(new Set(first!.assessment))
  expect(new Set(decision)).toEqual(new Set(first!.decision))
  goDecision()
  backToRoom()
  goDecision()
  expect(useGame.getState().assessment).toBe(assessment)
  expect(useGame.getState().decision).toBe(decision)
})
