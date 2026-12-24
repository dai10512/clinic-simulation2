import type { Ref } from 'react'
import { useGame } from '../../application/gameStore'

export function PatientNumbers({ ref, count }: { ref: Ref<HTMLDivElement>; count: number }) {
  const { cases, callPatient } = useGame()
  return <div ref={ref} className="patient-numbers" role="group" aria-label="待合の患者">
    {cases.slice(0, count).map(({ id, patient }, i) => <button key={id} onClick={() => callPatient(i)}
      aria-label={`${i + 1}番 ${patient.name} ${patient.age}歳 ${patient.sex} を診察室に呼ぶ`}>{i + 1}</button>)}
  </div>
}
