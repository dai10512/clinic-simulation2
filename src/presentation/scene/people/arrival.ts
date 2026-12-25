import { CatmullRomCurve3, MathUtils, type PerspectiveCamera, Vector3 } from 'three'
import { basket, benches, chair, door, front, hall, stand, patientSeat, seatAngle, views, type Point } from '../motion.ts'
import type { Model } from '../model.ts'
import { bag } from './bag.ts'
import type { Figure } from './figure.ts'

const benchX = benches.x + 1.5 * benches.spacing
const seatedYaw = Math.PI + seatAngle
// 前のベンチの席から、ほかの人の足元を避けて抜け、廊下は看護師の前、戸口は片側を空けて通る。
// 後ろのベンチの人は、前のベンチの右端を回ってから同じ道に入る。
const route = (bench: number, row: number) => new CatmullRomCurve3([
  ...(row === benches.front
    ? [[bench, row - stand], ...(bench < benchX - .1 ? [[bench + .3, row - .94]] : []), [benchX + .1, row - .9]]
    : [[bench, row - stand], ...(bench < benchX - .1 ? [[bench + .3, row - .94]] : []), [-5.75, row - .94], [-5.68, benches.front]]),
  [-5.9, -.2],
  [-4.9, 0], [-3.95, .5], [-3.46, 1.05], [-3.4, 1.72],
  [-3.06, 1.97], [-2.5, 2], [.26, 1.95], [.79, 1.66],
  [1.07, 1.12], [.78, .6], [.4, .05], [.25, -.6], [0, -1.3],
  [-.53, front.z], [basket.x, front.z], [front.x, front.z],
].map(([x, z]) => new Vector3(x, 0, z)))
const callTime = 1.15
const rise = callTime + 1.03
const duration = 1.28

function timing(speed: number, length: number) {
  const stop = length - (basket.x - front.x)
  const turn = rise + length / speed + duration
  const lower = turn + .65
  return { speed, stop, drop: rise + stop / speed, turn, lower, end: lower + 1.06 }
}

export class Arrival {
  private time = 0
  private next = new Vector3()
  private ahead = new Vector3()
  private behind = new Vector3()
  private patient: Figure
  private shuffledEntry: boolean
  private luggage: ReturnType<typeof bag>
  private path: CatmullRomCurve3
  private length: number
  private regular: ReturnType<typeof timing>
  private shuffling: ReturnType<typeof timing>
  private bench: number
  private row: number
  body: Point & { w: number; d: number }
  legs: Point & { w: number; d: number }
  exiting = false
  called = false
  paused = false

  // slot はベンチの席。0 が左端（-x）、3 が廊下に近い右端。row は前か後ろのベンチの z。
  constructor(m: Model, patient: Figure, shuffledEntry: boolean, slot: number, row: number = benches.front) {
    this.bench = benches.x + (slot - 1.5) * benches.spacing
    this.row = row
    this.body = { x: this.bench, z: row, w: .52, d: .35 }
    this.legs = { x: this.bench, z: row - .41, w: .35, d: .41 }
    this.path = route(this.bench, row)
    this.path.arcLengthDivisions = 1000
    this.length = this.path.getLength()
    this.regular = timing(1.46, this.length)
    this.shuffling = timing(1.17, this.length)
    this.patient = patient
    this.shuffledEntry = shuffledEntry
    this.luggage = bag(m, patient)
    this.set(0)
  }

  get calling() { return this.entering && this.time < callTime }
  get signal() { return this.calling ? Math.sin(Math.PI * this.time / callTime) : 0 }
  get gone() { return this.exiting && this.body.z >= door.z + .62 }
  private get timing() { return this.shuffledEntry && !this.exiting ? this.shuffling : this.regular }
  get seated() { return this.time === this.timing.end }
  get entering() { return this.called && !this.seated && !this.exiting }
  get inside() { return this.body.x > hall.west && this.body.z < door.z }
  get atDoor() { return this.body.x > door.x - 1.05 && this.body.z > door.z - (this.exiting ? 1.45 : .53) }

  // 呼ばれる人だけ「患者」と名付け、待っている人と区別する。
  name(chosen: boolean) {
    this.patient.root.name = chosen ? '患者' : '待合の患者'
    this.luggage.tote.name = chosen ? '患者の手荷物' : '待合の手荷物'
  }

  // 答え合わせでは患者と荷物を隠し、再挑戦の受付で待合に戻す。
  reset(visible: boolean) {
    this.called = this.exiting = this.paused = false
    this.patient.root.visible = visible
    this.set(0)
  }

  leave() {
    this.exiting = true
    this.seat()
  }

  seat() { return this.set(this.timing.end) }

