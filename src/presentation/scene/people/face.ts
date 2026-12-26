import { people } from '../palette.ts'
import { Color, Group, type Object3D } from 'three'
import type { Animation } from '../../../domain/case.ts'
import { type Model, white } from '../model.ts'
import { type Fit, faceFit } from './faceFit.ts'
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
const line = '#2e2322'
const lid = '#c99886'
// 閉じたまぶた。まわりとなじむよう、肌よりわずかに暗くする。
const closedLid = '#' + new Color(skin).lerp(new Color(lid), .24).getHexString()
const mouthLine = '#7a4a44'

// 顔の面・鼻・耳・髪は MakeHuman の頭（mh/*.glb）。ここでは動かす部品（目・眉・口）だけを、
// その面の上に乗せる。頭の関節（目の高さ）が原点で、正面は +z、本人の右は -x。
// 目の奥行きは頭の種類で少し違う（女性は顔が小さく、高齢は目がくぼむ）。
const depth = { man: { eye: .068 }, woman: { eye: .0662 }, older: { eye: .0663 } }
// 眉・まつげ・口・額のしわは、頭の面を測った値（faceFit.ts）で面に沿わせる。
// 面から浮くと、横や後ろから見たときに顔の外へはみ出して見える。
// 眉の玉の横の位置（目の中心から）と高さ・傾き・太さ。scripts/fit-face.mjs の browAt と同じ並び。
// 細かく重ねて1本の線に見せる。眉頭は少し低く、眉山から眉じりへ細くする。
const browParts = [
  [-.0125, -.0016, -.2, .0034], [-.0095, -.001, -.18, .0042], [-.0065, -.0005, -.15, .0045], [-.0035, 0, -.13, .0045],
  [-.0005, .0004, -.1, .0043], [.0025, .0006, 0, .004], [.0055, .0005, .1, .0036], [.0085, 0, .22, .0031],
  [.0115, -.0008, .32, .0025], [.014, -.0017, .38, .0019],
]

// glb の体を着せたら、顔の部品を、仮の頭に合わせた組から MakeHuman の頭に合わせた組へ切り替える。
// lids は、glb の頭のまぶたの、左・右の閉じ具合。
export function fitFace(root: Object3D, lids: number[][] = []) {
  root.getObjectByName('頭')!.userData.lids = lids
  root.traverse(part => {
    if (!part.userData.face) return
    part.visible = part.userData.face === 'fit'
    // 名前（右の眉・左の眉）で探したときに、見えている方が見つかるよう、隠す方の名前は消す。
    if (!part.visible) part.traverse(hidden => { hidden.name = '' })
  })
}

// 目玉の中心の、顔の中心からの横の位置。
const ballX: Record<Skeleton, number> = { man: .0308, woman: .0281, older_man: .0286, older_woman: .0269, doctor: .0299 }

