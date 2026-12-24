import { STEPS } from '../application/guide'

// 今の段階だけを丸番号で示す。
export function Steps({ current }: { current: number }) {
  return <span className="steps" aria-current="step">
    <span className="sr">{STEPS[current]}、段階</span>{current + 1}
  </span>
}
