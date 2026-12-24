import { useCallback, useEffect, useRef, useSyncExternalStore, type PointerEvent } from 'react'
import type { Display, Navigation } from './navigation'

function Stick({ nav }: { nav: Navigation }) {
  const nub = useRef<HTMLSpanElement>(null)
  const pointer = useRef<number | null>(null)
  const reset = useCallback(() => {
    pointer.current = null
    nav.walk(0, 0)
    if (nub.current) nub.current.style.transform = ''
  }, [nav])
  useEffect(() => {
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('blur', reset)
      reset()
    }
  }, [reset])
  function move(e: PointerEvent) {
    if (pointer.current !== e.pointerId) return
    const rect = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - rect.left - rect.width / 2
    const dy = e.clientY - rect.top - rect.height / 2
    const r = rect.width * .31
    const distance = Math.max(r, Math.hypot(dx, dy))
    nav.walk(dx / distance, dy / distance)
    if (nub.current) nub.current.style.transform = `translate(${dx * r / distance}px,${dy * r / distance}px)`
  }
  return <div className="walk-stick" role="group" aria-label="動きたい方向にドラッグ" onPointerDown={e => {
    if (pointer.current !== null) return
    pointer.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    move(e)
  }} onPointerMove={move} onLostPointerCapture={reset} onPointerCancel={reset} onPointerUp={reset}>
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <path d="M35 12l5-5 5 5M35 68l5 5 5-5M12 35l-5 5 5 5M68 35l5 5-5 5"/>
    </svg>
    <span ref={nub}/>
  </div>
}

// 移動スティックはタッチのときだけ出す（PC はキーで歩く）。
const coarse = () => matchMedia('(pointer: coarse)')
const subscribe = (change: () => void) => {
  const media = coarse()
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const touch = () => coarse().matches

// 3D の道具の列。「見え方」（どこから見るか）と「動作」（体やドアを動かす）を分けて並べ、間に区切りを入れる。
// 見え方は今の視点が押された見た目になり、動作は押すたびに切り替わる白いボタンにする。
export function ViewControls({ nav, display }: { nav: Navigation; display: Display }) {
  const { overhead, lobby, greeting, roof, sitting, close, open, canClose, target } = display
  const stick = useSyncExternalStore(subscribe, touch)
  const actions = overhead || !greeting || close
  return <>
    <div className="view-switch" role="toolbar" aria-label="視点と動作">
      <div className="tool-group" role="group" aria-label="見え方">
        <button aria-pressed={!overhead && !greeting && display.view === '肩ごし'} onClick={() => nav.select('肩ごし')}>肩ごし</button>
        <button aria-pressed={!overhead && !greeting && display.view === '目線'} onClick={() => nav.firstPerson()}>
          {overhead ? '一人称に戻る' : '目線'}
        </button>
        <button aria-pressed={overhead} onClick={() => nav.visit('全体')}>
          <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M2 4l5-2 6 2 5-2v14l-5 2-6-2-5 2zM7 2v14m6-12v14" fill="none" stroke="currentColor" strokeWidth="1.6"/>
          </svg>全体
        </button>
        {lobby && <button aria-pressed={greeting} onClick={() => nav.visit('受付')}>待合</button>}
      </div>
      {actions && <>
        <span className="tool-sep" aria-hidden="true" />
        <div className="tool-group action" role="group" aria-label="動作">
          {overhead ? <button onClick={() => nav.toggleRoof()}>{roof ? '屋根を外す' : '屋根を戻す'}</button> : <>
            {!greeting && <button className="seat" onClick={() => nav.toggleSeat()}>{sitting ? '席を立つ' : '医師席に座る'}</button>}
            {close && <button className="door" disabled={open && !canClose} onClick={() => nav.toggleDoor()}>
              {open ? 'ドアを閉める' : 'ドアを開ける'}
            </button>}
          </>}
        </div>
      </>}
    </div>
    {!overhead && target !== undefined && <div className="reticle" data-active={!!target} aria-hidden="true" />}
    {target && <div className="use-hint" aria-hidden="true"><kbd>E</kbd>{target}</div>}
    {stick && !overhead && <Stick nav={nav} />}
  </>
}
