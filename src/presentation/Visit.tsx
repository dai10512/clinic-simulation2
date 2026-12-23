import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useGame } from '../application/gameStore'
import type { CaseProps } from './game'
import { SceneSlot } from './scene/SceneSlot'
import { useMonitor } from './useMonitor'
import { Decision, Result } from './Review'
import { Chart, MonitorRecord } from './Chart'
import { Icon } from './Icon'
import { Portrait } from './Portrait'

function Reception({ data }: CaseProps) {
  const { enterRoom, backToTitle } = useGame()
  const { patient } = data
  return <div className="controls intake">
    <div className="intake-details">
      <h2>{data.title}</h2>
      <dl>
        <dt>患者名</dt><dd>{patient.name}</dd>
        <dt>年齢・性別</dt><dd>{patient.age}歳 {patient.sex}</dd>
        <dt>主訴</dt><dd>{patient.chiefComplaint}</dd>
      </dl>
    </div>
    <button className="primary" onClick={enterRoom}>診察室に呼ぶ <Icon name="next" /></button>
    <button className="quiet" onClick={backToTitle}><Icon name="back" />症例を選び直す</button>
  </div>
}

function Modes({ count }: { count: string }) {
  const { mode, setMode } = useGame()
  return <nav className="modes" aria-label="診察室の操作">
    <button aria-pressed={mode === 'interview'} onClick={() => setMode('interview')}><Icon name="chat"/>問診
      {mode === 'interview' && <span>{count}</span>}
    </button>
    <button aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}><Icon name="exam"/>診察
      {mode === 'exam' && <span>{count}</span>}
    </button>
    <button aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}><Icon name="chart"/>カルテ</button>
  </nav>
}

function Actions({ data }: CaseProps) {
  const { mode, askedHistory, doneExams, ask, examine, setMode } = useGame()
  const interview = mode === 'interview'
  const items = interview ? data.history : data.exams
  const done = interview ? askedHistory : doneExams
  return <div className="controls">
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

function Response({ data }: CaseProps) {
  const { feedback, feedbackVersion } = useGame()
  const { patient } = data
  return <div className="response">
    <Portrait data={data} />
    <div>
      <div className="patient">{patient.name}　{patient.age}歳 {patient.sex}</div>
      <div aria-live="polite" aria-atomic="true">
        {feedback ? <div key={feedbackVersion} className="speech">
          <b>{feedback.kind === 'answer' ? '患者の返答' : '診察所見'}</b>
          {feedback.text}
        </div> : <p>主訴「{patient.chiefComplaint}」</p>}
      </div>
    </div>
  </div>
}

type VisitProps = CaseProps & { previous?: number; leaving: boolean; finish: () => void }

export function Visit({ data, previous, leaving, finish }: VisitProps) {
  const { phase, mode, cases, askedHistory, doneExams } = useGame()
  const [folded, setFolded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const fold = useRef<HTMLButtonElement>(null)
  const reception = phase === 'reception'
  const room = phase === 'room'
  const count = mode === 'interview' ? `${askedHistory.length} / ${data.history.length}` : `${doneExams.length} / ${data.exams.length}`
  const chart = room && mode === 'chart' && !folded
  const { moving, rect, scene } = useMonitor(chart)
  const openChart = useCallback(() => {
    if (useGame.getState().phase !== 'room') return
    setFolded(false)
    useGame.getState().setMode('chart')
  }, [])
  const title = reception ? '受付' : room ? { interview: '問診', exam: '診察', chart: 'カルテ（SOAP）' }[mode]
    : phase === 'decision' ? '判断' : leaving ? '患者さんが退室しています' : '答え合わせ'

  // たたんだまま数字キーで選んだときも、返答・所見を読めるようにする。
  useLayoutEffect(() => useGame.subscribe((state, before) => {
    if (state.phase !== before.phase || state.mode !== before.mode ||
      state.feedbackVersion !== before.feedbackVersion || state.assessmentId !== before.assessmentId ||
      state.decisionId !== before.decisionId) setFolded(false)
  }), [])
  useLayoutEffect(() => {
    if (document.querySelector('dialog[open]')) return
    const target = folded ? fold.current : heading.current
    target?.focus({ preventScroll: true })
  }, [folded, title])

  return <div className="visit" data-folded={folded} data-moving={moving}
    data-wide={chart || phase === 'decision' || phase === 'result'} data-exam={room && mode === 'exam'}>
    <section className="field">
      <SceneSlot data={data} {...scene} openChart={openChart}
        locked={chart || moving || phase === 'decision' || phase === 'result'} finish={leaving ? finish : undefined} />
      {rect && <MonitorRecord data={data} rect={rect} />}
    </section>
    <section className="dock" aria-label="操作欄">
      <div className="dock-head">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {reception && <span className="case-id">症例 {cases.indexOf(data) + 1}</span>}
        {room && mode === 'interview' && <b>質問済み {count}</b>}
        {room && mode === 'exam' && <b>診察済み {count}</b>}
        {!leaving && <button ref={fold} className="fold" aria-expanded={!folded} aria-controls="visit-panel"
          aria-label={folded ? '操作欄を開く' : '操作欄をたたむ'} onClick={() => setFolded(!folded)}>
          <Icon name="chevron" size={18} />{folded && title}
        </button>}
      </div>
      <div id="visit-panel" key={title} hidden={folded}>
        {room && <Modes count={count} />}
        {reception && <Reception data={data} />}
        {room && (mode === 'chart' ? <Chart data={data} /> : <>
          <Response data={data} />
          <Actions data={data} />
        </>)}
        {phase === 'decision' && <Decision data={data} />}
        {leaving ? <button onClick={finish}>飛ばす<Icon name="next" /></button>
          : phase === 'result' && <Result data={data} previous={previous} />}
      </div>
    </section>
  </div>
}
