import { useCallback, useLayoutEffect, useState } from 'react'
import { useGame } from '../application/gameStore'
import { Steps } from './Steps'
import { DEV_BADGE, DISCLAIMER } from '../application/notices'
import { getGuide, useShortcuts } from './game'
import { Icon } from './Icon'
import { Visit } from './Visit'
import { Modal } from './Modal'

export function App() {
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
  const guide = getGuide(game)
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
    <header className="hud-header">
      <div className="wrap masthead">
        <div className="brand"><img src="./favicon.svg" width="34" height="34" alt="" />脳神経内科クリニック（架空）</div>
        <span className="dev-badge">{DEV_BADGE}</span>
        <Steps current={guide.current} />
        <button className="help" onClick={() => setHelp(true)} aria-label="操作ガイド">
          <Icon name="help" /><span>操作ガイド</span>
        </button>
      </div>
    </header>
    <p className="hud-guide" aria-live="polite">
      <Icon name="next" size={17} />{guide.next}
    </p>
    <main className={phase}>
      <Visit previous={previous} leaving={leaving} finish={finish} />
    </main>
    <footer className="hud-footer"><Icon name="info" size={16} />{DISCLAIMER}</footer>
    {showHelp && <Modal title="操作ガイド" close={closeHelp}>
      <div className="touch-guide">
        <p>最初は診察室の医師席です。一覧の患者さんをタップすると、診察室に来ます。「待合」を押すと、待っている患者さんを見て選べます。</p>
        <p>ドラッグで見回し、左下のスティックで歩きます。立つ・座ると視点の切り替えは、画面上のボタンを使います。</p>
        <p>椅子・ドア・モニターは丸い印をタップします。「全体」ではドラッグで回し、2本指で移動・拡大できます。</p>
        <p>問診・診察を選ぶと返答や所見がメモに残ります。必要のない質問・診察は1つ1点の減点です。カルテでメモの S・O をタップして振り分けます。</p>
        <p>判断では A と P を1つずつ選び、答え合わせに進みます。</p>
      </div>
      <div className="key-guide">
        <p>最初は診察室の医師席です。一覧の患者さんをクリックするか、数字キーを押すと、診察室に来ます。「待合」を押すと、待っている患者さんを見て選べます。</p>
        <p>ドラッグで見回し、W・A・S・D、矢印キーか左下のスティックで歩きます。スペースで立つ／座るを切り替えます。</p>
        <p>中央の点を椅子・ドア・モニターに合わせ、案内が出たら E を押します。丸い印のクリックやタップでも使えます。</p>
        <p>「全体」ではドラッグで回し、右ドラッグで移動、ホイールで拡大できます。タッチでは2本指で移動・拡大できます。</p>
        <p>「問診」と「診察」の項目を選ぶと、返答や所見がメモに残ります。数字キーでも選べます。必要のない質問・診察は1つ1点の減点です。</p>
        <p>カルテでは、メモを S と O に振り分けます。問診・診察・カルテはいつでも行き来できます。Esc でカルテを閉じます。</p>
        <p>判断では数字で A、Z・X・C・V・B・N で P を選び、Enter で答え合わせができます。</p>
      </div>
      <button className="primary" onClick={closeHelp}>閉じる</button>
    </Modal>}
  </>
}
