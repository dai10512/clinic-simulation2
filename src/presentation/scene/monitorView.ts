import { MathUtils, Vector3, type Group, type PerspectiveCamera } from 'three'
import { screen } from './furniture.ts'

type Bounds = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
export type MonitorState = 'room' | 'moving' | Bounds
export type MonitorProps = {
  chart: boolean
  project: boolean
  onView: (state: MonitorState) => void
  openChart: () => void
}

const distance = .44
const lerp = MathUtils.lerp

export class MonitorView {
  private eye = new Vector3(0, screen.rise, screen.front + distance)
  private corners: Vector3[] = []
  private point = new Vector3()
  private computer: Group
  private progress = 0
  private last: MonitorState = 'room'

  constructor(computer: Group) {
    this.computer = computer
    computer.localToWorld(this.eye)
    for (const x of [-.5, .5]) for (const y of [-.5, .5]) {
      this.corners.push(computer.localToWorld(new Vector3(x * screen.width, screen.rise + y * screen.height, screen.front)))
    }
  }

  get atScreen() { return this.progress === 1 }

  // 通常の視点を基準に毎回計算する。途中で閉じた場合も同じ経路を戻る。
  frame(camera: PerspectiveCamera, canvas: Bounds, area: Bounds, dt: number,
    project: boolean, reduced: boolean, report: MonitorProps['onView']) {
    const goal = Number(project)
    this.progress = reduced ? goal : MathUtils.clamp(this.progress + (project ? 1 : -1) * Math.min(dt, .07) / .48, 0, 1)
    const t = MathUtils.smootherstep(this.progress, 0, 1)
    if (t > 0) {
      const view = camera.view!
      const scale = Math.min(area.width * .89 / screen.width, area.height * .83 / screen.height)
      const focal = view.fullHeight / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))
      const cx = lerp(view.fullWidth / 2 - view.offsetX, area.left - canvas.left + area.width / 2, t)
      const cy = lerp(view.fullHeight / 2 - view.offsetY, area.top - canvas.top + area.height * .465, t)
      camera.position.lerp(this.eye, t)
      camera.quaternion.slerp(this.computer.quaternion, t)
      camera.fov = MathUtils.radToDeg(2 * Math.atan(canvas.height / (2 * lerp(focal, distance * scale, t))))
      camera.setViewOffset(canvas.width, canvas.height, canvas.width / 2 - cx, canvas.height / 2 - cy, canvas.width, canvas.height)
    }

    if (this.progress === 1) this.projectCorners(camera, canvas, report)
    else {
      const next = this.progress === 0 ? 'room' : 'moving'
      if (next !== this.last) report(this.last = next)
    }
    return this.progress !== goal
  }

  private projectCorners(camera: PerspectiveCamera, canvas: Bounds, report: MonitorProps['onView']) {
    camera.updateMatrixWorld()
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const corner of this.corners) {
      const p = this.point.copy(corner).project(camera)
      const x = Math.round(canvas.left + (1 + p.x) * canvas.width / 2)
      const y = Math.round(canvas.top + (1 - p.y) * canvas.height / 2)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)
    }
    const width = right - left
    const height = bottom - top
    const last = this.last
    if (typeof last === 'object' && last.left === left && last.top === top && last.width === width && last.height === height) return
    this.last = { left, top, width, height }
    report(this.last)
  }
}
