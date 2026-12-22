import { Group, MathUtils } from 'three'
import { half, type Model } from '../model.ts'
import type { Figure } from './figure.ts'

const interval = 1.24
const contact = .21
const recoil = .49
export const reflexDuration = 4 * interval

export function reflex(m: Model, patient: Figure) {
  const hammer = new Group()
  hammer.name = '打腱器'
  patient.root.add(hammer)
  m.part(hammer, () => {
    m.rod(0, -.126, 0, .023, .252, '#66777b')
    m.rod(0, -.172, 0, .031, .148, '#41565d')
    m.rod(0, 0, 0, .068, .107, '#43575d', half)
    m.rod(0, 0, 0, .07, .042, '#87999b', half)
  })
  hammer.visible = false

  // 打つ直前から見せ、接触のあとに下腿を前へ振り出す。左右に同じ動きを使う。
  return (time: number | null) => {
    const phase = (time ?? 0) % interval
    hammer.visible = time !== null && time < reflexDuration && phase < .83
    if (!hammer.visible || time === null) return
    const side = Math.floor(time / interval) % 2 === 0 ? 0 : 1
    const knee = patient.knees[side]
    const hit = MathUtils.smoothstep(phase, 0, contact) * (1 - MathUtils.smoothstep(phase, contact, .45))
    knee.getWorldPosition(hammer.position)
    patient.root.worldToLocal(hammer.position)
    hammer.position.y -= .105 + .045 * (1 - hit)
    hammer.position.z += .122 + .244 * (1 - hit)
    hammer.rotation.set(-.42 * (1 - hit), 0, side === 0 ? -1.04 : 1.04)
    const bounce = MathUtils.clamp((phase - contact) / recoil, 0, 1)
    knee.rotation.x -= .58 * Math.sin(Math.PI * bounce) ** 2
  }
}
