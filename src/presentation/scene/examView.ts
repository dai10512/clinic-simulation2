import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { aisle, patientSeat } from './motion.ts'
import type { People } from './people/people.ts'

const target = new Vector3()

// 診察専用の構図。医師の位置・向きは書き換えず、解除したフレームから元の視点を使う。
export function examView(camera: PerspectiveCamera, people: People) {
  const { exam, arrival } = people
  const { x, z } = patientSeat
  let height: number
  let width: number
  if (exam.onFoot) {
    const center = MathUtils.clamp(arrival.body.x + .9, -.1, 1)
    camera.position.set(center, 1.07, aisle.z - 2.3)
    target.set(center, .9, aisle.z)
    height = 2.24
    width = 2.91
  } else {
    switch (exam.action) {
      case 'face_forehead_palsy_right':
      case 'face_eyes_palsy_right':
        camera.position.set(x, 1.32, z - .7)
        target.set(x, 1.295, z)
        height = .49
        width = .52
        break
      case 'arms_forward_tremor':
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
        camera.position.set(x + .97, .63, z - 1.33)
        target.set(x, .416, z - .46)
        height = 1.08
        width = 1.15
        break
      default:
        camera.position.set(x, 1.16, z - .95)
        target.set(x, .735, z - .31)
        height = .64
        width = .81
    }
  }
  camera.lookAt(target)
  const distance = camera.position.distanceTo(target)
  return 2 * Math.atan(Math.max(height, width / camera.aspect) / (2 * distance)) * 180 / Math.PI
}
