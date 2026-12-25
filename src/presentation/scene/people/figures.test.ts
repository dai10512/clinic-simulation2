/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 人の体（figures.glb）の面が外を向いているかを見張る。内向きの面は描かれず、体が透けて見える。
type Gltf = {
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[]
  bufferViews: { byteOffset?: number }[]
  materials: { name: string }[]
  meshes: { name: string; primitives: { attributes: { POSITION: number }; indices: number; material: number }[] }[]
}

function read() {
  const file = readFileSync(join(process.cwd(), 'src/presentation/scene/people/figures.glb'))
  const size = file.readUInt32LE(12)
  return { gltf: JSON.parse(file.toString('utf8', 20, 20 + size)) as Gltf, data: file.subarray(20 + size + 8) }
}

// つながった部品ごとに、向きの付いた体積を足す。外向きなら正になる。
function volumes(points: number[][], triangles: number[][]) {
  const parent = new Map<string, string>()
  const find = (key: string): string => {
    let k = key
    while ((parent.get(k) ?? k) !== k) k = parent.get(k)!
    parent.set(key, k)
    return k
  }
  const key = (i: number) => points[i].map(v => v.toFixed(5)).join()
  for (const [a, b, c] of triangles) {
    parent.set(find(key(a)), find(key(b)))
    parent.set(find(key(b)), find(key(c)))
  }
  const groups = new Map<string, number[][]>()
  for (const t of triangles) {
    const root = find(key(t[0]))
    const group = groups.get(root)
    if (group) group.push(t)
    else groups.set(root, [t])
  }
  return [...groups.values()].map(group => {
    const all = group.flat()
    const center = [0, 1, 2].map(k => all.reduce((sum, i) => sum + points[i][k], 0) / all.length)
    return group.reduce((sum, t) => {
      const [a, b, c] = t.map(i => points[i].map((v, k) => v - center[k]))
      return sum + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0])
        + a[2] * (b[0] * c[1] - b[1] * c[0])
    }, 0)
  })
}

describe('人の体の glb', () => {
  it('すべての部品の面が外を向いている（透けて見えない）', () => {
    const { gltf, data } = read()
    const start = (i: number) =>
      (gltf.bufferViews[gltf.accessors[i].bufferView].byteOffset ?? 0) + (gltf.accessors[i].byteOffset ?? 0)
    const inward: string[] = []
    for (const mesh of gltf.meshes) for (const p of mesh.primitives) {
      const at = start(p.attributes.POSITION)
      const points = Array.from({ length: gltf.accessors[p.attributes.POSITION].count },
        (_, i) => [0, 4, 8].map(o => data.readFloatLE(at + i * 12 + o)))
      const from = start(p.indices)
      const wide = gltf.accessors[p.indices].componentType === 5125
      const index = (i: number) => wide ? data.readUInt32LE(from + i * 4) : data.readUInt16LE(from + i * 2)
      const triangles = Array.from({ length: gltf.accessors[p.indices].count / 3 },
        (_, i) => [index(i * 3), index(i * 3 + 1), index(i * 3 + 2)])
      if (volumes(points, triangles).some(v => v <= 0)) inward.push(`${mesh.name}/${gltf.materials[p.material].name}`)
    }
    expect(inward).toEqual([])
  }, 30000)
})
