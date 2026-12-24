import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useGame } from '../application/gameStore'
import type { CaseProps } from './game'
import { SceneSlot } from './scene/SceneSlot'
import { useMonitor } from './useMonitor'
import { Decision, Result } from './Review'
import { Chart, MonitorRecord } from './Chart'
import { Icon } from './Icon'
import { Portrait } from './Portrait'

// 3D の番号と同じ並びの一覧。3D が出ないときも、ここから呼べる。
function WaitingList() {
  const { cases, bestScores, startCase } = useGame()
  return <div className="controls">
    <p>あなたは脳神経内科クリニック（架空）の医師です。<wbr/>選んだ患者さんが診察室に来ます。</p>
    <div className="options waiting-list">
      {cases.map((data, i) => {
        const { patient, reviewedBy } = data
        const best = bestScores[data.id]
        return <button key={data.id} onClick={() => startCase(data)}>
          <b className="number">{i + 1}</b>
          <div>
            <strong>{patient.name}</strong>
            <div>{patient.age}歳 {patient.sex}・「{patient.chiefComplaint}」</div>
            <small>{best ? `最高 ${best.score}/${best.max} 点` : '未挑戦'}{reviewedBy === null && '・医師の監修前'}</small>
          </div>
        </button>
      })}
    </div>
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

type VisitProps = { previous?: number; leaving: boolean; finish: () => void }

export function Visit({ previous, leaving, finish }: VisitProps) {
  const { phase, mode, caseData: data, visits, askedHistory, doneExams } = useGame()
  const [folded, setFolded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const fold = useRef<HTMLButtonElement>(null)
  const room = phase === 'room'
  const count = mode === 'interview' ? `${askedHistory.length} / ${data?.history.length}` : `${doneExams.length} / ${data?.exams.length}`
  const chart = room && mode === 'chart' && !folded
  const { moving, rect, scene } = useMonitor(chart, visits)
  const openChart = useCallback(() => {
    if (useGame.getState().phase !== 'room') return
    setFolded(false)
    useGame.getState().setMode('chart')
  }, [])
  const title = !data ? '受付' : room ? { interview: '問診', exam: '診察', chart: 'カルテ（SOAP）' }[mode]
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
      <SceneSlot data={data} visits={visits} {...scene} openChart={openChart}
        locked={chart || moving || phase === 'decision' || phase === 'result'} finish={leaving ? finish : undefined} />
      {data && rect && <MonitorRecord data={data} rect={rect} />}
    </section>
    <section className="dock" aria-label="操作欄">
      <div className="dock-head">
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {room && mode === 'interview' && <b>質問済み {count}</b>}
        {room && mode === 'exam' && <b>診察済み {count}</b>}
        {!leaving && <button ref={fold} className="fold" aria-expanded={!folded} aria-controls="visit-panel"
          aria-label={folded ? '操作欄を開く' : '操作欄をたたむ'} onClick={() => setFolded(!folded)}>
          <Icon name="chevron" size={18} />{folded && title}
        </button>}
      </div>
      <div id="visit-panel" key={title} hidden={folded}>
        {!data && <WaitingList />}
        {room && <Modes count={count} />}
        {data && room && (mode === 'chart' ? <Chart data={data} /> : <>
          <Response data={data} />
          <Actions data={data} />
        </>)}
        {data && phase === 'decision' && <Decision data={data} />}
        {leaving ? <button onClick={finish}>飛ばす<Icon name="next" /></button>
          : data && phase === 'result' && <Result data={data} previous={previous} />}
      </div>
    </section>
  </div>
}
