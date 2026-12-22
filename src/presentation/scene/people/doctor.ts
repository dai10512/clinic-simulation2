import { MathUtils } from 'three'
import { white, type Model } from '../model.ts'
import { seatAngle, type Point } from '../motion.ts'
import { figure, type Figure } from './figure.ts'
import type { Examination } from './examination.ts'
import type { Arrival } from './arrival.ts'

const { clamp, smoothstep } = MathUtils
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export class Doctor {
  private person: Figure
  private distance = 0
  private stride = 0
  private turn = 0
  private typing = 0
  private up = 0
  private gaze = 0
  private breath = 0
  moving = false

  constructor(m: Model) {
    this.person = figure(m, { woman: false, older: false, hair: '#413532', shirt: white, staff: '医師' })
    this.person.root.name = '医師'
    this.person.root.visible = false
  }

  // 移動量は当たり判定の後で測る。壁に向かって押し続けても足踏みしない。
  frame(dt: number, eye: Point, up: number, yaw: number, visible: boolean, chart: boolean,
    arrival: Arrival, exam: Examination, skip: boolean) {
    const { root, pose, observe } = this.person
    const dx = eye.x - root.position.x
    const dz = eye.z - root.position.z
    const step = Math.hypot(dx, dz)
    const walking = up === 1 && this.up === 1 && step > .00001 && step <= 1.66 * dt
    const typing = Number(chart && !up)
    const facing = yaw + Math.PI
    const direction = walking ? wrap(Math.atan2(dx, dz) - facing) : 0
    const reverse = Math.abs(direction) > Math.PI * .65
    const goal = reverse ? wrap(direction + Math.PI) : direction
    const delta = wrap(goal - this.turn)
    const before = this.stride
    this.turn = skip || !up || Math.abs(delta) <= dt * 11 ? goal : wrap(this.turn + Math.sign(delta) * dt * 11)
    this.stride = clamp(this.stride + (walking ? 1 : -1) * (skip ? 1 : dt * 8), 0, 1)
    if (walking) this.distance = (this.distance + (reverse ? -step : step) + 1.04) % 1.04
    else if (!this.stride) this.distance = 0
    const change = typing - this.typing
    this.typing += clamp(change, skip ? -1 : -dt * 3, skip ? 1 : dt * 3)
    const seated = seatAngle + this.typing * (-1.135 - seatAngle)
    const angle = seated + wrap(facing + this.turn - seated) * up
    const watch = exam.observing && arrival.seated && !up && !chart
    const target = watch ? Math.atan2(arrival.body.x - eye.x, arrival.body.z - eye.z) : angle
    const gaze = clamp(wrap(target - angle), -.85, .85)
    this.gaze = skip ? gaze : this.gaze + clamp(gaze - this.gaze, -dt * 5, dt * 5)
    this.moving = this.stride !== Number(walking) || this.typing !== typing || this.turn !== goal || this.gaze !== gaze
    const changed = root.visible !== visible || (visible && (step > 0 || this.up !== up || root.rotation.y !== angle ||
      this.moving || before !== this.stride || change !== 0))
    this.up = up
    root.visible = visible
    root.position.set(eye.x, 0, eye.z)
    root.rotation.y = angle
    pose(1 - up, .5, this.distance, this.stride, false, 0, 0, 1.04)
    observe(this.gaze - .09 * this.breath, watch ? exam.action : 'none', exam.elapsed, smoothstep(this.typing, 0, 1))
    return changed
  }

  idle(amount: number) {
    this.breath = amount
    this.person.idle(amount, 0)
  }
}