export function face(m: Model, head: Group, { hair, woman, older }: Appearance, body: Skeleton) {
  const at = depth[older ? 'older' : woman ? 'woman' : 'man']
  // glb を着せる前や、読めないとき（Node のスクリプトなど）の仮の頭。目が埋もれないよう、前を平たくする。
  // 形を変えたら、scripts/fit-face.mjs の plain も同じにして走らせる。
  m.contour([
    [0, -.118], [.03, -.113], [.055, -.095], [.07, -.06], [.077, -.01],
    [.078, .04], [.07, .08], [.045, .108], [0, .118],
  ], .85, skin)
  m.ball(0, -.03, .066, .018, .036, .03, people.nose)
  for (const s of [-1, 1]) m.ball(s * .077, -.012, -.01, .014, .05, .03, skin)
  m.ball(0, .035, -.022, .172, .18, .22, hair)
  m.ball(0, .08, -.006, .15, .07, .18, hair)
  if (woman) m.ball(0, -.04, -.07, .18, .2, .11, hair)

  function feature(parent: Group, x: number, y: number, z: number, build: () => void) {
    const part = new Group()
    part.position.set(x, y, z)
    parent.add(part)
    m.part(part, build)
    return part
  }
  // 面に沿う細い玉（faceFit.ts の Part）。面に半分うめる。
  function strip(s: number, [x, y, z, turn, tilt, length, scale = 1]: number[], h: number, d: number, tint: string) {
    m.ball(s * x, y, z, length, h * scale, d, tint, s * turn, s * tilt)
  }
  // 眉は、毛のすき間から肌が透けるぶん、髪より少し明るく見える。
  const browColor = older ? '#8a8079' : '#' + new Color(hair).lerp(new Color(skin), .16).getHexString()
  const browTones = [.42, .55, .7, .48, .9].map(k => '#' + new Color(browColor).multiplyScalar(k).getHexString())
  const lashColor = '#1d1615'
  const lashH = woman ? .0019 : .0014
  // 目玉と、窓の光の映り込み。顔の丸みに合わせて目じりを奥へ向ける。
  const eyes = [1, -1].map(s => {
    const eye = feature(head, s * .031, 0, at.eye - .0015, () => {
      m.eye(.025, .0118, .0104, s * .3)
      m.ball(-.0015, .0017, .0048, .0014, .0014, .0006, white)
    })
    eye.name = (s < 0 ? '右' : '左') + 'の目'
    return eye
  })
  // 閉じた目のまぶた。目を縮めたあとの穴を肌の色でふさぐ。閉じるときだけ見せる。
  const lids = [1, -1].map(s => feature(head, s * .031, 0, at.eye - .0015, () => {
    m.ball(s * -.0001, .0010, .0002, .0288, .0162, .0110, closedLid, s * .32)
  }))

  lids.forEach(part => { part.visible = false })

  // glb の頭では、まぶたの奥に本物の大きさの目玉を置く（ballX は scripts/blender/eyes_mh.py が出す値）。
  for (const part of eyes) part.userData.face = 'plain'
  const balls = new Group()
  balls.visible = false
  balls.userData.face = 'fit'
  head.add(balls)
  for (const s of [1, -1]) feature(balls, s * ballX[body], 0, .0536, () => {
    m.eye(.0286, .0286, .0286, 0)
    // 窓の光の映り込み。
    m.ball(-.0014, .0016, .0141, .0013, .0015, .0004, white)
  })

  // 面に乗せる部品（まつげ・眉・口・額のしわ）のひと組。仮の頭の組と MakeHuman の頭の組を両方作り、
  // 着せたときに見せる方を替える（fitFace）。
  function parts(fit: Fit, plain: boolean) {
    const set = new Group()
    set.visible = plain
    set.userData.face = plain ? 'plain' : 'fit'
    head.add(set)
    function side(s: number) {
      // まつげ：上まぶたの縁に沿う細い帯と、目じりで外上へはねる毛先。女性は少し濃く長く。
      // glb の頭では、まぶたに生えた毛が glb にあるので描かない。仮の頭にはまぶたがないので、白目の上に、上まぶたの線としわも置く。目と一緒に閉じる。
      const lash = feature(set, s * .031, 0, plain ? at.eye - .0015 : 0, () => {
        if (!plain) return
        for (const part of fit.lash) strip(s, part, lashH, .0022, lashColor)
        m.ball(0, .0046, .0022, .026, .0014, .006, line, s * .3, -s * .07)
        m.ball(0, .0082, .0012, .022, .0011, .005, lid, s * .3, -s * .05)
        m.ball(s * .001, .0053, .0034, .0265, lashH, .004, lashColor, s * .3, -s * .06)
        m.ball(s * .0112, .006, .0006, .0085, lashH * .9, .003, lashColor, s * .3, s * .42)
        if (woman) m.ball(s * .0068, .0066, .0024, .007, lashH * .8, .003, lashColor, s * .3, s * .25)
      })
      // 眉：面が外へ向かって奥へ下がるので、小さな玉を、測った奥行きと角で面に寝かせる。
      // 斜めの所では面に沿って長くして、正面から見てつながった線にする。
      const brow = feature(set, s * .031, .021, 0, () => {
        if (plain) {
          browParts.forEach(([x, y, tilt, h], i) => {
            const [z, turn] = fit.brow[i]
            m.ball(s * x, y, z, .0074 / Math.cos(turn), h, .0034, browColor, s * turn, -s * tilt)
          })
          return
        }
        // 細い毛を1本ずつ寝かせる。眉頭はまばらで立ち、眉じりへ向かって寝る。上の毛は下へ、下の毛は上へ流れて、真ん中で重なる。
        // 長さ・太さ・色を毛ごとに変え、縁をそろえない。
        for (let i = 0; i < 340; i++) {
          const pick = (n: number) => (i * n) % 1
          const k = pick(.618034) ** .9 * (browParts.length - 1.001)
          const n = Math.floor(k)
          const f = k - n
          const [x, y, tilt, h] = browParts[n].map((v, j) => v + (browParts[n + 1][j] - v) * f)
          const [z, turn] = fit.brow[n].map((v, j) => v + (fit.brow[n + 1][j] - v) * f)
          const spread = (pick(.754878) + pick(.438579) - 1) * h * .64
          const lean = 1.0 - k * .12 + .45 * (pick(.56984) - .5) - spread / h * (.9 - .06 * k) * (spread > 0 ? Math.min(1, .25 + k / 2.5) : 1)
          // 眉頭の下へ垂れる毛と、眉じりで重なる毛は短くして、角ばった形に見せない。
          const low = Math.max(0, 1 - k / 2.2) * Math.max(0, -spread / h)
          const long = (.0048 + .0042 * pick(.381966)) * (1 - .035 * k) * (1 - .9 * low) * (1 - .3 * Math.max(0, k - 6.5) / 2.5)
          const tone = browTones[i % browTones.length]
          m.stroke(s * x, y + spread, z + .0008 + .0005 * pick(.28), s * long / Math.cos(turn), .00026 + .0002 * pick(.853), 1, tone, s * turn, s * (lean - tilt * .4))
        }
      })
      // 口角：口の線の端を支点にして、面に沿って外へ伸びる。支点で回すので、下がっても線とつながる。
      const [x, y, z, turn, tilt, length] = fit.corner
      const corner = feature(set, s * x, y, z, () => m.ball(s * length * .2, 0, 0, length * .62, plain ? .0017 : .001, .003, mouthLine))
      brow.name = (s < 0 ? '右' : '左') + 'の眉'
      return (lift: number, drop: number) => {
        const eye = eyes[s > 0 ? 0 : 1]
        lash.scale.copy(eye.scale)
        lash.position.y = eye.position.y
        brow.position.y = .021 + .01 * lift
        brow.rotation.z = s * .15 * lift
        corner.rotation.set(0, s * turn, s * (tilt - .7 * drop))
      }
    }
    const left = side(1)
    const right = side(-1)
    // 口の線：唇の合わせ目の曲がりに沿って、細い玉を重ねてつなぐ。
    const mouth = feature(set, 0, fit.mouthY, 0, () => {
      for (const s of [-1, 1]) for (const part of fit.mouth) strip(s, part, plain ? .0017 : .0011, .0022, mouthLine)
    })
    const lines = feature(set, .03, .036, 0, () => {
      m.ball(0, 0, fit.fore[0][0], .032, .0016, .003, '#b97c68', fit.fore[0][1], -.04)
      m.ball(0, .0065, fit.fore[1][0], .026, .0015, .003, '#bf8470', fit.fore[1][1], -.04)
    })
    lines.visible = false
    return (lift: number, drop: number, speech: number) => {
      lines.visible = lift > .12
      lines.scale.x = Math.max(.01, lift)
      left(lift, 0)
      right(0, drop)
      mouth.scale.y = 1 + 2.4 * speech
    }
  }
  const sets = [parts(faceFit.plain, true), parts(faceFit[body], false)]
  return (action: Animation, amount: number, speech: number) => {
    const lift = action === 'face_forehead_palsy_right' ? amount : 0
    const close = action === 'face_eyes_palsy_right' ? amount : 0
    // 腕が下がるかを見るときは、両目を閉じてもらう。
    const shut = action === 'arm_drift_right' ? amount : 0
    const morphs = (head.userData.lids ?? []) as number[][]
    eyes.forEach((eye, i) => {
      const closed = Math.max(i ? .48 * close : close, shut)
      eye.scale.set(1 + .2 * closed, 1 - .87 * closed, 1)
      eye.position.y = -.002 * closed
      // 閉じきったら、つぶした目玉の端がまぶたの外へ線になって出るので隠す。
      eye.visible = closed < .95 && !morphs.length
      lids[i].visible = closed > 0 && !morphs.length
      for (const morph of morphs) morph[i] = closed
    })
    for (const set of sets) set(lift, lift + close, speech)
  }
}
