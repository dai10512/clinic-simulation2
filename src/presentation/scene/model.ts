import {
  Box3, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group,
  IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Object3D, PlaneGeometry,
  SphereGeometry, TorusGeometry, Vector2, MeshStandardMaterial,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Block } from './motion.ts'
import { finish } from './finishes.ts'
import { foliage } from './foliage.ts'

import { steel, white } from './palette.ts'
export { ink, mint, steel, teal, white } from './palette.ts'
export const half = Math.PI / 2

// 反った細い毛。左右を入れ替えても見えるよう、表と裏の両方の面を持つ。
function hair() {
  const shape = new BufferGeometry()
  const rows = [[-.5, .32, 0], [-.18, .5, .1], [.18, .36, .5], [.5, 0, 1.3]]
  // 高さは毛の太さを 1 とした値。反りは太さの約2倍。
  shape.setAttribute('position', new Float32BufferAttribute(rows.flatMap(([x, half, bend]) =>
    [x, -bend * 1.6 - half, 0, x, -bend * 1.6 + half, 0]), 3))
  shape.setAttribute('normal', new Float32BufferAttribute(rows.flatMap(() => [0, 0, 1, 0, 0, 1]), 3))
  const front = [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5, 5, 6, 7]
  shape.setIndex([...front, ...front.toReversed()])
  return shape
}

type Batch = { geometry: BufferGeometry; surface: string; fallback: string; items: { matrix: Matrix4; tint: string }[] }
// Blender で作った家具を置く場所。読み込むまでは、同じ場所に箱を組んだ代わりの形を出す。
export type Placement = { name: string; parent: Group; matrix: Matrix4; tints: Record<string, string> }

// 屋根・引き戸・医師席・人物の関節を独立して扱い、同じ形と仕上げをまとめて描く。
export class Model {
  main = new Group()
  roof = new Group()
  panel = new Group()
  seat = new Group()
  computer = new Group()
  switchPlate = new Group()
  occupied = new Group()
  blocks: Block[] = []
  cameraBlocks: Block[] = []
  // 向こう側の人の番号を隠し、呼べなくする壁と診察室の戸。
  walls: Block[] = []
  placements: Placement[] = []
  private fallback = ''
  private current = this.main
  private batches = new Map<Group, Map<string, Batch>>()
  private materials = new Map<string, ReturnType<typeof finish>>()
  private shapes = new Map<string, BufferGeometry>()
  private shape = new Object3D()
  private origin = new Object3D()

  constructor() {
    this.main.add(this.roof, this.panel, this.seat, this.computer, this.switchPlate, this.occupied)
    this.occupied.visible = false
  }

  part<T>(parent: Group, build: () => T) {
    const previous = this.current
    this.current = parent
    const result = build()
    this.current = previous
    return result
  }

  at(x: number, z: number, angle: number, build: () => void) {
    const parent = this.origin.matrix.clone()
    this.origin.position.set(x, 0, z)
    this.origin.rotation.y = angle
    this.origin.updateMatrix()
    this.origin.matrix.premultiply(parent)
    build()
    this.origin.matrix.copy(parent)
  }

  // build で組む形は代わりの形として、家具の glb を読み込んだあとに隠す。
  // 原点からずらすときと、植物のように大きさを変えるときだけ、位置と倍率を渡す。
  asset(name: string, tints: Record<string, string>, build: () => void, x = 0, y = 0, z = 0, scale = 1) {
    const matrix = new Matrix4().makeScale(scale, scale, scale).setPosition(x, y, z).premultiply(this.origin.matrix)
    this.placements.push({ name, parent: this.current, matrix, tints })
    const previous = this.fallback
    this.fallback = name
    build()
    this.fallback = previous
  }

  surface(kind: string) {
    let material = this.materials.get(kind)
    if (!material) this.materials.set(kind, material = finish(kind))
    return material
  }

  private put(key: string, create: () => BufferGeometry, tint: string, surface: string,
    x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    const obj = this.shape
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.updateMatrix()
    const matrix = obj.matrix.clone().premultiply(this.origin.matrix)
    let list = this.batches.get(this.current)
    if (!list) this.batches.set(this.current, list = new Map())
    // 脚・取っ手・水栓などのステンレスは形にかかわらずまとめる。
    if (tint === steel) surface = 'metal'
    // 床の影と操作の印は、家具を差し替えても残す。
    const fallback = surface === 'shade' || surface === 'mark' ? '' : this.fallback
    const id = key + '/' + surface + '/' + fallback
    let batch = list.get(id)
    if (!batch) {
      let geometry = this.shapes.get(key)
      if (!geometry) this.shapes.set(key, geometry = create())
      list.set(id, batch = { geometry, surface, fallback, items: [] })
    }
    batch.items.push({ matrix, tint })
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, surface = 'matte', angle = 0) {
    this.put('box', () => new BoxGeometry(), tint, surface, x, y, z, w, h, d, angle)
  }

  oak(x: number, y: number, z: number, w: number, h: number, d: number, tint = white) {
    this.box(x, y, z, w, h, d, tint, 'oak')
  }

  soft(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, radius = .035, rx = 0, surface = 'plastic') {
    this.put([w, h, d, radius].join(','), () => new RoundedBoxGeometry(w, h, d, 2, radius),
      tint, surface, x, y, z, 1, 1, 1, 0, rx)
  }

  ball(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, ry = 0, rz = 0) {
    this.put('ball', () => new SphereGeometry(.5, 14, 10), tint, 'matte', x, y, z, w, h, d, ry, 0, rz)
  }

