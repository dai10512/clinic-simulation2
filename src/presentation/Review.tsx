import { useLayoutEffect, useRef } from 'react'
import { useGame } from '../application/gameStore'
import type { Choice, HistoryItem, ExamItem } from '../domain/case'
import { review } from '../domain/scoring'
import { Summary } from './Chart'
import { memo, planKeys, type CaseProps } from './game'
import { Icon } from './Icon'

type OptionsProps = {
  title: string
  choices: Choice[]
  selected: string | null
  select: (id: string) => void
  hint: string
  keys?: string[]
}

function Options({ title, hint, choices, keys, selected, select }: OptionsProps) {
  const options = useRef<HTMLDivElement>(null)
  const previous = useRef(selected)
  useLayoutEffect(() => {
    if (previous.current === selected) return
    previous.current = selected
    // キーで選んだ項目も、フォーカスを移さずに操作欄に収める。
    options.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  return <section>
    <h2>{title}</h2>
    <p>{hint}</p>
    <div className="options" ref={options}>
      {choices.map(({ label, id }, i) => {
        const key = keys ? keys[i] : i < 9 && i + 1
        return <button key={id} aria-pressed={id === selected} onClick={() => select(id)}>
          {key && <kbd>{key}</kbd>}{label}
          {id === selected && <Icon name="check"/>}
        </button>
      })}
    </div>
  </section>
}

export function Decision({ data }: CaseProps) {
  const game = useGame()
  return <article className="sheet decision-sheet" tabIndex={0}>
    <div className="sheet-body">
      <b className="sheet-label">{data.patient.name}</b>
      {/* S・O は開けば見られるようにたたみ、A と P を先に見せる。 */}
      <details className="summary-fold">
        <summary>カルテの S・O を見る（{game.soapS.length + game.soapO.length}件）</summary>
        <Summary data={data} />
      </details>
      <div className="pair choices">
        <Options title="① 考えられること（A）" hint="集めた情報から、いちばんありそうなものを1つ選びます。"
          choices={game.assessment} selected={game.assessmentId} select={game.setAssessment}/>
        <Options title="② 次にすること（P）" hint="この患者さんへの、これからの進め方を1つ選びます。"
          choices={game.decision} selected={game.decisionId} select={game.setDecision} keys={planKeys}/>
      </div>
    </div>
    <div className="actions">
      <button onClick={game.backToRoom}><Icon name="back" size={17}/>カルテに戻る</button>
      <button className="primary" disabled={!game.assessmentId || !game.decisionId} onClick={game.submit}>
        答え合わせ<Icon name="next" size={17}/>
      </button>
    </div>
  </article>
}

function Missed({ title, items }: { title: string; items: (ExamItem | HistoryItem)[] }) {
  return <section><h2>{title}</h2>
    {items.length ? <ul>{items.map(item => <li key={item.id}>
      {item.label}
      {item.why && <p>なぜ大事か：{item.why}</p>}
    </li>)}</ul> : 'なし'}
  </section>
}

type AnswerProps = Pick<OptionsProps, 'title' | 'choices' | 'selected'> & { correct: boolean }

function Answer({ title, choices, selected, correct }: AnswerProps) {
  const chosen = choices.find(choice => choice.id === selected)
  const answer = choices.find(choice => choice.correct)
  return <section>
    <h2>{title}<span className={correct ? 'tag' : 'tag wrong'}>{correct ? '正解' : '不正解'}</span></h2>
    <p>選んだもの：{chosen?.label}</p>
    <p>正解：{answer?.label}</p>
    {chosen?.explanation && <p><b>{correct ? '解説' : '選んだものの解説'}</b>　{chosen.explanation}</p>}
    {answer?.explanation && chosen?.explanation !== answer.explanation &&
      <p><b>正解の解説</b>　{answer.explanation}</p>}
  </section>
}

export function Result({ data, previous }: CaseProps & { previous?: number }) {
  const game = useGame()
  const { cases, bestScores, startCase } = game
  const result = review(data, game)
  const index = cases.indexOf(data)
  const next = [...cases.slice(index + 1), ...cases.slice(0, index)].find(item => {
    const best = bestScores[item.id]
    return !best || best.score < best.max
  })
  const groups = [
    ['S に入れたいもの', result.soapSMissing],
    ['S には入れないもの', result.soapSExtra],
    ['O に入れたいもの', result.soapOMissing],
    ['O には入れないもの', result.soapOExtra],
    ['O に入れてもよいもの（正常の所見。減点なし）', result.soapONormal],
  ] as const

  return <article className="sheet result-sheet" tabIndex={0}>
    <div className="sheet-body">
      <b className="sheet-label">{data.title}</b>
      <div className="score">
        <p><strong>{result.score} / {result.maxScore}</strong> 点（仮の点数）</p>
        <b><Icon name="cup"/>{previous === undefined || result.score > previous
          ? '最高点を更新しました' : `最高点の更新なし（最高 ${previous} 点）`}</b>
        {data.reviewedBy === null && <p>医師の監修前の内容です</p>}
      </div>
      <div className="pair">
        <Missed title="聞き逃した質問" items={result.missedHistory}/>
        <Missed title="やらなかった診察" items={result.missedExams}/>
      </div>
      {result.extras.length > 0 && <section><h2>必要のなかった質問・診察（1つ1点の減点）</h2>
        <ul>{result.extras.map(item => <li key={item.id}>{item.label}</li>)}</ul>
      </section>}
      <h2>カルテ（SOAP）</h2>
      <dl>{groups.map(([title, ids]) => <div className="record" key={title}>
        <dt>{title}</dt>
        <dd>{ids.length ? <ul>{ids.map(id => <li key={id}>{memo(data, id)}</li>)}</ul> : 'なし'}</dd>
      </div>)}</dl>
      <div className="pair answers">
        <Answer title="考えられること（A）" choices={data.assessment} selected={game.assessmentId} correct={result.assessmentCorrect}/>
        <Answer title="次にすること（P）" choices={data.decision} selected={game.decisionId} correct={result.decisionCorrect}/>
      </div>
    </div>
    <div className="actions">
      <button onClick={game.backToReception}>待合へ戻る</button>
      <button onClick={() => startCase(data)}><Icon name="retry" size={17}/>もう一度遊ぶ</button>
      {next && <button className="primary" onClick={() => startCase(next)}>次の患者へ<Icon name="next" size={17}/></button>}
    </div>
  </article>
}
