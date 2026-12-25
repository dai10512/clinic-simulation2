import { Group, MathUtils, type Object3D, type Vector3 } from 'three'
import type { Animation } from '../../../domain/case.ts'
import { half, ink, type Model, teal, white } from '../model.ts'
import { face, skin, type Appearance } from './face.ts'

// 人の根元と見た目。Blender の体に着替えるとき（dress.ts）に使う。
export const looks = new WeakMap<Object3D, Appearance>()

function joint(parent: Group, x: number, y: number, z = 0) {
  const part = new Group()
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

function clothes(m: Model, { shirt, staff }: Appearance) {
  m.contour([
    [0, -.057], [.185, -.054], [.207, -.03], [.206, .032], [.184, .178], [.19, .37],
    [.194, .46], [.166, .5], [.1, .525], [0, .53],
  ], .69, shirt)
  m.rod(0, .54, 0, .121, .12, '#da9e89')
  m.ball(0, .51, 0, .19, .053, .158, staff ? ink : '#f1efeb')
  // 開いた襟と前立て。職員には名札だけを付ける。
  const trim = staff === '医師' ? teal : '#faf9f6'
  m.collar(trim)
  if (staff === '医師') {
    // 肩ごしに見える白衣の折り襟と、襟元の縁取り。
    m.contour([[.101, .467], [.118, .474], [.1, .509], [.078, .514], [.076, .486]], .86, '#e7edf0')
    m.rod(0, .514, 0, .144, .009, teal)
  }
  if (staff) {
    m.box(.104, .326, .121, .086, .058, .012, white)
    m.box(.104, .342, .129, .082, .016, .006, teal)
    m.box(.104, .357, .126, .022, .023, .01, ink)
  } else {
    m.ball(0, .282, .139, .018, .018, .012, '#eadac8')
    m.ball(0, .222, .133, .018, .018, .012, '#eadac8')
  }
}

const thigh = .425
const shin = .455
const ankle = .092
const standing = .968
const upper = .31
const lower = .245
// 座ったときの腕：上腕を前へ倒す角・内へ向ける角・肘の曲げ・手首の返し。手のひらが太ももに触れる高さにする。
const rest = [[.36, .4, .95, .75], [.3, .62, 1.0, .1], [.85, .28, .45, 1.1]] as const
// 指の曲げ（付け根・中ほど・親指）。立つ・太ももに置く・手を重ねる・膝頭をつかむ。
const curls = { stand: [.32, .42, .12], thigh: [.22, .3, .08], clasp: [.75, .7, .35], knee: [.5, .6, .2] } as const

function limbs(m: Model, hips: Group, chest: Group, s: number, look: Appearance) {
  const pants = look.staff ? '#314558' : look.older ? '#5c5149' : '#384e64'
  const shoe = look.staff ? '#eff4ee' : '#493d3c'
  const hip = joint(hips, s * .096, 0)
  const knee = joint(hip, 0, -thigh)
  const foot = joint(knee, 0, -shin)
  m.part(hip, () => {
    m.ball(0, 0, 0, .186, .215, .207, pants)
    m.rod(0, -thigh / 2, 0, .18, thigh, pants, 0, 0, .83)
  })
  m.part(knee, () => {
    m.ball(0, 0, 0, .15, .152, .153, pants)
    m.rod(0, -.211, 0, .148, .423, pants, 0, 0, .79)
  })
  m.part(foot, () => {
    m.soft(0, -.073, .049, .139, .038, .266, look.staff ? '#829397' : '#d8bc99', .019)
    m.ball(0, -.038, .054, .143, .098, .255, shoe)
    m.ball(0, -.012, -.002, .14, .116, .156, shoe)
  })

  // 肩峰は身長の約 0.818、上腕 0.186・前腕 0.146（Drillis & Contini）。people.py の SHOULDER・UPPER・LOWER と同じ。
  const shoulder = joint(chest, s * .176, .467)
  const elbow = joint(shoulder, 0, -upper)
  const hand = joint(elbow, 0, -lower)
  const side = s < 0 ? '右' : '左'
  hip.name = side + 'の股関節'
  knee.name = side + 'の膝'
  foot.name = side + 'の足首'
  shoulder.name = side + 'の肩'
  elbow.name = side + 'の肘'
  hand.name = side + 'の手首'
  // 指の関節（Blender の体の finger・tip・thumb の骨）。位置は people.py の KNUCKLE・TIP・THUMB と同じ。
  const finger = joint(hand, 0, -.075)
  const tip = joint(finger, 0, -.034)
  const thumb = joint(hand, -s * .012, -.03, .03)
  finger.name = side + 'の指'
  tip.name = side + 'の指先'
  thumb.name = side + 'の親指'
  // 指は手のひらの側（体の内側）へ曲がる。
  function curl([base, middle, inner]: readonly number[]) {
    finger.rotation.set(0, 0, -s * base)
    tip.rotation.set(0, 0, -s * middle)
    thumb.rotation.set(0, 0, -s * inner)
  }
  m.part(shoulder, () => {
    m.ball(0, 0, 0, .135, .141, .142, look.shirt)
    m.rod(0, -upper / 2, 0, .134, upper, look.shirt, 0, 0, .82)
  })
  m.part(elbow, () => {
    m.ball(0, 0, 0, .12, .122, .12, look.shirt)
    m.rod(0, -(lower - .009) / 2, 0, .12, lower - .009, look.shirt, 0, 0, .78)
    m.rod(0, -lower + .02, 0, .097, .039, '#f3f1ed')
  })
  m.part(hand, () => {
    m.ball(0, -.052, 0, .088, .156, .072, skin)
    m.ball(-s * .04, -.04, .012, .036, .078, .044, skin, 0, -s * .23)
  })

  // 片足が接地している半周期は、体の前進距離と同じ分だけ足を後ろへ送る。
  function step(height: number, sit: number, phase: number, walk: number, shuffle: boolean, cycleLength: number) {
    const cycle = (phase + (s > 0 ? .5 : 0)) % 1
    const swing = Math.max(0, 2 * cycle - 1)
    const reach = cycle < .5 ? .25 - cycle : .5 * MathUtils.smoothstep(swing, 0, 1) - .25
    const z = .45 * sit + walk * reach * cycleLength
    const down = height - ankle - (shuffle ? .014 : .103) * Math.sin(Math.PI * swing) * walk
    // 足首を床に合わせて、腰・膝の角度を逆算する。
    const bend = Math.acos(MathUtils.clamp((z * z + down * down - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1))
    hip.rotation.x = -Math.atan2(z, down) - Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend))
    knee.rotation.x = bend
    foot.rotation.x = -bend - hip.rotation.x
    const swingArm = shuffle ? (s < 0 ? .12 : .48) : 1.4
    // 座ると上腕を体に沿わせ、前腕を内へ向けて手を太ももの上に置く。
    // 置き方は人ごとに変える（look.pose）。1 は両手を膝の上で寄せ、2 は片手を膝頭へ伸ばす。
    const [forward, inward, fold, tilt] = rest[look.pose === 1 ? 1 : look.pose === 2 && s > 0 ? 2 : 0]
    shoulder.rotation.set(.09 - forward * sit + swingArm * reach * walk, -s * inward * sit, s * (.095 - .055 * sit), 'ZXY')
    elbow.rotation.set(-.24 - fold * sit, 0, 0)
    hand.rotation.set(.15 - tilt * sit, 0, -s * .12 * sit)
    const seated = look.pose === 1 ? curls.clasp : look.pose === 2 && s > 0 ? curls.knee : curls.thigh
    curl(curls.stand.map((v, i) => MathUtils.lerp(v, seated[i], sit)))
  }

  // 毎回、座った基本姿勢から各関節の角度を決める。
  function examine(action: Animation, t: number, amount: number) {
    // 腕を前へ伸ばす診察では、指も伸ばす。
    if (action === 'arms_forward_tremor' || action === 'arm_drift_right') curl([.08 * amount + .22 * (1 - amount), .1 * amount + .3 * (1 - amount), .05])
    if (action === 'arms_forward_tremor') {
      const beat = t * 16 * Math.PI + s * .53
      shoulder.rotation.set(-half * amount - .25 * (1 - amount), -s * .31 * (1 - amount), s * .095 * (1 - amount), 'ZXY')
      elbow.rotation.x = -1.145 * (1 - amount) + .029 * Math.sin(beat) * amount
      hand.rotation.x = .155 * Math.sin(beat) * amount
      hand.rotation.z = .095 * Math.cos(beat) * amount
    }
    if (action === 'arm_drift_right') {
      // 両腕を前へ伸ばしたあと、右腕（s < 0）だけがゆっくり下がり、肘が少し曲がる。
      const drift = s < 0 ? MathUtils.smootherstep(t, 1.1, 4.4) : 0
      shoulder.rotation.set(-half * amount * (1 - .32 * drift) - .25 * (1 - amount), -s * .31 * (1 - amount), s * .095 * (1 - amount), 'ZXY')
      elbow.rotation.x = -1.145 * (1 - amount) - .3 * drift
      hand.rotation.z = -s * .35 * drift
    }
    if (action === 'arm_flex' && s < 0) {
      const bend = .5 - .5 * Math.cos(t * half)
      shoulder.rotation.y *= 1 - .75 * amount
      shoulder.rotation.z -= .16 * amount
      elbow.rotation.x -= 1.29 * bend
    }
  }

  function tremble(time: number, amount: number) {
    const beat = time * 10 * Math.PI
    hand.rotation.z = .21 * Math.sin(beat) * amount
    hand.rotation.x += .09 * Math.cos(beat) * amount
    elbow.rotation.z = .026 * Math.sin(beat) * amount
  }

  function call(amount: number) {
    shoulder.rotation.z += s * .9 * amount
    shoulder.rotation.x -= .55 * amount
    elbow.rotation.z = s * 1.7 * amount
    hand.rotation.z = s * .48 * amount
  }
  // 上腕と前腕を作業姿勢に。入力、引き戸、荷物で同じ関節を使う。
  // 角度は、腕を実際の長さにしたあとも手先が前と同じ位置（キーボード・取っ手）に来る値。
  // grip は指の握り（0 で伸ばす、1 で取っ手・荷物を握る）。
  function reach(upper: number, lower: number, outward = .095, grip = .9) {
    shoulder.rotation.set(upper, 0, s * outward, 'ZXY')
    elbow.rotation.set(lower, 0, 0)
    hand.rotation.set(0, 0, 0)
    curl([.2 + .75 * grip, .25 + .75 * grip, .1 + .35 * grip])
  }

  return { step, examine, call, hand, knee, reach, tremble }
}

