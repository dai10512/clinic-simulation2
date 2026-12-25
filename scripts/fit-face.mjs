// Node 24。MakeHuman の頭（mh/*.glb）の面を測り、眉・口・額のしわを面に沿わせる値を
// src/presentation/scene/people/faceFit.ts に書き出す。頭の形（people_mh.py）を変えたら、もう一度走らせる。
//   node scripts/fit-face.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const dir = new URL('../src/presentation/scene/people/', import.meta.url)
const joints = JSON.parse(readFileSync(new URL('mh/joints.json', dir), 'utf8'))
// 口の高さの見当（上下の唇の合わせ目）。この近くで、いちばん奥まった高さを探す。
const lips = { man: -.076, woman: -.064, older_man: -.076, older_woman: -.064, doctor: -.076 }
// face.ts と同じ並び：眉の玉の横の位置（目の中心から）と高さ、口の線の横の位置。
export const browAt = [[-.012, -.0008], [-.004, 0], [.0055, -.0002], [.0135, -.002]]
export const eyeX = .031
export const browY = .021

// 頭の関節（目の高さ）を原点にした、肌の三角形。
function skin(name) {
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
  for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
    if (gltf.materials[p.material]?.name !== 'skin') continue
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

export function fit(name) {
  const z = surface(skin(name))
  // 面が外へ向かって奥へ下がる角（部品を y 軸で回す角）。
  const turn = (x, y) => Math.atan2(z(x - .004, y) - z(x + .004, y), .008)
  const on = (x, y) => [z(x, y), turn(x, y)]
  // 唇の合わせ目：見当の上下 4mm で、いちばん奥まった高さ（すき間があれば、その高さ）。
  let mouthY = lips[name]
  let deepest = Infinity
  for (let y = lips[name] + .004; y >= lips[name] - .004; y -= .0005) {
    const depth = [.0005, .004, .008].reduce((sum, x) => sum + (z(x, y) || 0), 0)
    if (depth < deepest) [deepest, mouthY] = [depth, y]
  }
  // 口の線は、合わせ目の上下の唇のうち低い方の面に置く。横から見て、唇より前へ出ない。
  const lip = x => Math.min(z(x, mouthY + .003), z(x, mouthY - .003))
  const slope = x => Math.atan2(lip(x - .004) - lip(x + .004), .008)
  return {
    brow: browAt.map(([x, y]) => on(eyeX + x, browY + y)),
    mouthY,
    mouth: [lip(.0005), lip(.011), slope(.011)],
    corner: [lip(.021), slope(.021)],
    fore: [on(.03, .036), on(.03, .0425)],
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const round = value => JSON.stringify(value, (_, v) => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v)
    .replaceAll(',', ', ').replaceAll('"', '').replaceAll(':', ': ').replaceAll('{', '{ ').replaceAll('}', ' }')
  const rows = Object.keys(lips).map(name => `  ${name}: ${round(fit(name))},`)
  writeFileSync(new URL('faceFit.ts', dir), `// scripts/fit-face.mjs が書き出す。手で直さない。
// MakeHuman の頭の面に、眉・口・額のしわを沿わせる値。頭の関節（目の高さ）が原点で、正面は +z。
// brow・fore は部品ごとの [面の奥行き, 面が外へ下がる角]、mouth は [真ん中の奥行き, 左右の奥行き, 左右の角]、
// corner は口角の [奥行き, 角]、mouthY は唇の合わせ目の高さ。左右は同じ値を使う。
export const faceFit = {
${rows.join('\n')}
}
`)
}
