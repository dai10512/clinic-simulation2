import { MathUtils, type PerspectiveCamera } from 'three'
import type { Animation } from '../../domain/case.ts'
import type { Action } from './interaction.ts'
import { examView } from './examView.ts'
import { chair, door, move, nearDoor, riseOffset, views, type View } from './motion.ts'
import type { People } from './people/people.ts'
import type { Clinic } from './world.ts'

const clamp = MathUtils.clamp
const speed = 1.65
export type Display = {
  overhead: boolean
  roof: boolean
  sitting: boolean
  close: boolean
  open: boolean
  canClose: boolean
  target?: Action | null
}
export class Navigation {
  clinic: Clinic
  people?: People
  private following = false
  private autoClose = false
  update: (display: Display) => void
  wake = () => {}
  keys = new Set<string>()
  stickX = 0
  stickY = 0
  resetPointer = () => {}
  aim = () => {}
  target?: Action | null
  reduced = matchMedia('(prefers-reduced-motion: reduce)')
  locked = false
  overhead = false
  roof = false
  sitting = false
  private opened = false
  private close = false
  private canClose = false
  private slide = 0
  private stand = 1
  x = 0
  z = 0
  private yaw = 0
  private pitch = 0
  private map = { x: -.1, z: .53, angle: -.13, tilt: 1.19, zoom: 1 }

  constructor(clinic: Clinic, update: (display: Display) => void) {
    this.clinic = clinic
    this.update = update
  }

  setWake(wake: () => void) {
    this.wake = wake
  }

  private notify() {
    this.update({
      overhead: this.overhead, roof: this.roof, sitting: this.sitting,
      close: this.close, open: this.opened, canClose: this.canClose, target: this.target,
    })
    this.wake()
  }

  get canAim() {
    return !this.overhead && !this.locked && !(this.following && this.people?.arrival.entering) && !this.people?.exam.focusing
  }

  get doorAction() {
    return !this.opened ? 'ドアを開ける' : this.canClose ? 'ドアを閉める' : null
  }

  indicate(target?: Action | null) {
    if (target === this.target) return
    this.target = target
    this.notify()
  }

  setLocked(locked: boolean) {
    this.locked = locked
    if (locked) this.cancel()
  }

  cancel() {
    this.keys.clear()
    this.stickX = this.stickY = 0
    this.resetPointer()
  }

  start(reception: boolean, returning: boolean) {
    this.visit(reception ? '受付' : '医師席')
    const arrival = this.people?.arrival
    if (reception) arrival?.reset(true)
    else if (arrival) {
      arrival.called = true
      if (returning || this.reduced.matches) arrival.advance(0, this, true)
      this.following = arrival.entering
    }
  }

  play(action: Animation, kind?: 'answer' | 'finding') {
    if (!this.people) return
    const { arrival, exam } = this.people
    if (kind === 'finding') {
      if (this.overhead || !this.sitting) this.visit('医師席')
      else this.cancel()
    }
    // 入室中の選択はその場で着席カットへ切り替え、字幕と動きをそろえる。
    if (kind && arrival.entering) this.people.seatPatient()
    exam.play(action, kind)
    this.wake()
  }

  private manual() {
    this.following = false
    if (this.people) this.people.exam.focusing = false
  }

  visit(view: View | '全体') {
    this.cancel()
    this.manual()
    if (view === '全体') {
      this.overhead = true
      this.roof = false
      this.map = { x: -.1, z: .53, angle: -.13, tilt: 1.19, zoom: 1 }
    } else {
      this.overhead = false
      const [x, z, yaw, pitch] = views[view]
      this.x = x
      this.z = z
      this.yaw = yaw
      this.pitch = pitch
      this.sitting = view === '医師席'
      this.stand = this.sitting ? 0 : 1
    }
    this.notify()
  }

  firstPerson() {
    this.manual()
    this.cancel()
    this.overhead = false
    this.notify()
  }

  toggleRoof() {
    this.manual()
    this.roof = !this.roof
    this.notify()
  }

  toggleSeat() {
    this.manual()
    if (this.sitting) {
      this.sitting = false
      this.x = chair.x + riseOffset
      this.z = chair.z
      this.notify()
    } else {
      const near = Math.hypot(this.x - chair.x, this.z - chair.z) < 1.25
      this.visit('医師席')
      if (near) this.stand = 1
    }
  }

  toggleDoor() {
    if (this.opened && !this.canClose) return
    this.opened = !this.opened
    this.notify()
  }

  walk(x: number, y: number) {
    this.stickX = x
    this.stickY = y
    this.wake()
  }

  rotate(dx: number, dy: number) {
    this.manual()
    if (this.overhead) {
      this.map.angle -= dx * .008
      this.map.tilt = clamp(this.map.tilt + dy * .007, .38, 1.56)
    } else {
      this.yaw -= dx * .005
      this.pitch = clamp(this.pitch - dy * .005, -1.34, 1.21)
    }
    this.wake()
  }

