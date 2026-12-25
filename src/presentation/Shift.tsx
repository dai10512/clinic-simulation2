import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { clerkShift } from '../application/clerkShift'
import { useGame } from '../application/gameStore'
import { nurseShift } from '../application/nurseShift'
import { useRole } from '../application/role'
import { answered, reviewShift, taskMax, taskScore, useShift, type ShiftTask, type StaffRole } from '../application/shift'
import { canUseShortcut, numberedOptionIndex } from '../application/shortcuts'
import { Disclaimer, Masthead } from './DockHead'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { SceneSlot } from './scene/SceneSlot'
import './shift.css'

const builders: Record<StaffRole, typeof clerkShift> = { 医療事務: clerkShift, 看護師: nurseShift }

const intro: Record<StaffRole, string> = {
  医療事務: '受付で保険証を確かめ、待合の患者さんを順に呼び、診察のあとに会計をします。',
  看護師: '医師の診察の前に話を聞き（予診）、メモを医師に渡し、患者さんを診察室へ案内します。',
}

function Cards({ task }: { task: ShiftTask }) {
  if (!task.cards.length) return null
  return <div className="papers">
    {task.cards.map(card => <section key={card.title} className="paper">
      <h3>{card.title}</h3>
      <dl>{card.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>)}
  </div>
}

// 名前には「さん」を付ける。「電話の方」のような呼び方には付けない。
const who = (patient: string) => patient.endsWith('方') ? patient : `${patient}さん`

function Task({ task, picks }: { task: ShiftTask; picks: string[] }) {
  const pick = useShift(s => s.pick)
  const done = answered(task, picks)
  const replies = picks.map(id => task.options.find(o => o.id === id)).filter(o => o?.reply)
  const got = taskScore(task, picks)
  const full = taskMax(task)
  return <div className="controls shift-task">
    <p className="shift-prompt">{task.prompt}</p>
    <Cards task={task} />
    <div className="options">
      {task.options.map((option, i) => {
        const chosen = picks.includes(option.id)
        // 答えが決まったら、正解と、外した選択に印を付ける。
        const mark = done && option.correct ? 'right' : chosen && done && !option.correct ? 'wrong' : undefined
        return <button key={option.id} aria-pressed={chosen} data-mark={mark}
          disabled={done && !chosen && !option.correct} onClick={() => pick(option.id)}>
          {i < 9 && <kbd>{i + 1}</kbd>}{option.label}
          {mark === 'right' && <span aria-label="正解" role="img"><Icon name="check" /></span>}
          {mark === 'wrong' && <span aria-label="不正解" role="img"><Icon name="close" /></span>}
        </button>
      })}
    </div>
    <div aria-live="polite">
      {!done && picks.length > 0 && <p className="shift-left">あと{task.pick - picks.length}つ選んでください</p>}
      {replies.map(option => <div key={option!.id} className="speech"><b>{who(task.patient)}</b>{option!.reply}</div>)}
      {done && <div className="shift-feedback" data-good={got === full}>
        <b>{got === full ? 'よくできました' : task.pick > 1 ? `${got} / ${full}` : 'ちがいます'}</b>
        {task.explanation}
      </div>}
    </div>
  </div>
}

function Result({ role, restart }: { role: StaffRole; restart: () => void }) {
  const { tasks, picks, best, improved } = useShift()
  const leave = useRole(s => s.leave)
  const { score, max, misses } = reviewShift(tasks, picks)
  return <div className="controls shift-result">
    <p className="score"><strong>{score}</strong> / {max} 点
      {improved ? <span className="best">最高点を更新</span> : best[role] && <small>最高 {best[role].score}/{best[role].max} 点</small>}</p>
    {misses.length ? <section>
      <h2>見直すところ</h2>
      <ul className="misses">
        {misses.map(({ task, chosen, correct }) => <li key={task.id}>
          <b>{task.scene}・{who(task.patient)}</b>
          <div>選んだもの：{chosen.length ? chosen.join('、') : 'なし'}</div>
          <div>正解：{correct.join('、')}</div>
          <small>{task.explanation}</small>
        </li>)}
      </ul>
    </section> : <p>すべての場面で、正しく動けました。</p>}
    <div className="shift-actions">
      <button onClick={leave}>役割を選び直す</button>
      <button className="primary" onClick={restart}><Icon name="retry" />もう一度</button>
    </div>
  </div>
}

function useShiftKeys() {
  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (!canUseShortcut(event) || document.querySelector('dialog[open]')) return
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select, button, a')) {
        if (event.key === 'Enter') return
      }
      const shift = useShift.getState()
      const task = shift.tasks[shift.index]
      if (!task) return
      const index = numberedOptionIndex(event)
      if (index !== null && task.options[index]) shift.pick(task.options[index].id)
      else if (event.key === 'Enter' && (shift.picks[shift.index] ?? []).length) shift.next()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}

export function StaffShift({ role }: { role: StaffRole }) {
  const { tasks, index, picks, next, start } = useShift()
  const [help, setHelp] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const restart = () => start(role, builders[role](useGame.getState().cases))
  // 役割を選んだら、新しい勤務を始める。
  useLayoutEffect(() => {
    useShift.getState().start(role, builders[role](useGame.getState().cases))
  }, [role])
  useShiftKeys()
  const ready = useShift(s => s.role === role)
  const task = ready ? tasks[index] : undefined
  const finished = ready && index >= tasks.length
  const current = picks[index] ?? []
  const title = finished ? '勤務の答え合わせ' : task?.scene ?? role
  useLayoutEffect(() => {
    if (!document.querySelector('dialog[open]')) heading.current?.focus({ preventScroll: true })
  }, [title, index])

  return <main className="reception">
    <div className="visit shift" data-folded="false" data-sheet={finished ? 'tall' : 'mid'}>
      <div className="column">
        <Masthead help={() => setHelp(true)} />
        <section className="dock" aria-label="操作欄">
          <div className="dock-head">
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
            <p className="patient">{finished ? `${role}の勤務` : task ? who(task.patient) : ''}</p>
            <p className="hud-guide"><span>{finished ? '外した場面を見直しましょう' : `${role}の勤務　${Math.min(index + 1, tasks.length)} / ${tasks.length}`}</span></p>
          </div>
          <div id="visit-panel" key={`${role}-${index}`}>
            {task && <Task task={task} picks={current} />}
            {task && <button className="primary main-action" onClick={next}
              disabled={!answered(task, current)}>
              {index + 1 < tasks.length ? '次へ' : '勤務を終える'}<Icon name="next" />
            </button>}
            {finished && <Result role={role} restart={restart} />}
          </div>
          <Disclaimer />
        </section>
      </div>
      <section className="field">
        <SceneSlot data={null} visits={0} chart={false} project={false} onView={() => {}} openChart={() => {}}
          failed={() => {}} locked view={role === '医療事務' ? '受付' : '待合'} />
      </section>
    </div>
    {help && <Modal title={`${role}の操作ガイド`} close={() => setHelp(false)}>
      <p>{intro[role]}</p>
      <ul>
        <li>場面ごとに、選択肢を選びます。数字キーでも選べます。</li>
        <li>選ぶと、すぐに正解と理由が出ます。「次へ」（Enter）で次の場面へ進みます。</li>
        <li>最後に、勤務全体の点数と見直すところが出ます。</li>
        <li>役割は、上の「{role}」から選び直せます。</li>
      </ul>
      <button className="primary" onClick={() => setHelp(false)}>閉じる</button>
    </Modal>}
  </main>
}
