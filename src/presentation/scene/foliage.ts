import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from 'three'

// タッチ端末では葉の数を減らして、負担を抑える。
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

// 葉の茂みひとつ（直径 1）。内側の丸い芯のまわりに小さな葉を散らし、輪郭をほぐす。
// 芯も玉に見えないようにでこぼこにし、葉は奥から外まで深さを変えて付ける。uv は (外側ほど1, 葉ごとの明るさ)。
// 葉の面の向きには芯の丸みの向きを使い、茂み全体でひとつの柔らかい陰影にする。
export function foliage() {
  const position: number[] = []
  const normal: number[] = []
  const shade: number[] = []
  const core = new IcosahedronGeometry(.41, 2)
  const p = core.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3().fromBufferAttribute(p, i)
    v.normalize()
    const lump = .345 + .05 * Math.sin(v.x * 7 + v.y * 4) + .045 * Math.sin(v.z * 8 - v.y * 6 + 1)
    position.push(v.x * lump, v.y * lump, v.z * lump)
    shade.push(.1, .4)
    normal.push(v.x, v.y, v.z)
  }
  core.dispose()
  let seed = 977
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const count = coarse ? 90 : 340
  const up = new Vector3(0, 1, 0)
  for (let i = 0; i < count; i++) {
    // 球の面に、らせんでむらなく並べてから少しずらす。
    const y = 1 - 2 * (i + .5) / count
    const turn = i * 2.39996 + rand() * .5
    const flat = Math.sqrt(1 - y * y)
    const out = new Vector3(Math.sin(turn) * flat, y, Math.cos(turn) * flat)
    const side = new Vector3().crossVectors(up, out).normalize()
    const rise = new Vector3().crossVectors(out, side)
    // 葉の伸びる向き：面に沿ってばらばらに、外へ少し起こす。
    const spin = rand() * Math.PI * 2
    const along = side.clone().multiplyScalar(Math.cos(spin)).addScaledVector(rise, Math.sin(spin))
    const across = new Vector3().crossVectors(out, along)
    along.addScaledVector(out, .25 + rand() * .75).normalize()
    const long = (coarse ? .17 : .1) * (.7 + rand() * .7)
    const wide = long * .3
    // 外へ行くほど少なくし、輪郭に枝先のばらつきを出す。
    const lump = .05 * Math.sin(out.x * 7 + out.y * 4) + .045 * Math.sin(out.z * 8 - out.y * 6 + 1)
    const deep = rand()
    const reach = .33 + lump + .19 * deep ** 1.4
    const glow = rand()
    const at = out.clone().multiplyScalar(reach)
    const tip = at.clone().addScaledVector(along, long)
    const middle = at.clone().addScaledVector(along, long * .45)
    const left = middle.clone().addScaledVector(across, wide)
    const right = middle.clone().addScaledVector(across, -wide)
    const face = out.clone().addScaledVector(along, .35 * (rand() - .5)).normalize()
    for (const v of [at, right, tip, at, tip, left]) {
      position.push(v.x, v.y, v.z)
      normal.push(face.x, face.y, face.z)
      shade.push(v === at ? .25 + .5 * deep : .45 + .55 * deep, glow)
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(position, 3))
  shape.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  shape.setAttribute('uv', new Float32BufferAttribute(shade, 2))
  return shape
}
