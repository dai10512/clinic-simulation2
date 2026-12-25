import { people } from '../palette.ts'
import { Group } from 'three'
import type { Animation } from '../../../domain/case.ts'
import { type Model, white } from '../model.ts'
import { faceFit } from './faceFit.ts'
import type { Skeleton } from './mh/skeletons.ts'

export type Appearance = {
  woman: boolean
  older: boolean
  hair: string
  shirt: string
  staff?: '受付' | '看護師' | '医師'
  // 座ったときの手の置き方（0：太もも、1：膝の上で重ねる、2：片手を膝に）。人ごとに変えて、同じ姿勢の複製に見せない。
  pose?: number
  // 体の横幅の倍率（1 が標準）。やせ型・がっしり型を混ぜる。
  build?: number
  // 患者の服（0：ボタンのセーター、1：丸首のセーター、2：前開きのカーディガン）と髪の形（0 / 1）。
  outfit?: number
  hairStyle?: number
}

export const { skin } = people
const iris = '#4a3428'
const line = '#2e2322'
const lid = '#c99886'
const mouthLine = '#7a4a44'

// 顔の面・鼻・耳・髪は Blender の頭（scripts/blender/head.py）。ここでは動かす部品（目・眉・口）だけを、
// その面の上に乗せる。頭の関節（目の高さ）が原点で、正面は +z、本人の右は -x。
// 目の奥行きは頭の種類で少し違う（女性は顔が小さく、高齢は目がくぼむ）。
const depth = { man: { eye: .068 }, woman: { eye: .0662 }, older: { eye: .0663 } }
// 眉・口・額のしわは、体ごとに頭の面を測った値（faceFit.ts）で面に沿わせる。
// 面から浮くと、横や後ろから見たときに顔の外へはみ出して見える。
// 眉の玉の横の位置（目の中心から）と高さ・傾き・太さ。scripts/fit-face.mjs の browAt と同じ並び。
const browParts = [[-.012, -.0008, .05, .0036], [-.004, 0, .05, .0035], [.0055, -.0002, .12, .0031], [.0135, -.002, .3, .0024]]

export function face(m: Model, head: Group, { hair, woman, older }: Appearance, body: Skeleton) {
  const at = depth[older ? 'older' : woman ? 'woman' : 'man']
  const fit = faceFit[body]
  // glb を読めないとき（Node のスクリプトなど）の頭。目が埋もれないよう、前を平たくする。
  m.contour([
    [0, -.118], [.03, -.113], [.055, -.095], [.07, -.06], [.077, -.01],
    [.078, .04], [.07, .08], [.045, .108], [0, .118],
  ], .85, skin)
  m.ball(0, -.03, .066, .018, .036, .03, people.nose)
  for (const s of [-1, 1]) m.ball(s * .077, -.012, -.01, .014, .05, .03, skin)
  m.ball(0, .035, -.022, .172, .18, .22, hair)
  m.ball(0, .08, -.006, .15, .07, .18, hair)
  if (woman) m.ball(0, -.04, -.07, .18, .2, .11, hair)

  function feature(x: number, y: number, z: number, build: () => void) {
    const part = new Group()
    part.position.set(x, y, z)
    head.add(part)
    m.part(part, build)
    return part
  }
  const browColor = older ? '#8a8079' : hair
  const lashColor = '#1d1615'
  const lashH = woman ? .0027 : .0019
  function side(s: number) {
    // 白目・虹彩・瞳・光・上まぶたの線・まつげ。顔の丸みに合わせて目じりを奥へ向ける。
    const eye = feature(s * .031, 0, at.eye - .0015, () => {
      m.ball(0, 0, 0, .025, .0104, .009, '#efe8e0', s * .3)
      m.ball(-s * .0008, -.0003, .0036, .0098, .0098, .004, iris, s * .3)
      m.ball(-s * .0008, -.0003, .0052, .0046, .0046, .0026, '#17110f', s * .3)
      m.ball(-.0018, .0019, .0062, .0018, .0018, .0012, white)
      m.ball(0, .0046, .0022, .026, .0014, .006, line, s * .3, -s * .07)
      m.ball(0, .0082, .0012, .022, .0011, .005, lid, s * .3, -s * .05)
      // まつげ：上まぶたの縁に沿う細い帯と、目じりで外上へはねる毛先。女性は少し濃く長く。
      m.ball(s * .001, .0053, .0034, .0265, lashH, .004, lashColor, s * .3, -s * .06)
      m.ball(s * .0112, .006, .0006, .0085, lashH * .9, .003, lashColor, s * .3, s * .42)
      if (woman) m.ball(s * .0068, .0066, .0024, .007, lashH * .8, .003, lashColor, s * .3, s * .25)
    })
    // 眉：面が外へ向かって奥へ下がるので、4つの小さな玉を、測った奥行きと角で面に寝かせる。
    // 玉は面に半分うめ、斜めの所では面に沿って長くして、正面から見てつながった線にする。
    const brow = feature(s * .031, .021, 0, () => {
      browParts.forEach(([x, y, tilt, h], i) => {
        const [z, turn] = fit.brow[i]
        m.ball(s * x, y, z, (i < 3 ? .013 : .0105) / Math.cos(turn), h, .0034, browColor, s * turn, -s * tilt)
      })
    })
    const corner = feature(s * .019, fit.mouthY, fit.corner[0], () => {
      m.ball(s * .002, 0, -.0005, .008 / Math.cos(fit.corner[1]), .0015, .003, mouthLine, s * fit.corner[1])
    })
    eye.name = (s < 0 ? '右' : '左') + 'の目'
    brow.name = (s < 0 ? '右' : '左') + 'の眉'
    return (lift: number, close: number, drop: number) => {
      brow.position.y = .021 + .01 * lift
      brow.rotation.z = s * .15 * lift
      eye.scale.set(1 + .2 * close, 1 - .87 * close, 1)
      eye.position.y = -.002 * close
      corner.rotation.z = s * (.15 - .8 * drop)
      corner.position.y = fit.mouthY - drop * .0018
    }
  }
  const left = side(1)
  const right = side(-1)
  // 口の線：唇の合わせ目に、真ん中と左右。左右は面に沿って奥へ回す。
  const [middle, edge, edgeTurn] = fit.mouth
  const mouth = feature(0, fit.mouthY, middle, () => {
    m.ball(0, 0, 0, .022, .0017, .003, mouthLine)
    for (const s of [-1, 1]) m.ball(s * .011, -.0002, edge - middle, .012 / Math.cos(edgeTurn), .0015, .003, mouthLine, s * edgeTurn)
  })
  const lines = feature(.03, .036, 0, () => {
    m.ball(0, 0, fit.fore[0][0], .032, .0016, .003, '#b97c68', fit.fore[0][1], -.04)
    m.ball(0, .0065, fit.fore[1][0], .026, .0015, .003, '#bf8470', fit.fore[1][1], -.04)
  })
  lines.visible = false
  return (action: Animation, amount: number, speech: number) => {
    const lift = action === 'face_forehead_palsy_right' ? amount : 0
    const close = action === 'face_eyes_palsy_right' ? amount : 0
    // 腕が下がるかを見るときは、両目を閉じてもらう。
    const shut = action === 'arm_drift_right' ? amount : 0
    lines.visible = lift > .12
    lines.scale.x = Math.max(.01, lift)
    left(lift, Math.max(close, shut), 0)
    right(0, Math.max(.48 * close, shut), lift + close)
    mouth.scale.y = 1 + 2.4 * speech
  }
}
