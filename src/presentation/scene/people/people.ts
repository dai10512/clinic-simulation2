import { people } from '../palette.ts'
import { MathUtils } from 'three'
import type { CaseData } from '../../../domain/case.ts'
import { type Model, teal } from '../model.ts'
import { Doctor } from './doctor.ts'
import { benches, counterAt, door, type Point } from '../motion.ts'
import { Examination } from './examination.ts'
import { Arrival } from './arrival.ts'
import type { Appearance } from './face.ts'
import { figure, type Figure } from './figure.ts'

// 同じ年代・性別の人が並んでも見分けられるよう、何人目かで服の色を変える。
const builds = [1, .93, 1.08, .97, 1.04, .95]
const shirts = [people.blue, people.ochre, people.green, people.rose]
function appearance({ age, sex }: CaseData['patient'], index: number): Appearance {
  const older = age >= 60
  const woman = sex === '女性'
  return {
    older, woman,
    // 年配の人どうしも見分けられるよう、白髪の濃さを交互に変える。
    hair: older ? (index % 2 ? people.ashen : people.grey) : woman ? people.brown : people.dark,
    shirt: shirts[index % shirts.length],
    pose: index % 3,
    build: builds[index % builds.length],
    outfit: (index + 1) % 3,
    hairStyle: Math.floor(index / 2) % 2,
  }
}

// 同じタイミングで全員が動かないよう、呼吸の開始を少しずつずらす。
function breath(time: number, delay: number) {
  const phase = MathUtils.clamp((time - delay) / 1.26, 0, 1)
  return Math.sin(phase * Math.PI) ** 2
}

type Candidate = { id: string; figure: Figure; arrival: Arrival; exam: Examination }

// 症例の患者は全員が待合の前のベンチで待ち、選ばれた1人（chosen）が診察室に来る。
export class People {
  readonly waiting: Candidate[]
  private chosen: Candidate
  doctor: Doctor
  private nurse: Figure
  private clerk: Figure
  private standing: Figure
  private remaining = 0

  constructor(m: Model, data: CaseData, cases: CaseData[]) {
    const staff = { woman: true, older: false, hair: '#413532', shirt: teal }
    function place(look: Appearance, x: number, z: number, angle: number) {
      const person = figure(m, look)
      person.root.position.set(x, 0, z)
      person.root.rotation.y = angle
      m.block(x, z, .52, .39, false)
      m.cameraBlocks.push({ x, z, w: .49, d: .39 })
      return person
    }
    this.clerk = place({ ...staff, staff: '受付' }, counterAt.x + .54, counterAt.z - .626, .759)
    this.clerk.typeKeys(0)
    this.nurse = place({ ...staff, staff: '看護師', shirt: people.uniform }, door.x + .99, door.z + .45, -1.33)
    this.doctor = new Doctor(m)
    this.standing = place({ woman: false, hair: '#564139', shirt: people.ochre, older: false },
      -8.6, 4.2, 2.45)
    // 受付から見て左から 1・2・3・4 の順で前のベンチに座り、5 人目からは後ろのベンチの右端から座る。
    this.waiting = cases.slice(0, 2 * benches.seats).map((item, i) => {
      const back = i >= benches.seats
      const patient = figure(m, appearance(item.patient, i))
      const motions = new Set(item.exams.map(exam => exam.animation))
      const arrival = new Arrival(m, patient, motions.has('gait_shuffling'), (back ? 2 * benches.seats - 1 : benches.seats - 1) - i, back ? benches.back : benches.front)
      const exam = new Examination(m, patient, arrival, motions.has('rest_tremor'))
      m.blocks.push(arrival.body, arrival.legs)
      m.cameraBlocks.push(arrival.body)
      arrival.name(item.id === data.id)
      return { id: item.id, figure: patient, arrival, exam }
    })
    this.chosen = this.waiting.find(item => item.id === data.id) ?? this.waiting[0]
  }

  get arrival() { return this.chosen.arrival }
  get exam() { return this.chosen.exam }

  // 前の人を待合に戻してから、次に呼ぶ人を決める。id がなければ全員が待合で待つ。
  choose(id?: string) {
    const before = this.chosen
    const { interviewing } = before.exam
    before.exam.interviewing = before.exam.focusing = false
    before.exam.play('none')
    before.exam.sit()
    before.arrival.reset(true)
    before.arrival.name(false)
    this.chosen = this.waiting.find(item => item.id === id) ?? before
    const { figure, exam, arrival } = this.chosen
    figure.wait(0, true)
    figure.idle(0, 0)
    exam.interviewing = interviewing
    arrival.name(true)
  }

  seatPatient() {
    this.nurse.call(0)
    this.exam.sit()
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

  frame(dt: number, player: Point, skip: boolean) {
    const { doctor, arrival } = this
    const { figure: patient } = this.chosen
    const moved = arrival.advance(dt, player, skip)
    const acting = this.exam.frame(dt, player)
    const breathing = this.remaining > 0
    if (this.remaining > 0) {
      this.remaining = skip ? 0 : Math.max(0, this.remaining - dt)
      const time = 2.16 - this.remaining
      this.clerk.typeKeys(time)
      // ベンチから時計や入口に目を向け、立っている人は片足に重心を移す。
      for (const [i, { figure: visitor }] of this.waiting.entries()) {
        if (visitor === patient && arrival.called) continue
        const amount = breath(time, (i * .36) % .9)
        visitor.idle(amount, (i % 2 ? -.42 : -.21) * amount)
        visitor.wait(amount, true)
      }
      const shift = breath(time, .89)
      this.standing.wait(shift, false)
      this.standing.idle(shift, -.44 * shift)
      const inhale = breath(time, .18)
      if (arrival.called && !this.exam.observing) patient.idle(inhale, .055 * inhale)
      doctor.idle(inhale)
    }
    return moved || acting || breathing
  }

  get breathing() { return this.remaining > 0 }
}
