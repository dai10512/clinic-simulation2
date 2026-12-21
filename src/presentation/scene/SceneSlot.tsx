import { Component, lazy, Suspense } from 'react'
import type { CaseProps } from '../game'

const ClinicScene = lazy(() => import('./ClinicScene'))

export class SceneSlot extends Component<CaseProps> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) return <p className="scene-error" role="alert">3Dを表示できません。メニューから診察を続けられます。</p>
    return <Suspense fallback={<div className="scene" />}>
      <ClinicScene data={this.props.data} />
    </Suspense>
  }
}
