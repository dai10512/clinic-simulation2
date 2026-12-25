// Node 24。頭の面を測り、眉・まつげ・口・額のしわを面に沿わせる値を
// src/presentation/scene/people/faceFit.ts に書き出す。頭の形（people_mh.py、face.ts の仮の頭）を変えたら、もう一度走らせる。
//   node scripts/fit-face.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { LatheGeometry, SphereGeometry, Vector2 } from 'three'

const dir = new URL('../src/presentation/scene/people/', import.meta.url)
const joints = JSON.parse(readFileSync(new URL('mh/joints.json', dir), 'utf8'))
// 口の高さの見当（上下の唇の合わせ目）。この近くで、いちばん奥まった高さを探す。
const lips = { man: -.076, woman: -.064, older_man: -.076, older_woman: -.064, doctor: -.076 }
// face.ts と同じ並び：眉の玉の横の位置（目の中心から）と高さ。
export const browAt = [
  [-.0125, -.0016], [-.0095, -.001], [-.0065, -.0005], [-.0035, 0], [-.0005, .0004],
  [.0025, .0006], [.0055, .0005], [.0085, 0], [.0115, -.0008], [.014, -.0017],
]
export const eyeX = .031
export const browY = .021
// 口の線の端（ここから外は口角の部品）と、口角の先。
const mouthEnd = .0165
const cornerEnd = .0235

// 頭の関節（目の高さ）を原点にした、MakeHuman の肌の三角形。
export function skin(name) {
  const file = readFileSync(new URL(`mh/${name}.glb`, dir))
  const size = file.readUInt32LE(12)
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + size))
  const data = file.subarray(20 + size + 8)
  function read(index, width) {
    const a = gltf.accessors[index]
    const view = gltf.bufferViews[a.bufferView]
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0)
    const step = view.byteStride ?? width * (a.componentType === 5126 || a.componentType === 5125 ? 4 : 2)
    const out = []
    for (let i = 0; i < a.count; i++) for (let j = 0; j < width; j++) {
      const at = start + i * step
      out.push(a.componentType === 5126 ? data.readFloatLE(at + j * 4)
        : a.componentType === 5125 ? data.readUInt32LE(at + j * 4) : data.readUInt16LE(at + j * 2))
    }
    return out
  }
  const [hx, hy, hz] = joints[name].head
  const triangles = []
  // 体のメッシュは、肌と、髪の色で塗った頭皮の2つに分かれている。どちらも頭の面として読む。
  const body = gltf.meshes.filter(mesh => mesh.primitives.some(p => gltf.materials[p.material]?.name === 'skin'))
  for (const mesh of body) for (const p of mesh.primitives) {
    const pos = read(p.attributes.POSITION, 3)
    const index = read(p.indices, 1)
    for (let i = 0; i < index.length; i += 3) {
      triangles.push([0, 1, 2].map(k => {
        const v = index[i + k] * 3
        return [pos[v] - hx, pos[v + 1] - hy, pos[v + 2] - hz]
      }))
    }
  }
  return triangles
}

// glb を着せる前の仮の頭（face.ts の輪郭・鼻・髪の玉）の三角形。数字は face.ts と同じにする。
export function plain() {
  const triangles = []
  function add(geometry, x, y, z, w, h, d) {
    const pos = geometry.toNonIndexed().getAttribute('position')
    for (let i = 0; i < pos.count; i += 3) {
      triangles.push([0, 1, 2].map(k => [x + pos.getX(i + k) * w, y + pos.getY(i + k) * h, z + pos.getZ(i + k) * d]))
    }
  }
  const profile = [[0, -.118], [.03, -.113], [.055, -.095], [.07, -.06], [.077, -.01], [.078, .04], [.07, .08], [.045, .108], [0, .118]]
  add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 32), 0, 0, 0, 1, 1, .85)
  const ball = new SphereGeometry(.5, 14, 10)
  add(ball, 0, -.03, .066, .018, .036, .03)
  add(ball, 0, .035, -.022, .172, .18, .22)
  add(ball, 0, .08, -.006, .15, .07, .18)
  return triangles
}

