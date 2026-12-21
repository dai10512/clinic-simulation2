import { beforeEach, expect, it } from 'vitest'
import { bundledCaseRepository } from '../infrastructure/caseRepository'
import { useGame } from './gameStore'

const caseData = bundledCaseRepository.list()[0]!

beforeEach(() => {
  useGame.getState().startCase(caseData)
  useGame.getState().enterRoom()
})

it('問診と診察の表示種別を、選んだ項目から決める', () => {
  const question = caseData.history[0]!
  const exam = caseData.exams[0]!
  const { ask, examine, setMode } = useGame.getState()

  ask(question.id)
  expect(useGame.getState().feedback).toEqual({ kind: 'answer', text: question.answer })
  examine(exam.id)
  expect(useGame.getState().feedback).toEqual({ kind: 'finding', text: exam.finding })
  setMode('chart')
  expect(useGame.getState().feedback).toBeNull()
})

it('再選択でも表示を更新し、実施済みの項目は重複させない', () => {
  const exam = caseData.exams[0]!
  const { examine } = useGame.getState()
  examine(exam.id)
  const firstVersion = useGame.getState().feedbackVersion
  examine(exam.id)
  expect(useGame.getState().feedbackVersion).toBe(firstVersion + 1)
  expect(useGame.getState().doneExams).toEqual([exam.id])
})
