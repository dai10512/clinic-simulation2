import type { CaseProps } from '../game'
import { Portrait } from '../Portrait'

// 後の工程で、この領域を診察室の描画に置き換える。
export default function ClinicScene({ data }: CaseProps) {
  return <div className="scene" aria-hidden="true">
    <div className="window" />
    <Portrait data={data} />
  </div>
}
