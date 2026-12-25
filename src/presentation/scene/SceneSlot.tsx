import { Component, lazy, Suspense, useEffect } from 'react'
import type { CaseData } from '../../domain/case'
import type { MonitorProps } from './monitorView'
import type { View } from './motion'
import { Portrait } from '../Portrait'

const ClinicScene = lazy(() => import('./ClinicScene'))

function SkipExit({ finish }: { finish: () => void }) {
  useEffect(finish, [finish])
  return null
}

type SceneSlotProps = MonitorProps & { data: CaseData | null; visits: number; failed: () => void; locked: boolean; finish?: () => void; view?: View }
type SceneSlotState = { failed: boolean; visits: number }

export class SceneSlot extends Component<SceneSlotProps, SceneSlotState> {
  state = { failed: false, visits: this.props.visits }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // 次の患者を呼んだら、3D をもう一度試す。
  static getDerivedStateFromProps({ visits }: SceneSlotProps, state: SceneSlotState) {
    return visits === state.visits ? null : { failed: false, visits }
  }

  componentDidCatch() {
    this.props.failed()
  }

  render() {
    const placeholder = this.props.finish ? <SkipExit finish={this.props.finish} /> : <div className="scene">
      <div className="window" />
      {this.props.data && <Portrait data={this.props.data} />}
      {this.state.failed && <p className="scene-error" role="alert">3Dを表示できません。メニューから患者を選び、診察を続けられます。</p>}
    </div>
    if (this.state.failed) return placeholder
    const { locked, finish, view, chart, project, onView, openChart } = this.props
    return <Suspense fallback={placeholder}>
      <ClinicScene locked={locked} finish={finish} view={view} chart={chart} project={project} onView={onView} openChart={openChart} />
    </Suspense>
  }
}
