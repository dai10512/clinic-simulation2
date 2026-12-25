import type { Ref } from 'react'
import { useGame } from '../application/gameStore'
import { useRole } from '../application/role'
import { DEV_BADGE, DISCLAIMER } from '../application/notices'
import { getGuide } from './game'
import { Icon } from './Icon'
import { Steps } from './Steps'

// 院名と札、役割の切り替え、操作ガイド。PC は作業の欄の頭、スマートフォンは画面の上の1行。
export function Masthead({ help }: { help: () => void }) {
  const { role, leave } = useRole()
  return <header className="masthead">
    <div className="brand"><img src="./favicon.svg" width="26" height="26" alt="" /><span>脳神経内科クリニック</span></div>
    <span className="dev-badge">{DEV_BADGE}</span>
    {role && <button className="quiet role-switch" onClick={leave} title="役割を選び直す">{role}</button>}
    <button className="help" onClick={help} aria-label="操作ガイド">
      <Icon name="help" /><span>操作ガイド</span>
    </button>
  </header>
}

function Modes({ count }: { count: string }) {
  const { mode, setMode } = useGame()
  return <nav className="modes" aria-label="診察室の操作">
    <button aria-pressed={mode === 'interview'} onClick={() => setMode('interview')}>問診
      {mode === 'interview' && <span>{count}</span>}
    </button>
    <button aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}>診察
      {mode === 'exam' && <span>{count}</span>}
    </button>
    <button aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}>カルテ</button>
  </nav>
}

type DockHeadProps = {
  title: string
  folded: boolean
  leaving: boolean
  toggle: () => void
  heading: Ref<HTMLHeadingElement>
  fold: Ref<HTMLButtonElement>
}

// 欄の頭：段階・患者・案内・タブ。たたんでも段階と案内は残す。
export function DockHead({ title, folded, leaving, toggle, heading, fold }: DockHeadProps) {
  const game = useGame()
  const guide = getGuide(game)
  const { phase, mode, caseData: data, askedHistory, doneExams } = game
  const patient = data?.patient
  const count = mode === 'interview' ? `${askedHistory.length} / ${data?.history.length}` : `${doneExams.length} / ${data?.exams.length}`
  return <div className="dock-head">
    <Steps current={guide.current} />
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    {!leaving && <button ref={fold} className="fold" aria-expanded={!folded} aria-controls="visit-panel"
      aria-label={folded ? '操作欄を開く' : '操作欄をたたむ'} title={folded ? '開く' : 'たたむ'} onClick={toggle}>
      <Icon name="fold" size={24} />
    </button>}
    <p className="patient">{patient ? `${patient.name}　${patient.age}歳 ${patient.sex}` : '待合'}</p>
    <p className="hud-guide" aria-live="polite" title={guide.next}>
      <span>{guide.next}</span>
    </p>
    {phase === 'room' && !folded && <Modes count={count} />}
  </div>
}

export function Disclaimer() {
  return <p className="disclaimer"><Icon name="info" size={14} />{DISCLAIMER}</p>
}
