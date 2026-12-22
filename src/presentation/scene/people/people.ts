import { people } from '../palette.ts'
import { MathUtils } from 'three'
import type { CaseData } from '../../../domain/case.ts'
import { type Model, teal, white } from '../model.ts'
import { benches, door, seatAngle, type Point } from '../motion.ts'
import { Examination } from './examination.ts'
import { Arrival } from './arrival.ts'
import type { Appearance } from './face.ts'
import { figure, type Figure } from './figure.ts'

function appearance({ age, sex }: CaseData['patient']): Appearance {
  const older = age >= 60
  const woman = sex === '女性'
  return {
    older, woman,
    hair: older ? people.grey : woman ? people.brown : people.dark,
    shirt: older ? people.blue : woman ? people.rose : people.green,
  }
}

// 同じタイミングで全員が動かないよう、呼吸の開始を少しずつずらす。
function breath(time: number, delay: number) {
  const phase = MathUtils.clamp((time - delay) / 1.26, 0, 1)
  return Math.sin(phase * Math.PI) ** 2
}

export class People {
  arrival: Arrival
  exam: Examination
  private doctor: Figure
  private nurse: Figure
  private clerk: Figure
  private visitors: Figure[] = []
  private standing: Figure
  private patient: Figure
  private remaining = 0

  constructor(m: Model, data: CaseData, cases: CaseData[]) {
    const staff = { woman: true, older: false, hair: '#413532', shirt: teal }
    function place(look: Appearance, x: number, z: number, angle: number, seated = false) {
      const person = figure(m, look)
      person.root.position.set(x, 0, z)
      person.root.rotation.y = angle
      if (seated) person.pose(1, .542)
      m.block(x, seated ? z - .38 : z, .52, seated ? .49 : .39, false)
      return person
    }
    this.clerk = place({ ...staff, staff: '受付' }, -5.42, -2.106, .759)
    this.clerk.typeKeys(0)
    this.nurse = place({ ...staff, staff: '看護師', shirt: people.uniform }, door.x + .99, door.z + .45, -1.33)
    this.doctor = figure(m, { ...staff, staff: '医師', woman: false, shirt: white })
    this.doctor.root.visible = false
    const visitors = cases.filter(c => c.id !== data.id)
    for (const [i, visitor] of visitors.slice(0, 3).entries()) {
      this.visitors.push(place(appearance(visitor.patient), benches.x + (i - 1.5) * benches.spacing,
        i === 0 ? benches.front : benches.back, Math.PI, true))
    }
    this.standing = place({ woman: false, hair: '#564139', shirt: people.ochre, older: false },
      -7.65, 3.26, 2.45)
    this.patient = figure(m, appearance(data.patient))
    this.patient.root.name = '患者'
    const motions = new Set(data.exams.map(item => item.animation))
    this.arrival = new Arrival(m, this.patient, motions.has('gait_shuffling'))
    this.exam = new Examination(m, this.patient, this.arrival, motions.has('rest_tremor'))
    m.blocks.push(this.arrival.body, this.arrival.legs)
  }

  seatPatient() {
    this.nurse.call(0)
    this.arrival.seat()
  }

  // 開いた戸の引き手に合わせて左腕を伸ばす。
  guide(slide: number) {
    const { nurse, arrival } = this
    const amount = MathUtils.smootherstep(slide, 0, 1)
    nurse.root.rotation.y = MathUtils.lerp(-1.33, -Math.PI, amount)
    if (arrival.calling) nurse.call(arrival.signal)
    else nurse.holdDoor(amount)
    nurse.idle(0, .62 * amount)
  }

  // 数秒おきに小さく息をつき、首を動かす。姿勢が戻ったら再描画を休む。
  breathe() {
    this.remaining = 2.16
  }

  frame(dt: number, player: Point, skip: boolean, overhead: boolean, sitting: boolean, yaw: number) {
    const { doctor, arrival, patient } = this
    const moved = arrival.advance(dt, player, skip)
    const acting = this.exam.frame(dt, player)
    const wasVisible = doctor.root.visible
    doctor.root.visible = overhead
    if (overhead) {
      doctor.root.position.set(player.x, 0, player.z)
      doctor.root.rotation.y = sitting ? seatAngle : yaw + Math.PI
      doctor.pose(Number(sitting))
    }
    if (this.remaining > 0) {
      this.remaining = skip ? 0 : Math.max(0, this.remaining - dt)
      const time = 2.16 - this.remaining
      this.clerk.typeKeys(time)
      // ベンチから時計や入口に目を向け、立っている人は片足に重心を移す。
      for (let i = 0; i < this.visitors.length; i++) {
        const amount = breath(time, (i * .36) % .9)
        this.visitors[i].idle(amount, (i % 2 ? -.42 : -.21) * amount)
        this.visitors[i].wait(amount, true)
      }
      const shift = breath(time, .89)
      this.standing.wait(shift, false)
      this.standing.idle(shift, -.44 * shift)
      const inhale = breath(time, .18)
      if (!this.exam.observing) patient.idle(inhale, .055 * inhale)
      doctor.idle(inhale, -.09 * inhale)
    }
    return moved || acting || wasVisible !== overhead
  }

  get breathing() { return this.remaining > 0 }
}
