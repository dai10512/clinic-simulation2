import { useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react'
import { useGame } from '../application/gameStore'
import { memo, sectionKeys, sections, type CaseProps } from './game'
import { Icon } from './Icon'
import { Modal } from './Modal'

type Section = keyof typeof sections
const dragType = 'application/x-clinic-memo'

export function Chart({ data }: CaseProps) {
  const game = useGame()
  const [confirm, setConfirm] = useState(false)
  const [over, setOver] = useState<Section | 'list' | null>(null)
  const { soapS, soapO, flash, goDecision, setMode, placeSoap, toggleSoap } = game
  const ids = [...game.askedHistory, ...game.doneExams]
  const sorted = soapS.length + soapO.length
  const left = ids.length - sorted
  const next = ids.find(id => !soapS.includes(id) && !soapO.includes(id))

  const notes = useRef<HTMLElement>(null)
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const list = notes.current
    if (!list) return
    const update = () => setMore(list.scrollTop + list.clientHeight < list.scrollHeight - 1)
    const observer = new ResizeObserver(update)
    observer.observe(list)
    list.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [ids.length, next])

  const bins = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // 追加したメモを欄内に収める。
    const item = bins.current?.querySelector<HTMLElement>('.flash')
    const area = item?.parentElement
    if (item && area && area.scrollHeight > area.clientHeight) area.scrollTop = area.scrollHeight
  }, [flash])

  function draggable(id: string) {
    return {
      draggable: true,
      onDragStart(event: DragEvent) {
        event.dataTransfer.setData(dragType, id)
        event.dataTransfer.effectAllowed = 'move'
      },
      onDragEnd: () => setOver(null),
    }
  }

  function target(area: Section | 'list') {
    return {
      'data-over': over === area,
      onDragOver(event: DragEvent) {
        if (!event.dataTransfer.types.includes(dragType)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setOver(area)
      },
      onDragLeave(event: DragEvent) {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(null)
      },
      onDrop(event: DragEvent) {
        event.preventDefault()
        setOver(null)
        const id = event.dataTransfer.getData(dragType)
        if (ids.includes(id)) placeSoap(area === 'list' ? null : area, id)
      },
    }
  }

  return <article className="sheet chart-sheet">
    <div className="sheet-body">
      <div className="row tally">
        <b aria-live="polite">振り分け済み {sorted} / 全部 {ids.length}</b>
        <progress aria-hidden="true" value={sorted} max={ids.length || 1} />
        <button className="quiet" disabled={!game.lastPlacement} onClick={game.undoPlacement}><Icon name="undo" size={17}/>1手戻す</button>
      </div>
      <div className="pair chart">
        <section ref={notes} className="notes" {...target('list')}>
          <h2>集めたメモ</h2>
          {ids.length === 0 ? <p>まだメモがありません。「問診」と「診察」で、先に情報を集めましょう。</p>
            : <p>S・O を押すか欄へドラッグ。再度押すと解除。</p>}
          {ids.map(id => <div key={id} className="note" {...draggable(id)}>
            <Icon name="grip" size={16}/>
            <span>{id === next && <b className="tag">次</b>}{memo(data, id)}</span>
            {sectionKeys.map(key => <button key={key} aria-label={`${memo(data, id)} を ${key} に振り分ける`}
              aria-pressed={(key === 'S' ? soapS : soapO).includes(id)}
              onClick={() => toggleSoap(key, id)}>{key}</button>)}
          </div>)}
        </section>
        <div className="bins" ref={bins}>
          {sectionKeys.map(key => {
            const placed = key === 'S' ? soapS : soapO
            return <section key={key} {...target(key)}>
              <h2><b className="letter">{key}</b>{sections[key]}</h2>
              {!placed.length && <p>ここにメモを入れます</p>}
              {placed.map(id => <div key={flash?.id === id ? id + ':' + flash.n : id}
                className={flash?.id === id && flash.section === key ? 'placed flash' : 'placed'} {...draggable(id)}>
                {memo(data, id)}
                <button className="quiet" aria-label={`${memo(data, id)} を外す`} onClick={() => placeSoap(null, id)}><Icon name="close" size={16}/></button>
              </div>)}
            </section>
          })}
          <p>A・P は次の「判断」で選びます。{more && <b className="more-notes">↓ メモの続き</b>}</p>
        </div>
      </div>
    </div>
    <div className="actions">
      <button onClick={() => setMode('interview')}>診察室に戻る<kbd aria-hidden="true">Esc</kbd></button>
      <button className="primary" onClick={() => left ? setConfirm(true) : goDecision()}>判断へ進む</button>
    </div>
    {!game.tutorialSeen && <Modal title="カルテの書き方" close={game.dismissTutorial}>
      <p>集めたメモを、次の2つに振り分けましょう。</p>
      {sectionKeys.map(key => <p key={key}><b className="letter">{key}</b> {sections[key]}</p>)}
      <p>メモの S・O を押すか、メモを欄にドラッグします。振り分けた後でも変更できます。</p>
      <button className="primary" onClick={game.dismissTutorial}>閉じる</button>
    </Modal>}
    {confirm && <Modal title={`あと${left}個、振り分けていません。このまま進みますか？`} close={() => setConfirm(false)}>
      <div className="actions">
        <button onClick={() => setConfirm(false)}>戻って振り分ける</button>
        <button className="primary" onClick={goDecision}>このまま進む</button>
      </div>
    </Modal>}
  </article>
}

// 判断と机のモニターには、同じ振り分け結果を表示する。
export function Summary({ data, preview = false }: CaseProps & { preview?: boolean }) {
  const { soapS, soapO } = useGame()
  return <div className="pair summary">
    {sectionKeys.map(key => {
      const ids = key === 'S' ? soapS : soapO
      // 小さいモニターでも最新のメモを切らずに映す。判断では全件を表示する。
      const visible = preview && ids.length > 4 ? ids.slice(-3) : ids
      return <section key={key}>
        <h2><b className="letter">{key}</b>{sections[key]}</h2>
        {ids.length ? <ul>
          {visible.map(id => <li key={id}>{memo(data, id)}</li>)}
          {visible.length < ids.length && <li>ほか {ids.length - visible.length} 件</li>}
        </ul> : 'なし'}
      </section>
    })}
  </div>
}

export function MonitorRecord({ data, rect }: CaseProps & { rect: CSSProperties }) {
  const { patient } = data
  return <div className="terminal" style={rect} aria-hidden="true">
    <div className="patient-record">
      <Icon name="chart" />カルテ（SOAP）
      <strong>{patient.name}</strong>{patient.age}歳 {patient.sex}
    </div>
    <Summary data={data} preview />
  </div>
}
