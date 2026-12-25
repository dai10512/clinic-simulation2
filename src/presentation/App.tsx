import { Guide } from './Guide'
import { useCallback, useLayoutEffect, useState } from 'react'
import { useGame } from '../application/gameStore'
import { useShortcuts } from './game'
import { Visit } from './Visit'
import { Modal } from './Modal'
import { useRole } from '../application/role'
import { RolePicker } from './RolePicker'
import { StaffShift } from './Shift'

export function App() {
  const role = useRole(s => s.role)
  if (!role) return <RolePicker />
  if (role === '医師') return <DoctorApp />
  return <StaffShift role={role} />
}

function DoctorApp() {
  const game = useGame()
  const { phase } = game
  const [help, setHelp] = useState(false)
  const showHelp = help || (phase === 'room' && !game.onboardingSeen)
  const [leaving, setLeaving] = useState(false)
  const finish = useCallback(() => setLeaving(false), [])
  useLayoutEffect(() => {
    if (!leaving) return
    // 描画が止まっても結果へ進む。
    const timer = window.setTimeout(finish, 4600)
    return () => clearTimeout(timer)
  }, [leaving, finish])
  // 採点前の最高点を保持し、同点での再挑戦と区別する。
  const [previous, setPrevious] = useState<number>()
  useLayoutEffect(() => useGame.subscribe((state, before) => {
    if (state.phase === 'result' && before.phase !== 'result' && state.caseData) {
      setLeaving(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      setPrevious(before.bestScores[state.caseData.id]?.score)
    }
  }), [])
  useShortcuts()

  function closeHelp() {
    setHelp(false)
    if (phase === 'room') game.dismissOnboarding()
  }

  return <>
    <main className={phase}>
      <Visit previous={previous} leaving={leaving} finish={finish} help={() => setHelp(true)} />
    </main>
    {showHelp && <Modal title="操作ガイド" close={closeHelp}>
      <Guide />
      <button className="primary" onClick={closeHelp}>閉じる</button>
    </Modal>}
  </>
}
