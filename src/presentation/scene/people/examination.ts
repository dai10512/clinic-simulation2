import { MathUtils } from 'three'
import type { Animation } from '../../../domain/case.ts'
import type { Model } from '../model.ts'
import { aisle, front, seatAngle, patientSeat, type Point } from '../motion.ts'
import type { Arrival } from './arrival.ts'
import type { Figure } from './figure.ts'
import { reflex, reflexDuration } from './reflex.ts'

const { x: seatX, z: seatZ } = patientSeat
const { near, far } = aisle
const half = Math.PI / 2
const faceDuration = 4.8

// 椅子の前で立ち、机と診察台の間を往復する。途中で選び直しても現在地から向きを変える。
export class Examination {
  private patient: Figure
  private arrival: Arrival
  private tap: ReturnType<typeof reflex>
  private hasRestTremor: boolean
  private tremorTime = 0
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
  interviewing = false

  constructor(m: Model, patient: Figure, arrival: Arrival, hasRestTremor: boolean) {
    this.patient = patient
    this.arrival = arrival
    this.hasRestTremor = hasRestTremor
    this.tap = reflex(m, patient)
  }

  sit() {
    this.walking = false
    this.rise = this.lean = 0
    this.arrival.seat()
  }

  play(action: Animation, kind?: 'answer' | 'finding') {
    this.action = action
    this.time = 0
    this.answering = kind === 'answer'
    this.walking = action === 'gait_normal' || action === 'gait_shuffling'
    this.focusing = this.observing = kind === 'finding'
    this.active = true
    this.tap(null)
    if (kind === 'finding' && !this.walking && this.rise > 0) {
      // 次の診察は着席した構図からすぐに始める。
      this.sit()
    }
    const x = this.arrival.body.x
    this.target = x > (near + far) / 2 ? near : far
    if (this.walking) this.distance = 0
    if (this.arrival.seated) {
      this.patient.idle(0, 0)
      if (!this.rise) this.patient.react('none', 0, false, 0)
    }
  }

  get elapsed() { return this.time }
  get onFoot() { return this.walking || this.rise > 0 }
  get playing() { return this.active && this.arrival.seated && !this.arrival.exiting }
  get resting() {
    return this.interviewing && this.hasRestTremor && this.action === 'none' && !this.onFoot &&
      this.arrival.seated && !this.arrival.paused && !this.arrival.exiting
  }

  frame(dt: number, player: Point) {
    if ((!this.playing && !this.resting) || this.arrival.paused) return false
    if (this.onFoot) return this.step(dt, player)
    this.time += dt
    const face = this.action.startsWith('face_')
    const expression = face ? MathUtils.smoothstep(this.time, 0, .42) *
      (.83 + .17 * Math.sin(2.8 * this.time)) * (1 - MathUtils.smoothstep(this.time, 4.25, faceDuration)) : 0
    this.patient.react(this.action, this.time, this.answering, expression)
    if (this.resting) {
      this.tremorTime = (this.tremorTime + dt) % 1
      this.patient.restingTremor(this.tremorTime)
    }
    if (this.action === 'none') this.active = this.answering && this.time < 1.8
    if (face) this.active = this.time < faceDuration
    if (this.action === 'reflex_normal') {
      this.tap(this.time)
      this.active = this.time < reflexDuration
    }
    return true
  }

  private step(dt: number, player: Point) {
    const { body, legs } = this.arrival
    const { root } = this.patient
    const goal = this.walking ? this.target : front.x
    const delta = goal - body.x
    const direction = Math.sign(delta)
    const yaw = root.rotation.y
    const facing = direction ? (2 - direction) * half : Math.PI + seatAngle
    const turn = this.rise === 1 ? facing - yaw : 0
    let x = body.x
    let up = this.rise
    let stride = 0
    let angle = yaw
    const shuffle = this.walking && this.action === 'gait_shuffling' && up === 1
    if (up < 1) up = MathUtils.clamp(up + (this.walking ? dt : -dt) / .86, 0, 1)
    else if (turn) angle += MathUtils.clamp(turn, -5 * dt, 5 * dt)
    else if (direction) {
      const speed = shuffle ? .44 : 1.1
      x = Math.abs(delta) <= speed * dt ? goal : x + direction * speed * dt
      stride = MathUtils.smoothstep(Math.min(this.distance + Math.abs(x - body.x), Math.abs(goal - x)), 0, shuffle ? .08 : .25)
    } else if (!this.walking) up = Math.max(0, up - dt / .86)

    const sit = 1 - MathUtils.smootherstep(up, 0, 1)
    if (sit > 0 || this.rise < 1) x = MathUtils.lerp(front.x, seatX, sit)
    const z = MathUtils.lerp(front.z, seatZ, sit)
    if (Math.hypot(player.x - x, player.z - z) < .59) return false
    if (angle !== yaw || up < 1) this.distance = 0
    this.distance += Math.abs(x - body.x)
    this.rise = up
    body.x = x
    legs.x = x - sit * .41 * Math.sin(seatAngle)
    body.z = z
    legs.z = z - sit * .41 * Math.cos(seatAngle)
    root.position.set(x, 0, z)
    root.rotation.y = angle
    this.lean = MathUtils.clamp(this.lean + (shuffle ? 1 : -1) * dt * 3, 0, 1)
    this.patient.pose(sit, .5, this.distance, stride, shuffle, this.lean)
    if (this.walking && x === goal) this.target = goal === far ? near : far
    return true
  }
}