// (x, y) を前から見たときの面の奥行き。口の合わせ目のすき間など、面がない所は NaN。
export function surface(triangles) {
  return (x, y) => {
    let front = NaN
    for (const [a, b, c] of triangles) {
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
      if (Math.abs(d) < 1e-12) continue
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d
      const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d
      if (u < 0 || v < 0 || u + v > 1) continue
      const z = u * a[2] + v * b[2] + (1 - u - v) * c[2]
      if (z > .03 && !(z < front)) front = z
    }
    return front
  }
}

// 面の上の点の並びを、点と点をつなぐ細い玉 [x, y, z, 面が外へ下がる角, 外上がりの傾き, 長さ] にする。
// 玉を長めに重ねて（over）、つなぎ目のくびれを消す。
function strip(points, over) {
  return points.slice(1).map((q, i) => {
    const p = points[i]
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2,
      Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), Math.hypot(dx, dy, dz) * over]
  })
}

// z：面の奥行き。lipY：唇の合わせ目の見当。mh：MakeHuman の頭（唇の溝とまぶたの縁がある）。
export function fit(z, lipY, mh) {
  // 面が外へ向かって奥へ下がる角（部品を y 軸で回す角）。
  const turn = (x, y) => Math.atan2(z(x - .004, y) - z(x + .004, y), .008)
  const on = (x, y) => [z(x, y), turn(x, y)]
  // 唇の合わせ目：見当の上下 4mm で、いちばん奥まった高さ（すき間があれば、その高さ）。
  let mouthY = lipY
  let deepest = Infinity
  for (let y = lipY + .004; mh && y >= lipY - .004; y -= .0005) {
    const depth = [.0005, .004, .008].reduce((sum, x) => sum + (z(x, y) || 0), 0)
    if (depth < deepest) [deepest, mouthY] = [depth, y]
  }
  // 合わせ目は口角へ向かって少し曲がるので、横の位置ごとに、前の高さの近くで溝の底を探す。
  // 溝が見つからない所（口角の外）は、前の高さのままにする。
  let last = mouthY
  function seam(x) {
    if (!mh) return [x, lipY, z(x, lipY) + .0003]
    const rows = []
    for (let y = last + .0015; y >= last - .00151; y -= .00025) rows.push([y, z(x, y)])
    const gap = rows.filter(([, depth]) => Number.isNaN(depth)).map(([y]) => y)
    const solid = rows.filter(([, depth]) => !Number.isNaN(depth))
    const low = solid.reduce((a, b) => b[1] < a[1] ? b : a)
    const edge = low === solid[0] || low === solid.at(-1)
    const y = gap.length ? (gap[0] + gap.at(-1)) / 2 : edge ? last : low[0]
    const near = solid.filter(([at]) => Math.abs(at - y) < .0011).map(([, depth]) => depth)
    last = y
    // 溝の底から少しだけ出す。上下の唇より前へは出ない。
    return [x, y, Math.min(...near) + .0003]
  }
  const raw = [0, .2, .4, .6, .8, 1].map(t => seam(Math.max(.0005, t * mouthEnd)))
  raw[0][0] = 0
  const tip = seam(cornerEnd)
  // 測った点の細かな段をならす（前後の点との平均）。
  const line = raw.map((p, i) => {
    const [a, b] = [raw[i - 1] ?? (i ? tip : p), raw[i + 1] ?? tip]
    return i ? [p[0], (a[1] + 2 * p[1] + b[1]) / 4, (a[2] + 2 * p[2] + b[2]) / 4] : p
  })
  const [corner] = strip([line.at(-1), tip], 1.3)
  const out = {
    brow: browAt.map(([x, y]) => on(eyeX + x, browY + y)),
    fore: [on(.03, .036), on(.03, .0425)],
    mouthY,
    mouth: strip(line, 3).map(([x, y, ...rest]) => [x, y - mouthY, ...rest]),
    // 口角：線の端を支点にして、そこから外へ伸びる。仮の頭は、少し上がった口角にする。
    corner: [...line.at(-1), corner[3], mh ? corner[4] : .15, corner[5]],
    lash: [],
    wing: [],
  }
  if (!mh) return out
  // 上まぶたの縁：目の穴（面が奥へ抜ける所）の上の端。
  const top = x => {
    for (let y = .008; y >= -.006; y -= .00025) if (!(z(x, y) > .055)) return y
    return NaN
  }
  const open = []
  for (let x = eyeX - .016; x <= eyeX + .018; x += .0005) if (!Number.isNaN(top(x))) open.push(x)
  const [inner, outer] = [open[0] + .0005, open.at(-1) - .0005]
  // 縁のすぐ上の肌の点。まつげは、ここに半分うめて置く。
  const lid = (x, up = .0007) => [x - eyeX, top(x) + up, z(x, top(x) + .001)]
  const reach = (from, length, angle) => {
    const [x, y] = [from[0] + eyeX + length * Math.cos(angle), from[1] + length * Math.sin(angle)]
    return [x - eyeX, y, z(x, y)]
  }
  // 縁の点を細かく取り、段をならしてから、短い玉でつなぐ（角ばると、玉の端が毛のように飛び出す）。
  let edge = Array.from({ length: 11 }, (_, i) => lid(inner + .001 + (outer - inner - .001) * i / 10))
  for (let pass = 0; pass < 2; pass++) {
    edge = edge.map((p, i) => {
      const [a, b] = [edge[i - 1], edge[i + 1]]
      return a && b ? [p[0], (a[1] + 2 * p[1] + b[1]) / 4, (a[2] + 2 * p[2] + b[2]) / 4] : p
    })
  }
  const band = strip(edge, 2).map(part => [...part, 1])
  // 目じりの毛先：帯の端から、少しだけ外上へ続ける。女性は、その内側にもう 1 本。面に沿って 2 つに分ける。
  const flick = edge.at(-1)
  const second = edge.at(-3)
  out.lash = [...band, ...strip([flick, reach(flick, .0025, .15), reach(flick, .005, .15)], 2).map(part => [...part, .9])]
  out.wing = [...strip([second, reach(second, .004, .4)], 1.3)[0], .8]
  return out
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const round = value => JSON.stringify(value, (_, v) => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)
    .replaceAll(',', ', ').replaceAll('"', '').replaceAll(':', ': ').replaceAll('{', '{ ').replaceAll('}', ' }')
  const rows = Object.keys(lips).map(name => `  ${name}: ${round(fit(surface(skin(name)), lips[name], true))},`)
  rows.push(`  plain: ${round(fit(surface(plain()), -.0635, false))},`)
  writeFileSync(new URL('faceFit.ts', dir), `// scripts/fit-face.mjs が書き出す。手で直さない。
// 頭の面に、眉・まつげ・口・額のしわを沿わせる値。頭の関節（目の高さ）が原点で、正面は +z。左右は同じ値を使う。
// plain は glb を着せる前の仮の頭（face.ts の輪郭と髪の玉）、ほかは MakeHuman の頭。
import type { Skeleton } from './mh/skeletons.ts'

// 細い玉：[x, y, z, 面が外へ下がる角, 外上がりの傾き, 長さ, 太さの倍率]。
type Part = number[]
export type Fit = {
  // 眉・額のしわ：部品ごとの [面の奥行き, 面が外へ下がる角]。
  brow: number[][]
  fore: number[][]
  // 唇の合わせ目の高さと、合わせ目に沿う線（真ん中から片側。y は mouthY から）。
  mouthY: number
  mouth: Part[]
  // 口角：[支点の x, y, z, 角, 傾き, 長さ]。
  corner: Part
  // まつげ（x は目の中心から）：上まぶたの縁の帯と目じりの毛先。wing は女性の 2 本目。
  lash: Part[]
  wing: Part
}
export const faceFit: Record<Skeleton | 'plain', Fit> = {
${rows.join('\n')}
}
`)
}