  advance(dt: number, doctor: Point, skip: boolean) {
    if (this.exiting && !this.gone) return this.set(this.time - dt * 1.83)
    if (!this.entering || this.paused) return false
    return skip ? this.seat() : this.set(Math.min(this.timing.end, this.time + dt), doctor)
  }

  // 入室は看護師、待合、廊下、医師席の順。退室は横から立ち姿を見せて戸口へ追う。
  follow(camera: PerspectiveCamera, shoulder: boolean) {
    const { x, z } = this.body
    const { drop, lower, end } = this.timing
    if (this.time >= drop - .45 && this.time < drop + duration + .35) {
      // ついたての内側から、手元とかごを横に見る。
      camera.position.set(-.068, 1.22, -.786)
      camera.lookAt(basket.x, .84, front.z + .26)
    } else if (this.calling) {
      camera.position.set(door.x - .875, 1.51, door.z + 1.345)
      camera.lookAt(door.x + .99, 1.31, door.z + .45)
    } else if (x < -3.7) {
      camera.position.set(-3.117, 1.52, -.7)
      camera.lookAt(x, 1.02, z)
    } else if (x < -2.93) {
      camera.position.set(-3.4, 1.56, 3.5)
      camera.lookAt(x, 1.02, z)
    } else if (x < door.x - 1.09 && z > door.z) {
      camera.position.set(door.x + .541, 1.53, door.z + 1.326)
      camera.lookAt(x, 1.02, z)
    } else if (z > door.z - .65) {
      camera.position.set(-1.2, 1.49, 2.5)
      camera.lookAt(x, 1.102, Math.max(door.z, z))
    } else if (shoulder) {
      return false
    } else if (this.exiting) {
      camera.position.set(-.63, 1.49, -3.4)
      camera.lookAt(x, 1, z)
    } else {
      const sit = MathUtils.smootherstep(this.time, lower, end)
      camera.position.set(chair.x, 1.21, chair.z - .36 * (1 - sit))
      const yaw = Math.PI + Math.atan2(x - chair.x, z - camera.position.z)
      camera.rotation.set(MathUtils.lerp(-.155, views.医師席[3], sit),
        MathUtils.lerp(yaw, views.医師席[2], sit), 0, 'YXZ')
    }
    return true
  }

  private set(time: number, doctor?: Point) {
    const { path, length } = this
    const { speed, stop, drop, turn, lower, end } = this.timing
    const p = this.next
    const progress = MathUtils.clamp((time - drop) / duration, 0, 1)
    const bend = MathUtils.smootherstep(1 - Math.abs(2 * progress - 1), 0, 1)
    const distance = MathUtils.clamp((time - rise - progress * duration) * speed, 0, length)
    let yaw: number
    let sit = 0
    if (time < rise) {
      sit = 1 - MathUtils.smootherstep(time, callTime, rise)
      yaw = Math.PI
      p.set(this.bench, 0, this.row - stand * (1 - sit))
    } else if (time >= turn) {
      sit = MathUtils.smootherstep(time, lower, end)
      const from = (this.exiting ? 1 : 3) * Math.PI / 2
      yaw = MathUtils.lerp(from, seatedYaw, MathUtils.smoothstep(time, turn, lower))
      p.set(MathUtils.lerp(front.x, patientSeat.x, sit), 0, MathUtils.lerp(front.z, patientSeat.z, sit))
    } else {
      path.getPointAt(distance / length, p)
      path.getPointAt(Math.min(1, (distance + .13) / length), this.ahead)
      path.getPointAt(Math.max(0, (distance - .13) / length), this.behind)
      yaw = Math.atan2(this.ahead.x - this.behind.x, this.ahead.z - this.behind.z) + (this.exiting ? Math.PI : 0)
    }
    const footX = p.x + Math.sin(yaw) * sit * .41
    const footZ = p.z + Math.cos(yaw) * sit * .41
    if (doctor && (Math.hypot(p.x - doctor.x, p.z - doctor.z) < .59 ||
        Math.hypot(footX - doctor.x, footZ - doctor.z) < .52)) return false

    this.body.x = p.x
    this.legs.x = footX
    this.body.z = p.z
    this.legs.z = footZ
    this.time = time
    const walk = MathUtils.smoothstep(Math.min(distance, length - distance, Math.abs(distance - stop)), 0, .34)
    this.patient.root.position.copy(p)
    this.patient.root.rotation.y = yaw
    const shuffle = this.timing === this.shuffling
    this.patient.pose(sit, time < rise ? .542 : .5, this.exiting ? length - distance : distance, walk,
      shuffle, shuffle ? walk : 0, bend * .305, shuffle ? .52 : 1)
    this.luggage.move(sit, progress, this.exiting, bend, time < rise && !this.exiting ? MathUtils.smoothstep(time, callTime, rise) : 1)
    return true
  }
}
