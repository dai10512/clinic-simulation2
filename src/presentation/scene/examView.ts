import { Vector3, type PerspectiveCamera } from 'three'
import { aisle, patientSeat, seatAngle } from './motion.ts'
import type { People } from './people/people.ts'

const target = new Vector3()
const axis = new Vector3(0, 1, 0)
const pivot = new Vector3(patientSeat.x, 0, patientSeat.z)

// 診察専用の構図。医師の位置・向きは書き換えず、解除したフレームから元の視点を使う。
export function examView(camera: PerspectiveCamera, people: People) {
  const { exam } = people
  const { x, z } = patientSeat
  let height: number
  let width: number
  if (exam.onFoot) {
    const center = (aisle.near + aisle.far) / 2
    camera.position.set(center, 1.015, aisle.z - 1.42)
    target.set(center, .9, aisle.z)
    height = 2.66
    width = 2.91
  } else {
    switch (exam.action) {
      case 'face_forehead_palsy_right':
      case 'face_eyes_palsy_right':
        camera.position.set(x, 1.32, z - .7)
        target.set(x, 1.295, z)
        height = .37
        width = .39
        break
      case 'arms_forward_tremor':
      case 'arm_drift_right':
        camera.position.set(x + .57, 1.36, z - 1.33)
        target.set(x, .955, z - .34)
        height = 1.1
        width = 1.16
        break
      case 'arm_flex':
        camera.position.set(x + .59, 1.08, z - .86)
        target.set(x + .16, .953, z - .16)
        height = 1.21
        width = 1.04
        break
      case 'reflex_normal':
        camera.position.set(x + .43, .69, z - 1.36)
        target.set(x, .34, z - .47)
        height = 1.04
        width = 1.08
        break
      default:
        camera.position.set(x, 1.16, z - .95)
        target.set(x, .735, z - .31)
        height = .64
        width = .81
    }
    // 近接の構図を椅子の向きに合わせ、患側とカメラの関係を保つ。
    camera.position.sub(pivot).applyAxisAngle(axis, seatAngle).add(pivot)
    target.sub(pivot).applyAxisAngle(axis, seatAngle).add(pivot)
  }
  camera.lookAt(target)
  const distance = camera.position.distanceTo(target)
  return 2 * Math.atan(Math.max(height, width / camera.aspect) / (2 * distance)) * 180 / Math.PI
}