export function figure(m: Model, look: Appearance) {
  const root = joint(m.main, 0, 0)
  const hips = joint(root, 0, standing)
  const chest = joint(hips, 0, 0)
  hips.name = '腰'
  chest.name = '上体'
  const head = joint(chest, 0, .677, .011)
  head.name = '頭'
  looks.set(root, look)
  chest.scale.setScalar(look.woman ? .934 : look.older ? .971 : 1)
  chest.scale.x *= look.build ?? 1
  hips.scale.x *= look.build ?? 1
  // 頭は上体の子なので、横幅の倍率を打ち消して顔をゆがめない。
  head.scale.x = 1 / (look.build ?? 1)
  m.part(root, () => m.face(0, .012, .035, .86, .69, 'shade', 0, -half))
  m.part(hips, () => m.ball(0, -.008, 0, .352, .198, .24, '#384653'))
  m.part(chest, () => clothes(m, look))
  const expression = m.part(head, () => face(m, head, look))
  const left = limbs(m, hips, chest, 1, look)
  const right = limbs(m, hips, chest, -1, look)

  function pose(sit: number, seat = .5, distance = 0, walk = 0, shuffle = false, lean = 0, crouch = 0,
    cycleLength = shuffle ? .24 : 1) {
    const phase = distance / cycleLength
    const height = MathUtils.lerp(standing, seat + .109, sit) - crouch - walk * (shuffle ? .006 : .036) * (1 + Math.cos(4 * Math.PI * phase))
    hips.position.y = height
    chest.rotation.z = 0
    chest.rotation.x = sit * .035 + .33 * Math.sin(Math.PI * sit)
    chest.rotation.x += .18 * lean
    // 年配の患者は座ると背を少し丸め、若い人より前かがみにする（歩き方は症例ごとの動きに任せる）（頭は下の行で前を向き直す）。
    chest.rotation.x += look.older && !look.staff ? .1 * sit : 0
    chest.rotation.y = (shuffle ? .018 : .066) * walk * Math.sin(2 * Math.PI * phase)
    head.rotation.x = -.75 * chest.rotation.x
    left.step(height, sit, phase, walk, shuffle, cycleLength)
    right.step(height, sit, phase, walk, shuffle, cycleLength)
  }

  function idle(breath: number, turn: number) {
    chest.position.y = .006 * breath
    head.rotation.y = turn
  }
  function react(action: Animation, t: number, answering: boolean, expressionAmount: number) {
    pose(1)
    const amount = MathUtils.smootherstep(t, 0, .52)
    const talk = answering ? Math.sin(Math.PI * Math.min(1, t / 1.8)) : 0
    head.rotation.x += .18 * Math.sin(t * 6) * talk
    expression(action, expressionAmount, talk * Math.sin(t * 13) ** 2)
    left.examine(action, t, amount)
    right.examine(action, t, amount)
    if (action === 'rest_tremor') right.tremble(t, MathUtils.smoothstep(t, 0, .16))
  }

  function restingTremor(time: number) { right.tremble(time, .38) }

  function call(amount: number) {
    pose(0)
    left.call(amount)
    expression('none', 0, amount * Math.sin(6 * amount) ** 2)
  }

  function holdDoor(amount: number) {
    expression('none', 0, 0)
    left.reach(-.015 * amount, -.24 - 1.215 * amount)
  }

  function wait(amount: number, seated: boolean) {
    if (seated) {
      head.rotation.x = -.026 - .176 * amount
    } else {
      chest.rotation.z = .089 * amount
      head.rotation.z = -.06 * amount
    }
  }

  function typeKeys(t: number) {
    left.reach(-.25, -1.39 + .044 * Math.sin(17 * t), -.16, .15)
    right.reach(-.25, -1.39 + .044 * Math.cos(19 * t), -.16, .15)
    head.rotation.x = .186 - .164 * Math.sin(t * 1.45)
  }

  // 医師の視線と前傾は診察中の患者に合わせる。腕は既存の曲げ伸ばしに合わせて動かす。
  function observe(turn: number, action: Animation, time: number, typing: number) {
    head.rotation.y = turn * .72
    chest.rotation.y += turn * .28
    const low = action === 'reflex_normal' || action === 'rest_tremor'
    const flex = action === 'arm_flex'
    const attend = MathUtils.smoothstep(time, 0, .36)
    chest.rotation.x += (low ? .17 : flex ? .11 : 0) * attend + .13 * typing
    head.rotation.x += (low ? .27 : flex || action === 'arms_forward_tremor' || action === 'arm_drift_right' ? .13 : 0) * attend
    if (flex) left.reach(-.25 - .295 * attend, -1.145 + (.26 + .245 * Math.cos(time * half)) * attend)
    if (typing) {
      left.reach(-.25 - .255 * typing, -1.145 - .04 * typing, -.12, .15)
      right.reach(-.25 - .255 * typing, -1.145 - .04 * typing, -.12, .15)
      head.rotation.x += .14 * typing
    }
  }

  function carry(point: Vector3, sit: number, bend: number, exiting: boolean) {
    const arm = exiting ? right : left
    chest.rotation.z = (exiting ? 1 : -1) * .468 * bend
    head.rotation.x += .412 * bend
    arm.reach(-.95 * sit, -.39 * sit, .272 + .681 * bend)
    arm.hand.localToWorld(point.set(0, -.07, 0))
  }

  pose(0)
  return { root, pose, idle, observe, react, call, carry, holdDoor, typeKeys, wait, restingTremor, knees: [right.knee, left.knee] as const }
}
export type Figure = ReturnType<typeof figure>
