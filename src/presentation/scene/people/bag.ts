import { Group, MathUtils, Vector3 } from 'three'
import { half, ink, type Model } from '../model.ts'
import { basket } from '../motion.ts'
import type { Figure } from './figure.ts'

const rest = new Vector3(basket.x, .452, basket.z)
// 座った人の左足の外側。持ち手の高さ（かばんの底が床に着く）。
const beside = new Vector3(.27, .362, .3)
const floor = new Vector3()
const hand = new Vector3()

// 持ち手を原点にし、手を離したらかごの底に置いたままにする。
export function bag(m: Model, patient: Figure) {
  const tote = new Group()
  m.main.add(tote)
  m.part(tote, () => {
    m.soft(0, -.237, 0, .134, .242, .286, '#a55d36', .025)
    m.box(0, -.128, 0, .136, .021, .283, '#713f30')
    for (const s of [-1, 1]) {
      m.rod(0, -.07, s * .069, .016, .149, ink, -s * .23)
      m.box(s * .067, -.224, 0, .008, .143, .182, '#bc7449')
      m.box(s * .074, -.174, 0, .009, .019, .054, '#e7b972')
    }
    m.rod(0, 0, 0, .021, .116, ink, half)
  })
  // 待合では足元の床に置き、立ち上がる間（pick が 0→1）に手へ持ち上げる。
  const move = (sit: number, progress: number, exiting: boolean, bend: number, pick = 1) => {
    tote.visible = patient.root.visible
    const held = progress < .5
    if (held && pick < 1) {
      patient.root.updateMatrixWorld()
      patient.root.localToWorld(floor.copy(beside))
      if (pick > 0) {
        patient.carry(hand, sit, bend, exiting)
        floor.lerp(hand, MathUtils.smootherstep(pick, 0, 1))
      }
      tote.position.copy(floor)
      tote.rotation.y = patient.root.rotation.y
      return
    }
    if (held || bend > 0) patient.carry(tote.position, sit, bend, exiting)
    if (!held) {
      tote.position.copy(rest)
      tote.rotation.y = half
    } else {
      tote.position.lerp(rest, MathUtils.smoothstep(bend, .74, 1))
      tote.rotation.y = patient.root.rotation.y
    }
  }
  return { tote, move }
}
