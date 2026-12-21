import { CatmullRomCurve3, MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import { aisle, basket, benches, chair, door, stand, patientSeat, views, type Point } from '../motion.ts'
import type { Model } from '../model.ts'
import { bag } from './bag.ts'
import type { Figure } from './figure.ts'

const benchX = benches.x + 1.5 * benches.spacing
const front = aisle.z
// 右端の席からベンチを回り、廊下は看護師の前、戸口は片側を空けて通る。
const path = new CatmullRomCurve3([
  [benchX, benches.front - stand], [benchX + .085, -.46], [-5.77, -.595],
  [-5.23, -.256], [-4.35, 1.14], [-3.57, 1.6], [-2.65, 1.63],
  [.29, 1.72], [1.125, 1.5], [1.44, 1.03], [1.46, .28], [1.21, -.75],
  [.85, -1.52], [.36, front], [basket.x, front], [patientSeat.x, front],
].map(([x, z]) => new Vector3(x, 0, z)))
const length = path.getLength()
const callTime = 1.15
const rise = callTime + 1.03
const speed = 1.46
const stop = length - (basket.x - patientSeat.x)
const drop = rise + stop / speed
const duration = 1.28
const turn = rise + length / speed + duration
const lower = turn + .65
const end = lower + 1.06

export class Arrival {
  private time = 0
  private next = new Vector3()
  private ahead = new Vector3()
  private behind = new Vector3()
  private patient: Figure
  private luggage: ReturnType<typeof bag>
  body = { x: benchX, z: benches.front, w: .52, d: .35 }
  legs = { x: benchX, z: benches.front - .41, w: .35, d: .41 }
  exiting = false
  called = false
  paused = false

  constructor(m: Model, patient: Figure) {
    this.patient = patient
    this.luggage = bag(m, patient)
    this.set(0)
  }

  get calling() { return this.entering && this.time < callTime }
  get signal() { return this.calling ? Math.sin(Math.PI * this.time / callTime) : 0 }
  get gone() { return this.exiting && this.body.z >= 1.36 }
  get seated() { return this.time === end }
  get entering() { return this.called && !this.seated && !this.exiting }
  get inside() { return this.body.x > -2.7 && this.body.z < door.z }
  get atDoor() { return this.body.x > .69 && this.body.z > (this.exiting ? -.48 : .04) }

  leave() {
    this.exiting = true
    this.set(end)
  }

  advance(dt: number, doctor: Point, skip: boolean) {
    if (this.exiting && !this.gone) return this.set(this.time - dt * 1.83)
    if (!this.entering || this.paused) return false
    return this.set(skip ? end : Math.min(end, this.time + dt), skip ? undefined : doctor)
  }

  // 入室は看護師、待合、廊下、医師席の順。退室は横から立ち姿を見せて戸口へ追う。
  follow(camera: PerspectiveCamera) {
    const { x, z } = this.body
    if (this.time >= drop - .45 && this.time < drop + duration + .35) {
      // 体の陰にかごが隠れないよう、戸口から手元と足元を一緒に映す。
      camera.position.set(-.64, 1.58, .245)
      camera.lookAt(basket.x, .823, (front + basket.z) / 2)
    } else if (this.exiting) {
      if (x < -.44) camera.position.set(1.27, 1.39, -2.61)
      else camera.position.set(-.43, 1.44, -3.89)
      camera.lookAt(x, 1, z)
    } else if (this.calling) {
      camera.position.set(.82, 1.51, 2.28)
      camera.lookAt(2.65, 1.31, 1.06)
    } else if (x < -4) {
      camera.position.set(-3.48, 1.52, -1.44)
      camera.lookAt(x, .98, z)
    } else if (x > .67 && z > -.28) {
      camera.position.set(.07, 1.52, 2.328)
      camera.lookAt(1.77, 1.18, z)
    } else if (z > .78) {
      camera.position.set(3.64, 1.53, 2.23)
      camera.lookAt(x, 1.02, z)
    } else {
      const sit = MathUtils.smootherstep(this.time, lower, end)
      camera.position.set(chair.x, 1.21, chair.z - .67 * (1 - sit))
      const yaw = Math.PI + Math.atan2(x - chair.x, z - camera.position.z)
      camera.rotation.set(MathUtils.lerp(-.155, views.医師席[3], sit),
        MathUtils.lerp(yaw, views.医師席[2], sit), 0, 'YXZ')
    }
  }

  private set(time: number, doctor?: Point) {
    const p = this.next
    const progress = MathUtils.clamp((time - drop) / duration, 0, 1)
    const bend = MathUtils.smootherstep(1 - Math.abs(2 * progress - 1), 0, 1)
    const distance = MathUtils.clamp((time - rise - progress * duration) * speed, 0, length)
    let yaw: number
    let sit = 0
    if (time < rise) {
      sit = 1 - MathUtils.smootherstep(time, callTime, rise)
      yaw = Math.PI
      p.set(benchX, 0, benches.front - stand * (1 - sit))
    } else if (time >= turn) {
      sit = MathUtils.smootherstep(time, lower, end)
      yaw = Math.PI + (this.exiting ? -1 : 1) * Math.PI / 2 * (1 - MathUtils.smoothstep(time, turn, lower))
      p.set(patientSeat.x, 0, front + stand * sit)
    } else {
      path.getPointAt(distance / length, p)
      path.getPointAt(Math.min(1, (distance + .13) / length), this.ahead)
      path.getPointAt(Math.max(0, (distance - .13) / length), this.behind)
      yaw = Math.atan2(this.ahead.x - this.behind.x, this.ahead.z - this.behind.z) + (this.exiting ? Math.PI : 0)
    }
    const footZ = p.z - sit * .41
    if (doctor && (Math.hypot(p.x - doctor.x, p.z - doctor.z) < .59 ||
        Math.hypot(p.x - doctor.x, footZ - doctor.z) < .52)) return false

    this.body.x = this.legs.x = p.x
    this.body.z = p.z
    this.legs.z = footZ
    this.time = time
    const walk = MathUtils.smoothstep(Math.min(distance, length - distance, Math.abs(distance - stop)), 0, .34)
    this.patient.root.position.copy(p)
    this.patient.root.rotation.y = yaw
    this.patient.pose(sit, time < rise ? .542 : .5, this.exiting ? length - distance : distance, walk, false, 0, bend * .305)
    this.luggage(sit, progress, this.exiting, bend)
    return true
  }
}
