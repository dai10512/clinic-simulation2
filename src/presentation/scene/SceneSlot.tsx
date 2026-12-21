import { Component, lazy, Suspense, useEffect } from 'react'
import type { CaseProps } from '../game'
import { Portrait } from '../Portrait'

const ClinicScene = lazy(() => import('./ClinicScene'))

function SkipExit({ finish }: { finish: () => void }) {
  useEffect(finish, [finish])
  return null
}

export class SceneSlot extends Component<CaseProps & { locked: boolean; finish?: () => void }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    const placeholder = this.props.finish ? <SkipExit finish={this.props.finish} /> : <div className="scene">
      <div className="window" />
      <Portrait data={this.props.data} />
      {this.state.failed && <p className="scene-error" role="alert">3Dを表示できません。メニューから診察を続けられます。</p>}
    </div>
    if (this.state.failed) return placeholder
    return <Suspense fallback={placeholder}><ClinicScene locked={this.props.locked} finish={this.props.finish} /></Suspense>
  }
}
