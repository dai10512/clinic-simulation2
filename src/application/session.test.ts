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
  game.enterRoom()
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
    phase: 'reception', askedHistory: [], doneExams: [], soapS: [], soapO: [],
    assessmentId: null, decisionId: null, feedback: null, lastPlacement: null,
  })
  expect(useGame.getState().bestScores[first!.id]).toBe(saved)
})
