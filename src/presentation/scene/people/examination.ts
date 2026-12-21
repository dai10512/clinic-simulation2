import { MathUtils } from 'three'
import type { Animation } from '../../../domain/case.ts'
import { aisle, stand, patientSeat, type Point } from '../motion.ts'
import type { Arrival } from './arrival.ts'
import type { Figure } from './figure.ts'

const { x: seatX, z: seatZ } = patientSeat
const { near, far } = aisle
const half = Math.PI / 2

// 椅子の前で立ち、机とベッドの間を横切る。途中で選び直しても現在地から向きを変える。
export class Examination {
  private patient: Figure
  private arrival: Arrival
  private time = 0
  private distance = 0
  private rise = 0
  private lean = 0
  private target = far
  private active = false
  private answering = false
  private walking = false
  action: Animation = 'none'
  focusing = false
  observing = false

  constructor(patient: Figure, arrival: Arrival) {
    this.patient = patient
    this.arrival = arrival
  }

  play(action: Animation, kind?: 'answer' | 'finding') {
    this.action = action
    this.time = 0
    this.answering = kind === 'answer'
    this.walking = action === 'gait_normal' || action === 'gait_shuffling'
    this.focusing = this.observing = kind === 'finding'
    this.active = true
    const x = this.arrival.body.x
    this.target = x > (near + far) / 2 ? near : far
    if (this.walking) this.distance = 0
    if (this.arrival.seated) {
      this.patient.idle(0, 0)
      if (!this.rise) this.patient.react('none', 0, false)
    }
  }

  get onFoot() { return this.walking || this.rise > 0 }
  get playing() { return this.active && this.arrival.seated && !this.arrival.exiting }

  frame(dt: number, player: Point) {
    if (!this.playing || this.arrival.paused) return false
    if (this.onFoot) return this.step(dt, player)
    this.time += dt
    this.patient.react(this.action, this.time, this.answering)
    if (this.action === 'none') this.active = this.answering && this.time < 1.8
    if (this.action.startsWith('face_')) this.active = this.time < .52
    return true
  }

  private step(dt: number, player: Point) {
    const { body, legs } = this.arrival
    const { root } = this.patient
    const goal = this.walking ? this.target : seatX
    const delta = goal - body.x
    const direction = Math.sign(delta)
    const yaw = root.rotation.y
    const turn = this.rise === 1 ? (2 - direction) * half - yaw : 0
    let x = body.x
    let up = this.rise
    let stride = 0
    let angle = yaw
    const shuffle = this.walking && this.action === 'gait_shuffling' && up === 1
    if (this.walking && up < 1) up = Math.min(1, up + dt / .86)
    else if (turn) angle += MathUtils.clamp(turn, -5 * dt, 5 * dt)
    else if (direction) {
      const speed = shuffle ? .44 : 1.1
      x = Math.abs(delta) <= speed * dt ? goal : x + direction * speed * dt
      stride = MathUtils.smoothstep(Math.min(this.distance + Math.abs(x - body.x), Math.abs(goal - x)), 0, shuffle ? .08 : .25)
    } else if (!this.walking) up = Math.max(0, up - dt / .86)

    const sit = 1 - MathUtils.smootherstep(up, 0, 1)
    const z = seatZ - (1 - sit) * stand
    if (Math.hypot(player.x - x, player.z - z) < .59) return false
    if (angle !== yaw || up < 1) this.distance = 0
    this.distance += Math.abs(x - body.x)
    this.rise = up
    body.x = legs.x = x
    body.z = z
    legs.z = z - sit * .41
    root.position.set(x, 0, z)
    root.rotation.y = angle
    this.lean = MathUtils.clamp(this.lean + (shuffle ? 1 : -1) * dt * 3, 0, 1)
    this.patient.pose(sit, .5, this.distance, stride, shuffle, this.lean)
    if (this.walking && x === goal) this.target = goal === far ? near : far
    return true
  }
}
