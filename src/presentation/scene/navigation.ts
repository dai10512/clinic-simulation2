import { MathUtils, type PerspectiveCamera } from 'three'
import { chair, door, move, nearDoor, views, type View } from './motion.ts'
import type { Clinic } from './world.ts'

const clamp = MathUtils.clamp
const rise = .63
const speed = 1.65
export type Display = {
  overhead: boolean
  roof: boolean
  sitting: boolean
  close: boolean
  open: boolean
  canClose: boolean
}
export class Navigation {
  clinic: Clinic
  update: (display: Display) => void
  wake = () => {}
  keys = new Set<string>()
  stickX = 0
  stickY = 0
  resetPointer = () => {}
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
  private map = { x: 0, z: .6, angle: -.22, tilt: 1.05, zoom: 1 }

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
      close: this.close, open: this.opened, canClose: this.canClose,
    })
    this.wake()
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

  visit(view: View | '全体') {
    this.cancel()
    if (view === '全体') {
      this.overhead = true
      this.roof = false
      this.map = { x: 0, z: .6, angle: -.22, tilt: 1.05, zoom: 1 }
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
    this.cancel()
    this.overhead = false
    this.notify()
  }

  toggleRoof() {
    this.roof = !this.roof
    this.notify()
  }

  toggleSeat() {
    if (this.sitting) {
      this.sitting = false
      this.x = chair.x + rise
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
    const map = this.map
    const s = Math.sin(map.angle)
    const c = Math.cos(map.angle)
    const scale = 27 * map.zoom / width
    map.x = clamp(map.x - scale * (dx * c + dy * s), -12, 12)
    map.z = clamp(map.z - scale * (dy * c - dx * s), -10, 19)
    this.wake()
  }

  zoom(factor: number) {
    this.map.zoom = clamp(this.map.zoom * factor, .29, 1.92)
    this.wake()
  }

  private overview(camera: PerspectiveCamera) {
    const { x, z, tilt, angle, zoom } = this.map
    const distance = Math.max(22, 32 / camera.aspect) * zoom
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
    const x = this.stand < 1 ? chair.x + up * rise : this.x
    camera.position.set(x, 1.21 + up * .39, this.z)
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    const close = nearDoor(this, 1.64)
    const canClose = !nearDoor(this, .34)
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
    model.roof.visible = !this.overhead || this.roof
    model.seat.visible = this.overhead || (this.stand === 1 && !this.sitting)
    // 医師席の左に机、正面に患者の椅子が入る水平画角を保つ。
    const fov = this.overhead ? 44 : clamp(2 * Math.atan(1.07 / camera.aspect) * 180 / Math.PI, 57, 84)
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    if (this.overhead) this.overview(camera)
    else this.advance(time, camera)
    const target = Number(this.opened)
    if (this.slide !== target) {
      this.slide = this.reduced.matches ? target : this.slide + clamp(target - this.slide, -time * 2.4, time * 2.4)
      model.panel.position.x = this.slide * door.w
      this.clinic.panel.x = door.x + model.panel.position.x
      this.wake()
    }
    return roof !== model.roof.visible || seat !== model.seat.visible || slide !== this.slide
  }
}
