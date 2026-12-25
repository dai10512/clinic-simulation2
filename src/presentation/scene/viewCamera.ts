import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { examView } from './examView.ts'
import { benches, chair, patientSeat, riseOffset } from './motion.ts'
import type { Navigation } from './navigation.ts'
import { CameraMove, Shoulder } from './shoulder.ts'

export type PlayerView = '肩ごし' | '目線'

export class ViewCamera {
  private shoulder = new Shoulder()
  private move = new CameraMove()
  private eye = new Vector3()

  reset() {
    this.shoulder.reset()
    this.move.reset()
  }

  frame(camera: PerspectiveCamera, nav: Navigation, dt: number, up: number, yaw: number, pitch: number, following: boolean) {
    const { people, overhead, view, sitting, chart, clinic } = nav
    const skip = nav.reduced.matches
    const shoulder = view === '肩ごし'
    // 立つときは一度腰を前に出してから、肘掛けの横に抜ける。
    const eye = this.eye.set(nav.x, 1.21 + up * .39, nav.z)
    if (up < 1) {
      eye.x = chair.x + up * up * riseOffset
      eye.z += .29 * Math.sin(up * Math.PI)
    }
    const arrival = people?.arrival
    const follow = arrival && (arrival.exiting || (following && arrival.entering))
    const focus = people?.exam.focusing && arrival?.seated && !arrival.exiting
    const compact = nav.compact && shoulder
    if (compact) {
      // 足元を白衣の右に出す。立ち上がるにつれて歩行の向きに戻す。
      yaw += .32 * (1 - up)
      pitch -= .16 * (1 - up)
    }
    // 横長では足元まで、縦長では左右の肩まで入る画角を保つ。
    const span = compact ? .68 : shoulder ? MathUtils.lerp(.765, .88, up) : sitting ? 1.36 : 1.07
    const angle = 2 * Math.atan(span / camera.aspect) * 180 / Math.PI
    let fov = compact ? MathUtils.clamp(angle, 58, 110) : MathUtils.clamp(angle, shoulder ? 48 : 57, 88)
    let shot: string = view
    if (overhead) {
      shot = '全体'
      fov = 44
    } else if (follow && arrival.follow(camera, shoulder)) {
      shot = '追跡'
      fov = MathUtils.clamp(2 * Math.atan(1.36 / camera.aspect) * 180 / Math.PI, 57, 88)
    } else if (nav.greeting) {
      // 受付のカウンターの上から、前のベンチの4人と、後ろのベンチの人を並べて見る。
      shot = '待合'
      fov = MathUtils.clamp(2 * Math.atan(.7 / camera.aspect) * 180 / Math.PI, 46, 100)
      camera.position.set(benches.x, 2.05, -1.15)
      camera.lookAt(benches.x, 1, benches.front + .2)
    } else if (nav.reviewing && !overhead && nav.sitting && !arrival?.exiting) {
      // 患者の椅子の少し横から、席に着いた医師と机を映す。
      shot = '振り返り'
      fov = MathUtils.clamp(2 * Math.atan(.9 / camera.aspect) * 180 / Math.PI, 46, 90)
      camera.position.set(patientSeat.x + .55, 1.45, patientSeat.z - .15)
      camera.lookAt(chair.x - .15, 1.05, chair.z)
    } else if (focus) {
      shot = people.exam.onFoot ? '歩行' : people.exam.action
      fov = examView(camera, people)
    } else {
      camera.position.copy(eye)
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
      if (shoulder && this.shoulder.place(camera, clinic.model.cameraBlocks, yaw, pitch, up, skip ? 1 : dt)) nav.wake()
    }
    if (this.move.frame(camera, shot, fov, dt, skip)) nav.wake()
    // 歩行の正面カットだけは医師と椅子が歩行路を横切るため、両方を画面から外す。
    const showBody = shoulder && !this.move.gaitShot
    clinic.model.seat.visible = overhead || showBody || up === 1 || shot === '振り返り'
    const visible = overhead || shot === '振り返り' || (showBody && shot !== '追跡' && shot !== '待合' && camera.position.distanceTo(eye) > .32)
    return people?.doctor.frame(dt, eye, up, yaw, visible, chart, people.arrival, people.exam, skip) ?? false
  }
}
