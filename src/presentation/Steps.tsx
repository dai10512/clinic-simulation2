import { STEPS } from '../application/guide'

// 押せない進み具合の表示（小さな丸の並び）。今の段階の名前は、隣の見出しに出す。
export function Steps({ current }: { current: number }) {
  return <ol className="steps" aria-label="診察の流れ">
    {STEPS.map((step, i) => <li key={step} aria-current={i === current ? 'step' : undefined} data-done={i < current}>
      <span aria-hidden="true">{i === current && i + 1}</span><span className="sr">{step}</span>
    </li>)}
  </ol>
}
