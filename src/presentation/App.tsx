import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useGame } from '../application/gameStore'
import { Steps } from './Steps'
import { DEV_BADGE, DISCLAIMER } from '../application/notices'
import { getGuide, useShortcuts } from './game'
import { Icon } from './Icon'
import { Title } from './Title'
import { Visit } from './Visit'
import { Decision, Result } from './Review'
import { Modal } from './Modal'

export function App() {
  const game = useGame()
  const { phase, mode, caseData: data } = game
  const [help, setHelp] = useState(false)
  const showHelp = help || (phase === 'room' && !game.onboardingSeen)
  const content = useRef<HTMLElement>(null)
  const [leaving, setLeaving] = useState(false)
  const finish = useCallback(() => setLeaving(false), [])
  useLayoutEffect(() => {
    if (!leaving) return
    // 描画が止まっても結果へ進む。
    const timer = window.setTimeout(finish, 4600)
    return () => clearTimeout(timer)
  }, [leaving, finish])
  const screen = leaving ? 'leaving' : phase === 'room' ? mode : phase
  const visiting = leaving || phase === 'reception' || phase === 'room'
  const guide = getGuide(game)
  // 未完了の項目を案内しながら、現在地は開いている画面に合わせる。
  const current = phase === 'room' ? { interview: 1, exam: 2, chart: 3 }[mode] : guide.current
  // 採点前の最高点を保持し、同点での再挑戦と区別する。
  const [previous, setPrevious] = useState<number>()
  useLayoutEffect(() => useGame.subscribe((state, before) => {
    if (state.phase === 'result' && before.phase !== 'result' && state.caseData) {
      setLeaving(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      setPrevious(before.bestScores[state.caseData.id]?.score)
    }
  }), [])
  useLayoutEffect(() => {
    const main = content.current
    if (!main) return
    main.scrollTop = 0
    main.querySelector('h1')?.focus({ preventScroll: true })
  }, [screen, data])
  useShortcuts()

  function closeHelp() {
    setHelp(false)
    if (phase === 'room') game.dismissOnboarding()
  }

  let page: ReactNode = <Title next={guide.next} />
  if (data) {
    if (phase === 'result' && !leaving) page = <Result data={data} previous={previous} />
    else page = <>
      <Visit data={data} finish={finish} />
      {phase === 'decision' && <Decision data={data} />}
    </>
  }

  return <>
    <header className={visiting ? 'hud-header' : undefined}>
      <div className="wrap masthead">
        <div className="brand"><img src="./favicon.svg" width="34" height="34" alt="" />脳神経内科クリニック（架空）</div>
        <span className="dev-badge">{DEV_BADGE}</span>
        {visiting && <Steps current={current} />}
        <button className="help" onClick={() => setHelp(true)} aria-label="操作ガイド">
          <Icon name="help" /><span>操作ガイド</span>
        </button>
      </div>
    </header>
    {visiting ? <p className="hud-guide" aria-live="polite">
      <Icon name="next" size={17} />{guide.next}
    </p> : phase !== 'title' && <div className="progress">
      <div className="wrap">
        <Steps current={current} />
        <p aria-live="polite"><Icon name="next" size={17} />{guide.next}</p>
      </div>
    </div>}
    <main ref={content} className={leaving ? 'room' : phase}>{page}</main>
    <footer className={visiting ? 'hud-footer' : undefined}><Icon name="info" size={16} />{DISCLAIMER}</footer>
    {showHelp && <Modal title="操作ガイド" close={closeHelp}>
      <p>ドラッグで見回し、W・A・S・D、矢印キーか左下のスティックで歩きます。スペースで立つ／座るを切り替えます。</p>
      <p>中央の点を椅子・ドア・モニターに合わせ、案内が出たら E を押します。丸い印のクリックやタップでも使えます。</p>
      <p>「全体」ではドラッグで回し、右ドラッグで移動、ホイールで拡大できます。タッチでは2本指で移動・拡大できます。</p>
      <p>「問診」と「診察」の項目を選ぶと、返答や所見がメモに残ります。数字キーでも選べます。</p>
      <p>カルテでは、メモを S と O に振り分けます。問診・診察・カルテはいつでも行き来できます。Esc でカルテを閉じます。</p>
      <p>判断では数字で A、Z・X・C・V・B・N で P を選び、Enter で答え合わせができます。</p>
      <button className="primary" onClick={closeHelp}>閉じる</button>
    </Modal>}
  </>
}
