import { people } from '../palette.ts'
import { Group } from 'three'
import type { Animation } from '../../../domain/case.ts'
import { ink, type Model, white } from '../model.ts'

export type Appearance = {
  woman: boolean
  older: boolean
  hair: string
  shirt: string
  staff?: '受付' | '看護師' | '医師'
}

export const { skin } = people
const { blush, lip } = people
const iris = '#5a3d2c'
const lid = '#d9a690'

// 顔の正面は +z。本人の右は -x。
export function face(m: Model, head: Group, { hair, woman, older, staff }: Appearance) {
  m.contour([
    [0, -.139], [.047, -.132], [.087, -.107], [.115, -.063], [.126, -.013],
    [.128, .053], [.117, .092], [.084, .128], [0, .15],
  ], .94, skin)
  for (const s of [-1, 1]) {
    m.ball(s * .125, -.019, .001, .041, .069, .044, skin)
    m.ball(s * .136, -.019, .015, .019, .038, .018, blush)
    if (woman && !staff) m.ball(s * .13, -.048, .022, .017, .018, .017, '#fff4cc')
    m.ball(s * .075, -.043, .088, .039, .016, .009, '#e5a595', s * .68)
    if (older) {
      m.glasses(s * .05, -.007, .129, ink)
      m.rod(s * .101, -.001, .065, .006, .134, ink, Math.PI / 2, -.22 * s)
    }
  }
  if (older) m.ball(0, -.002, .13, .036, .007, .007, ink)
  m.ball(0, -.033, .112, .027, .029, .026, people.nose)
  // 後頭部、分け目、こめかみ。職員は髪をまとめる。
  m.ball(0, .042, -.038, .284, .267, .254, hair)
  m.ball(0, .112, -.003, .266, .116, .232, hair)
  for (const s of [-1, 1]) {
    m.ball(s * .115, .057, .02, .056, .145, .117, hair, s * .13, s * .15)
    if (older) m.ball(s * .123, .036, .04, .034, .112, .061, '#cfcecb', s * .29, s * .12)
  }
  if (woman && !staff) {
    m.ball(0, -.024, -.067, .302, .35, .205, hair)
    for (const s of [-1, 1]) m.ball(s * .128, -.024, -.027, .062, .301, .156, hair, 0, s * .09)
  }
  if (woman && staff) m.ball(0, .076, -.161, .16, .151, .136, hair)
  m.ball(-.043, older ? .124 : .119, .079, .205, .085, .099, hair, -.31, older ? .21 : .39)
  m.ball(.082, .114, .056, .124, .084, .125, hair, .36, -.67)

  function feature(x: number, y: number, z: number, build: () => void) {
    const part = new Group()
    part.position.set(x, y, z)
    head.add(part)
    m.part(part, build)
    return part
  }
  function side(s: number) {
    // 白目・虹彩・瞳・光・上まぶたの線で、点ではなく目に見せる。
    const eye = feature(s * .045, -.006, .109, () => {
      m.ball(0, 0, 0, .032, .022, .011, '#f6f1ea', s * .35)
      m.ball(-s * .001, -.0005, .0038, .0185, .0195, .007, iris, s * .35)
      m.ball(-s * .001, -.0005, .0062, .0095, .0105, .005, '#17110f', s * .35)
      m.ball(-.004, .0045, .0082, .0048, .0052, .003, white)
      m.ball(.0035, -.004, .0078, .0024, .0026, .002, white)
      m.ball(0, .0085, .0035, .036, .0062, .009, '#2e2322', s * .35, -s * .1)
      m.ball(s * .0155, .0072, .002, .009, .0042, .007, '#2e2322', s * .35, -s * .55)
      m.ball(0, .0125, .001, .034, .0035, .007, lid, s * .35, -s * .08)
    })
    const brow = feature(s * .047, .035, .113, () => {
      m.ball(0, 0, 0, .049, .0085, .009, older ? '#71645b' : hair, s * .37, -.11 * s)
      m.ball(s * .016, -.0015, -.001, .022, .007, .008, older ? '#71645b' : hair, s * .37, -.26 * s)
    })
    const corner = feature(s * .015, -.078, .1, () => {
      m.ball(s * .007, 0, -.002, .022, .007, .007, lip, s * .18)
    })
    eye.name = (s < 0 ? '右' : '左') + 'の目'
    brow.name = (s < 0 ? '右' : '左') + 'の眉'
    return (lift: number, close: number, drop: number) => {
      brow.position.y = .035 + .018 * lift
      brow.rotation.z = s * .19 * lift
      eye.scale.set(1 + .46 * close, 1 - .87 * close, 1)
      eye.position.y = -.006 - .004 * close
      corner.rotation.z = s * (.34 - 1.25 * drop)
      corner.position.y = -.078 - drop * .002
    }
  }
  const left = side(1)
  const right = side(-1)
  const mouth = feature(0, -.078, .101, () => m.ball(0, 0, 0, .038, .008, .009, lip))
  const lines = feature(.037, .066, .111, () => {
    m.ball(0, 0, 0, .054, .0038, .004, '#bb775c', .32, -.045)
    m.ball(0, .009, -.003, .042, .0034, .004, '#c98165', .32, -.045)
  })
  lines.visible = false
  return (action: Animation, amount: number, speech: number) => {
    const lift = action === 'face_forehead_palsy_right' ? amount : 0
    const close = action === 'face_eyes_palsy_right' ? amount : 0
    lines.visible = lift > .12
    lines.scale.x = Math.max(.01, lift)
    left(lift, close, 0)
    right(0, .48 * close, lift + close)
    mouth.scale.y = 1 + 1.8 * speech
  }
}