  pan(dx: number, dy: number, width: number) {
    this.manual()
    const map = this.map
    const s = Math.sin(map.angle)
    const c = Math.cos(map.angle)
    const scale = 27 * map.zoom / width
    map.x = clamp(map.x - scale * (dx * c + dy * s), -12, 12)
    map.z = clamp(map.z - scale * (dy * c - dx * s), -10, 19)
    this.wake()
  }

  zoom(factor: number) {
    this.manual()
    this.map.zoom = clamp(this.map.zoom * factor, .29, 1.92)
    this.wake()
  }

  private overview(camera: PerspectiveCamera) {
    const { x, z, tilt, angle, zoom } = this.map
    const distance = Math.max(18, 26 / camera.aspect) * zoom
    const flat = Math.cos(tilt) * distance
    camera.position.set(x + flat * Math.sin(angle), 1 + distance * Math.sin(tilt), z + flat * Math.cos(angle))
    camera.lookAt(x, 1, z)
  }

  private axis(a: string, b: string) {
    return Number(this.keys.has(a) || this.keys.has(b))
  }

  private advance(time: number, camera: PerspectiveCamera) {
    const right = this.stickX + this.axis('KeyD', 'ArrowRight') - this.axis('KeyA', 'ArrowLeft')
    const back = this.stickY + this.axis('KeyS', 'ArrowDown') - this.axis('KeyW', 'ArrowUp')
    if (right || back) {
      this.manual()
      if (this.sitting) this.toggleSeat()
      if (this.stand >= 1) {
        const length = speed * time / Math.max(1, Math.hypot(right, back))
        const s = Math.sin(this.yaw)
        const c = Math.cos(this.yaw)
        move(this.clinic.model.blocks, this, (right * c + back * s) * length, (back * c - right * s) * length)
        if (!this.opened && nearDoor(this, .37)) this.toggleDoor()
      }
      this.wake()
    }
    const target = Number(!this.sitting)
    if (this.stand !== target) {
      this.stand = this.reduced.matches ? target : MathUtils.damp(this.stand, target, 8, time)
      if (Math.abs(this.stand - target) < .01) this.stand = target
      this.wake()
    }
    const up = MathUtils.smoothstep(this.stand, 0, 1)
    const x = this.stand < 1 ? chair.x + up * riseOffset : this.x
    camera.position.set(x, 1.21 + up * .39, this.z)
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
  }

  private doorway() {
    const arrival = this.people?.arrival
    const close = nearDoor(this, 1.64)
    const canClose = !nearDoor(this, .34) && !arrival?.atDoor
    if (arrival?.atDoor) {
      this.autoClose = true
      if (!this.opened) this.toggleDoor()
    } else if (this.autoClose && canClose) {
      this.autoClose = false
      if (this.opened) {
        this.opened = false
        this.notify()
      }
    }
    if (close !== this.close || canClose !== this.canClose) {
      this.close = close
      this.canClose = canClose
      this.notify()
    }
  }

  frame(camera: PerspectiveCamera, dt: number) {
    const time = Math.min(.07, dt)
    const model = this.clinic.model
    const roof = model.roof.visible
    const seat = model.seat.visible
    const slide = this.slide
    const people = this.people
    const focus = people?.exam.focusing && people.arrival.seated && !people.arrival.exiting
    model.roof.visible = focus || !this.overhead || this.roof
    model.seat.visible = this.overhead || (this.stand === 1 && !this.sitting)
    // 医師席の右に机、正面に患者の椅子が入る水平画角を保つ。
    let fov = this.overhead ? 44 : clamp(2 * Math.atan((this.sitting ? 1.36 : 1.07) / camera.aspect) * 180 / Math.PI, 57, 88)
    if (this.overhead) this.overview(camera)
    else this.advance(time, camera)
    const changed = people?.frame(time, this, this.reduced.matches, this.overhead && !focus, this.sitting, this.yaw)
    if (people) {
      const { arrival, exam } = people
      if (arrival.exiting || (this.following && arrival.entering)) arrival.follow(camera)
      else if (focus) fov = examView(camera, people)
      if (people.breathing || exam.resting || (changed && (arrival.entering || exam.playing || (arrival.exiting && !arrival.gone)))) this.wake()
    }
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    this.doorway()
    const target = Number(this.opened)
    if (this.slide !== target) {
      this.slide = this.reduced.matches ? target : this.slide + clamp(target - this.slide, -time * 2.4, time * 2.4)
      model.panel.position.x = this.slide * door.w
      this.clinic.panel.x = door.x + model.panel.position.x
      this.wake()
    }
    people?.guide(this.slide)
    const occupied = model.occupied.visible
    model.occupied.visible = !!people?.arrival.inside
    return !!changed || occupied !== model.occupied.visible || roof !== model.roof.visible || seat !== model.seat.visible || slide !== this.slide
  }
}
