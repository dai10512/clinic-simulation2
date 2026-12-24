import { useEffect } from 'react'
import { useGame } from '../application/gameStore'
import { guideFor } from '../application/guide'
import { canUseShortcut, numberedOptionIndex } from '../application/shortcuts'
import type { CaseData } from '../domain/case'

export type CaseProps = { data: CaseData }
export type Game = ReturnType<typeof useGame.getState>
export const planKeys = ['Z', 'X', 'C', 'V', 'B', 'N']
export const sections = { S: '患者さんが話したこと', O: '診察で分かったこと' }
export const sectionKeys = ['S', 'O'] as const

export function memo(data: CaseData, id: string) {
  return data.history.find(item => item.id === id)?.memo ?? data.exams.find(item => item.id === id)?.finding
}

export function getGuide(state: Game) {
  const askedCount = state.askedHistory.length
  const examCount = state.doneExams.length
  return guideFor({
    phase: state.phase,
    askedCount, askedTotal: state.caseData?.history.length ?? 0,
    examCount, examTotal: state.caseData?.exams.length ?? 0,
    memoCount: askedCount + examCount,
    sortedCount: state.soapS.length + state.soapO.length,
    assessmentChosen: !!state.assessmentId,
    decisionChosen: !!state.decisionId,
  })
}

export function useShortcuts() {
  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (!canUseShortcut(event) || document.querySelector('dialog[open]')) return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return
      const game = useGame.getState()
      const { phase, mode, caseData: data } = game
      const index = numberedOptionIndex(event)
      if (phase === 'reception') {
        if (index === null || !game.cases[index]) return
        event.preventDefault()
        game.callPatient(index)
        return
      }
      if (!data) return
      if (phase === 'room') {
        if (mode === 'chart' && event.key === 'Escape') game.setMode('interview')
        else if (document.querySelector('.visit[data-moving="true"]')) return
        else if (index !== null && mode === 'interview' && data.history[index]) game.ask(data.history[index].id)
        else if (index !== null && mode === 'exam' && data.exams[index]) game.examine(data.exams[index].id)
        else return
      } else if (phase === 'decision') {
        const plan = planKeys.findIndex(key => event.code === 'Key' + key)
        if (index !== null && data.assessment[index]) game.setAssessment(data.assessment[index].id)
        else if (data.decision[plan]) game.setDecision(data.decision[plan].id)
        else if (event.key === 'Enter' && game.assessmentId && game.decisionId &&
          !(target instanceof Element && target.closest('button, a, summary'))) game.submit()
        else return
      } else return
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}