  // 目玉。白目・虹彩・瞳は材質（detail.ts の eye）で描く。
  eye(w: number, h: number, d: number, ry: number) {
    this.put('eye', () => new SphereGeometry(.5, 24, 16), white, 'eye', 0, 0, 0, w, h, d, ry)
  }

  // 眉の毛1本。根元（-x）から毛先（+x）へ細くなり、少し反る。w を負にすると左右が入れ替わる。
  stroke(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, ry: number, rz: number) {
    this.put('毛', hair, tint, 'matte', x, y, z, w, h, d, ry, 0, rz)
  }

  // 高さごとの半径から、顔や服の丸みを作る。
  contour(profile: number[][], depth: number, tint: string) {
    this.put('輪郭' + profile.join(), () => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 32),
      tint, 'matte', 0, 0, 0, 1, 1, depth)
  }

  collar(tint: string) {
    this.put('襟', () => {
      const shape = new BufferGeometry()
      const bands = [[.076, .481, .077], [.082, .461, .128], [.064, .42, .145], [.006, .317, .145]]
      shape.setAttribute('position', new Float32BufferAttribute(bands.flatMap(([x, y, z]) => [-x, y, z, x, y, z]), 3))
      shape.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5, 5, 6, 7])
      shape.computeVertexNormals()
      return shape
    }, tint, 'matte', 0, 0, 0, 1, 1, 1)
  }

  glasses(x: number, y: number, z: number, tint: string) {
    this.put('眼鏡', () => new TorusGeometry(.039, .0038, 6, 28), tint, 'matte', x, y, z, 1, .79, 1)
  }

  // 遠くの林。葉は見えないので、丸い形のまま描く。
  grove(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, angle: number) {
    this.put('grove', () => {
      const shape = new IcosahedronGeometry(.5, 3)
      const uv = shape.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, .72, .5)
      return shape
    }, tint, 'leaf', x, y, z, w, h, d, angle)
  }

  bush(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, angle: number) {
    this.put('bush', foliage, tint, 'leaf', x, y, z, w, h, d, angle)
  }

  rod(x: number, y: number, z: number, diameter: number, height: number, tint: string, rx = 0, rz = 0, taper = 1) {
    this.put('rod' + taper, () => new CylinderGeometry(.5, .5 * taper, 1, 24), tint, 'matte',
      x, y, z, diameter, height, diameter, 0, rx, rz)
  }

  face(x: number, y: number, z: number, w: number, h: number, surface: string, angle = 0, rx = 0) {
    this.put('face', () => new PlaneGeometry(), white, surface, x, y, z, w, h, 1, angle, rx)
  }

  mark(x: number, y: number, z: number, angle = 0) {
    this.face(x, y, z, .139, .139, 'mark', angle)
  }

  label(text: string, x: number, y: number, z: number, w: number, h: number, angle = 0) {
    this.face(x, y, z, w, h, 'sign:' + text, angle)
  }

  // 当たり判定は水平な床に沿った、家具の外寸で取る。
  block(x: number, z: number, w: number, d: number, shadow = true) {
    const m = this.origin.matrix.elements
    this.blocks.push({
      x: m[0] * x + m[8] * z + m[12], z: m[2] * x + m[10] * z + m[14],
      w: Math.abs(m[0] * w) + Math.abs(m[8] * d), d: Math.abs(m[2] * w) + Math.abs(m[10] * d),
    })
    if (shadow) this.face(x, .009, z, w * 1.55 + .2, d * 1.55 + .2, 'shade', 0, -half)
  }

  bake() {
    const color = new Color()
    const bounds = new Box3()
    this.computer.updateMatrix()
    for (const [parent, batches] of this.batches) {
      for (const { geometry, surface, fallback, items } of batches.values()) {
        const material = this.surface(surface)
        const mesh = new InstancedMesh(geometry, material, items.length)
        if (fallback) mesh.name = '代わり:' + fallback
        mesh.castShadow = !material.transparent && !('isMeshBasicMaterial' in material)
        mesh.receiveShadow = !material.transparent
        items.forEach(({ matrix, tint }, i) => {
          // 頭の高さにある壁・家具の外寸だけを組み立て時に残す。低い椅子や机の上は通れる。
          if (parent === this.main || parent === this.computer) {
            if (!geometry.boundingBox) geometry.computeBoundingBox()
            bounds.copy(geometry.boundingBox!).applyMatrix4(matrix)
            if (parent === this.computer) bounds.applyMatrix4(parent.matrix)
            const { min, max } = bounds
            if (max.y > 1.17 && min.y < 2.15) {
              const block = { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, w: max.x - min.x, d: max.z - min.z }
              this.cameraBlocks.push(block)
              if (surface === 'wall') this.walls.push(block)
            }
          }
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, color.set(tint))
        })
        parent.add(mesh)
      }
    }
    this.batches.clear()
  }

  // 部屋を写した環境光があるときだけ、金属を本来の金属らしい映り込みにする。
  polish(on: boolean) {
    const material = this.materials.get('metal')
    if (material instanceof MeshStandardMaterial) material.metalness = on ? .6 : .28
  }

  dispose() {
    this.main.traverse(obj => {
      if (obj instanceof InstancedMesh) obj.dispose()
    })
    for (const shape of this.shapes.values()) shape.dispose()
    for (const material of this.materials.values()) {
      material.map?.dispose()
      material.dispose()
    }
  }
}
