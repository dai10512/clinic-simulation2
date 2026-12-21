import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useGame } from '../application/gameStore'
import type { CaseProps } from './game'
import { SceneSlot } from './scene/SceneSlot'
import { useMonitor } from './useMonitor'
import { Chart } from './Chart'
import { Icon } from './Icon'
import { Portrait } from './Portrait'

function Reception({ data }: CaseProps) {
  const { enterRoom, backToTitle } = useGame()
  const { patient } = data
  return <div className="controls intake">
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

function Modes() {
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

export function Visit({ data, finish }: CaseProps & { finish: () => void }) {
  const { phase, mode, cases, askedHistory, doneExams } = useGame()
  const [folded, setFolded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const reception = phase === 'reception'
  const leaving = phase === 'result'
  const decision = phase === 'decision'
  const chart = mode === 'chart' && !folded && !leaving
  const { moving, rect, scene } = useMonitor(chart)
  const openChart = useCallback(() => {
    if (useGame.getState().phase !== 'room') return
    setFolded(false)
    useGame.getState().setMode('chart')
  }, [])
  const dialogue = !chart && !folded && !reception
  const panel = rect ? 'terminal' : dialogue ? 'dock dialogue' : 'dock'
  const title = reception ? '受付' : { interview: '問診', exam: '診察', chart: 'カルテ' }[mode]

  // たたんだまま数字キーで選んだときも、返答・所見を読めるようにする。
  useLayoutEffect(() => useGame.subscribe((state, before) => {
    if (state.mode !== before.mode || state.feedbackVersion !== before.feedbackVersion) setFolded(false)
  }), [])
  useLayoutEffect(() => {
    if (moving || decision || leaving || document.querySelector('dialog[open]')) return
    const target = folded ? heading.current?.parentElement?.querySelector('button.fold') : heading.current
    if (target instanceof HTMLElement) target.focus({ preventScroll: true })
  }, [folded, moving, decision, leaving, title])

  return <div className="visit" hidden={decision} data-folded={folded || leaving} data-chart={chart}
    data-moving={moving && !decision} data-pc={scene.project} data-exam={mode === 'exam'}>
    <section className="field">
      <SceneSlot data={data} {...scene} openChart={openChart} locked={chart || moving || decision || leaving} finish={leaving ? finish : undefined} />
      {dialogue && !moving && !leaving && <Response data={data} />}
    </section>
    {leaving ? <div className="leaving">
      <h1 tabIndex={-1}>患者さんが退室しています</h1>
      <button onClick={finish}>飛ばす<Icon name="next" /></button>
    </div> : !decision && !moving && <section className={panel} style={rect} aria-label="操作欄">
      <div className="dock-head">
        {rect && <Icon name="chart" size={21} />}
        <h1 ref={heading} tabIndex={-1}>{chart ? 'カルテ（SOAP）' : title}</h1>
        {reception ? <span className="case-id">症例 {cases.indexOf(data) + 1}</span>
          : mode === 'interview' ? <b>質問済み {askedHistory.length} / {data.history.length}</b>
          : mode === 'exam' && <b>診察済み {doneExams.length} / {data.exams.length}</b>}
        {rect && <div className="patient-record"><strong>{data.patient.name}</strong>{data.patient.age}歳 {data.patient.sex}</div>}
        {chart && <Modes />}
        <button className="fold" aria-expanded={!folded} aria-controls="visit-panel"
          aria-label={folded ? '操作欄を開く' : '操作欄をたたむ'} onClick={() => setFolded(!folded)}>
          <Icon name="chevron" size={18} />{folded && title}
        </button>
      </div>
      <div id="visit-panel" key={title} hidden={folded}>
        {!reception && mode !== 'chart' && <Modes />}
        {reception ? <Reception data={data} /> : mode === 'chart' ? <Chart data={data} /> : <Actions data={data} />}
      </div>
    </section>}
  </div>
}
