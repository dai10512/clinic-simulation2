import { STEPS } from '../application/guide'

export function Steps({ current }: { current: number }) {
  return <ol className="steps" aria-label="診察の流れ">
    {STEPS.map((step, i) => <li key={step} aria-current={i === current ? 'step' : undefined}>
      <span>{i + 1}</span>{step}
    </li>)}
  </ol>
}
