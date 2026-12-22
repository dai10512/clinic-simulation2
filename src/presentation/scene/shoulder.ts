import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { chair, type Block } from './motion.ts'

const { lerp, clamp, smoothstep } = MathUtils
// カメラの手前の面も壁から離す。始点から最初に当たる位置までの割合を求める。
function clearance(blocks: Block[], x: number, z: number, dx: number, dz: number) {
  let end = 1
  const ix = 1 / (dx || 1e-9)
  const iz = 1 / (dz || 1e-9)
  for (const block of blocks) {
    const w = block.w * .5 + .105
    const d = block.d * .5 + .105
    const bx = block.x - x
    const bz = block.z - z
    if (Math.abs(bx) > w + Math.abs(dx) || Math.abs(bz) > d + Math.abs(dz)) continue
    const x1 = (bx - w) * ix, x2 = (bx + w) * ix
    const z1 = (bz - d) * iz, z2 = (bz + d) * iz
    const start = Math.max(0, Math.min(x1, x2), Math.min(z1, z2))
    if (start < end && start <= Math.min(Math.max(x1, x2), Math.max(z1, z2))) end = start
  }
  return end
}

export class Shoulder {
  private reach = 1
  private side = 1
  private left = false

  // 視線と平行に引き、右肩の外にずらす。壁際では頭より高い位置から見下ろす。
  place(camera: PerspectiveCamera, blocks: Block[], yaw: number, pitch: number, up: number, dt: number) {
    const eye = camera.position
    const back = lerp(.78, 1.06, up) * Math.cos(pitch * .75)
    const s = Math.sin(yaw), c = Math.cos(yaw)
    // 右が狭ければ左肩へ。戸口の直前も調べ、境目で何度も切り替わらないようにする。
    const offset = lerp(.45, .47, up)
    const ox = offset * c, oz = -offset * s
    const ahead = .68 * clearance(blocks, eye.x, eye.z, -.7 * s, -.7 * c)
    const x = eye.x - ahead * s, z = eye.z - ahead * c
    const right = Math.min(clearance(blocks, eye.x, eye.z, ox, oz), clearance(blocks, x, z, ox, oz))
    const left = Math.min(clearance(blocks, eye.x, eye.z, -ox, -oz), clearance(blocks, x, z, -ox, -oz))
    if (right < .54 && left > .8) this.left = true
    else if (right > .94 || left < .5) this.left = false
    const sideLimit = this.left ? -left : right
    this.side += clamp(sideLimit - this.side, -dt * 5, dt * 5)
    const side = offset * this.side
    const dx = back * s + side * c
    const dz = back * c - side * s
    const limit = clearance(blocks, eye.x, eye.z, dx, dz)
    // 障害物側にはすぐに詰め、空間が広がったらゆっくり引く。
    this.reach = Math.min(limit, this.reach + dt * 2.8)
    const tight = 1 - smoothstep(this.reach * back, .15, .74)
    eye.x += dx * this.reach
    eye.z += dz * this.reach
    eye.y += lerp(clamp(.27 - .72 * Math.sin(pitch), .08, .53), .54 - .09 * up, tight)
    camera.rotation.set(Math.max(-1.5, pitch - .09 - tight * .21), yaw, 0, 'YXZ')
    return this.reach < limit || Math.abs(this.side - sideLimit) > .0001
  }

  reset() {
    this.left = false
    this.side = this.reach = 1
  }
}

// 診察の切り替え途中で次を選んでも、直前の構図から寄せ直す。
export class CameraMove {
  private position = new Vector3()
  private rotation = new Quaternion()
  private fov = 0
  private elapsed = 1
  private last = ''
  private fromPosition = new Vector3()
  private fromRotation = new Quaternion()
  private fromFov = 0
  private lift = false
  private leavingGait = false

  get gaitShot() { return this.last === '歩行' || (this.leavingGait && this.elapsed < 1) }

  reset() { this.last = '' }

  frame(camera: PerspectiveCamera, view: string, fov: number, dt: number, skip: boolean) {
    if (this.last !== view) {
      this.leavingGait = this.gaitShot
      this.elapsed = this.last && this.last !== '追跡' && view !== '追跡' ? 0 : 1
      this.lift = (view === '肩ごし' || this.last === '肩ごし') &&
        (camera.position.z - chair.z) * (this.position.z - chair.z) < 0
      this.fromPosition.copy(this.position)
      this.fromRotation.copy(this.rotation)
      this.fromFov = this.fov
      this.last = view
    }
    this.elapsed = skip ? 1 : Math.min(1, this.elapsed + dt / .32)
    if (this.elapsed < 1) {
      const t = 1 - MathUtils.smootherstep(this.elapsed, 0, 1)
      camera.position.lerp(this.fromPosition, t)
      // 医師の背後から診察へ寄るときは、頭を越える弧を描く。
      if (this.lift) {
        const arc = Math.sin(t * Math.PI)
        camera.position.y += .54 * arc
        camera.position.x += .27 * arc
      }
      camera.quaternion.slerp(this.fromRotation, t)
      fov = lerp(fov, this.fromFov, t)
    }
    this.position.copy(camera.position)
    this.rotation.copy(camera.quaternion)
    this.fov = fov
    if (camera.fov !== fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    return this.elapsed < 1
  }
}
