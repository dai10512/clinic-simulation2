import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useGame } from '../application/gameStore'
import type { CaseProps } from './game'
import { SceneSlot } from './scene/SceneSlot'
import { useMonitor } from './useMonitor'
import { Decision, Result } from './Review'
import { Chart, MonitorRecord } from './Chart'
import { Icon } from './Icon'
import { Portrait } from './Portrait'
import { Disclaimer, DockHead, Masthead } from './DockHead'

// 3D の番号と同じ並びの一覧。3D が出ないときも、ここから呼べる。
function WaitingList() {
  const { cases, bestScores, startCase } = useGame()
  // 全員が監修前なら、1行ごとに繰り返さず、一覧の上に一度だけ書く。
  const allDraft = cases.every(item => item.reviewedBy === null)
  return <div className="controls">
    <p>あなたは脳神経内科クリニック（架空）の医師です。<wbr/>選んだ患者さんが診察室に来ます。</p>
    {allDraft && <p className="draft-note">どの症例も、医師の監修前の内容です。</p>}
    <div className="options waiting-list">
      {cases.map((data, i) => {
        const { patient, reviewedBy } = data
        const best = bestScores[data.id]
        return <button key={data.id} onClick={() => startCase(data)}>
          <b className="number">{i + 1}</b>
          <div>
            <strong>{patient.name}</strong>
            <div>{patient.age}歳 {patient.sex}・「{patient.chiefComplaint}」</div>
            <small>{best ? `最高 ${best.score}/${best.max} 点` : '未挑戦'}{reviewedBy === null && !allDraft && '・医師の監修前'}</small>
          </div>
        </button>
      })}
    </div>
  </div>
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
    <button className="primary main-action" onClick={() => setMode(interview ? 'exam' : 'chart')}>
      {interview ? '診察へ' : 'カルテを開く'}
    </button>
  </div>
}

function Response({ data }: CaseProps) {
  const { feedback, feedbackVersion } = useGame()
  const { patient } = data
  return <div className="response">
    <Portrait data={data} />
    <div>
      <div aria-live="polite" aria-atomic="true">
        {feedback ? <div key={feedbackVersion} className="speech">
          <b>{feedback.kind === 'answer' ? '患者の返答' : '診察所見'}</b>
          {feedback.text}
        </div> : <p>主訴「{patient.chiefComplaint}」</p>}
      </div>
    </div>
  </div>
}

type VisitProps = { previous?: number; leaving: boolean; finish: () => void; help: () => void }

export function Visit({ previous, leaving, finish, help }: VisitProps) {
  const { phase, mode, caseData: data, visits } = useGame()
  const [folded, setFolded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const fold = useRef<HTMLButtonElement>(null)
  const room = phase === 'room'
  const chart = room && mode === 'chart' && !folded
  const { moving, rect, scene } = useMonitor(chart, visits)
  const openChart = useCallback(() => {
    if (useGame.getState().phase !== 'room') return
    setFolded(false)
    useGame.getState().setMode('chart')
  }, [])
  const title = !data ? '受付' : room ? { interview: '問診', exam: '診察', chart: 'カルテ（SOAP）' }[mode]
    : phase === 'decision' ? '判断' : leaving ? '患者さんが退室しています' : '答え合わせ'
  const tall = chart || phase === 'decision' || phase === 'result'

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

  // 置き場所は「作業の欄（column）」と「3D（field）」の2つ。3D の道具の列は field の中にある。
  return <div className="visit" data-folded={folded} data-moving={moving}
    data-sheet={leaving ? 'low' : tall ? 'tall' : 'mid'}>
    <div className="column">
      <Masthead help={help} />
      <section className="dock" aria-label="操作欄">
        <DockHead title={title} folded={folded} leaving={leaving} toggle={() => setFolded(!folded)}
          heading={heading} fold={fold} />
        <div id="visit-panel" key={title} hidden={folded}>
          {!data && <WaitingList />}
          {data && room && (mode === 'chart' ? <Chart data={data} /> : <>
            <Response data={data} />
            <Actions data={data} />
          </>)}
          {data && phase === 'decision' && <Decision data={data} />}
          {leaving ? <button className="primary main-action" onClick={finish}>飛ばす</button>
            : data && phase === 'result' && <Result data={data} previous={previous} />}
        </div>
        <Disclaimer />
      </section>
    </div>
    <section className="field">
      <SceneSlot data={data} visits={visits} {...scene} openChart={openChart}
        locked={chart || moving || phase === 'decision' || phase === 'result'} finish={leaving ? finish : undefined} />
      {data && rect && <MonitorRecord data={data} rect={rect} />}
    </section>
  </div>
}
