import { useGame } from '../application/gameStore'
import type { CaseProps } from './game'
import { SceneSlot } from './scene/SceneSlot'
import { Icon } from './Icon'

function Reception({ data }: CaseProps) {
  const { cases, enterRoom, backToTitle } = useGame()
  const { patient } = data
  return <div className="controls">
    <div className="row"><h1 tabIndex={-1}>受付</h1><span className="case-id">症例 {cases.indexOf(data) + 1}</span></div>
    <h2>{data.title}</h2>
    <dl>
      <dt>患者名</dt><dd>{patient.name}</dd>
      <dt>年齢・性別</dt><dd>{patient.age}歳 {patient.sex}</dd>
      <dt>主訴</dt><dd>{patient.chiefComplaint}</dd>
    </dl>
    <button className="primary" onClick={enterRoom}>診察室に呼ぶ <Icon name="next" /></button>
    <button className="quiet" onClick={backToTitle}><Icon name="back" />症例を選び直す</button>
  </div>
}

export function Modes() {
  const { mode, setMode } = useGame()
  return <nav className="modes" aria-label="診察室の操作">
    <button aria-pressed={mode === 'interview'} onClick={() => setMode('interview')}><Icon name="chat"/>問診</button>
    <button aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}><Icon name="exam"/>診察</button>
    <button aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}><Icon name="chart"/>カルテ</button>
  </nav>
}

function Actions({ data }: CaseProps) {
  const { mode, askedHistory, doneExams, ask, examine, setMode } = useGame()
  const interview = mode === 'interview'
  const items = interview ? data.history : data.exams
  const done = interview ? askedHistory : doneExams
  return <div className="controls">
    <Modes />
    <div className="row">
      <h1 tabIndex={-1}>{interview ? '問診' : '診察'}</h1>
      <b>{interview ? '質問済み' : '診察済み'} {done.length} / {items.length}</b>
    </div>
    <div className="options">
      {items.map(({ id, label }, i) => <button key={id} className={done.includes(id) ? 'done' : ''}
        onClick={() => interview ? ask(id) : examine(id)}>
        {i < 9 && <kbd>{i + 1}</kbd>}{label}
        {done.includes(id) && <span aria-label="済" role="img"><Icon name="check"/></span>}
      </button>)}
    </div>
    <button className="primary" onClick={() => setMode(interview ? 'exam' : 'chart')}>
      {interview ? '診察へ' : 'カルテを開く'}<Icon name="next" />
    </button>
  </div>
}

export function Visit({ data }: CaseProps) {
  const { phase, mode, feedback, feedbackVersion } = useGame()
  const { patient } = data
  return <div className="wrap visit panel">
    <section className="visual">
      <SceneSlot data={data} />
      {phase === 'room' && <div className="response">
        <div className="patient">{patient.name}　{patient.age}歳 {patient.sex}</div>
        <div aria-live="polite" aria-atomic="true">
          {feedback ? <div key={feedbackVersion} className="speech">
            <b>{feedback.kind === 'answer' ? '患者の返答' : '診察所見'}</b>
            <p>{feedback.text}</p>
          </div> : <p>主訴「{patient.chiefComplaint}」</p>}
        </div>
      </div>}
    </section>
    {phase === 'reception' ? <Reception data={data}/> : <Actions key={mode} data={data}/>}
  </div>
}
