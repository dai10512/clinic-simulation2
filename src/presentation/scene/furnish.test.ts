/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundledCaseRepository } from '../../infrastructure/caseRepository.ts'
import { roles } from './furnish.ts'
import { benches, crosses } from './motion.ts'
import { createClinic } from './world.ts'

// 名前がずれると、エラーを出さずに代わりの形や白のまま残るので、ここで見張る。
type Gltf = { scenes: { nodes: number[] }[]; nodes: { name: string }[]; materials: { name: string }[] }

function read() {
  const file = readFileSync(join(process.cwd(), 'src/presentation/scene/furniture.glb'))
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as Gltf
}

describe('家具の glb', () => {
  const gltf = read()
  const names = new Set(gltf.scenes[0].nodes.map(i => gltf.nodes[i].name))
  const { placements } = createClinic().model

  it('置く家具が、すべて glb に入っている', () => {
    expect(placements.length).toBeGreaterThan(0)
    expect(placements.map(p => p.name).filter(name => !names.has(name))).toEqual([])
  })

  it('材質の役割に、すべて仕上げと色が決まっている', () => {
    expect(gltf.materials.map(m => m.name).filter(name => !(name in roles))).toEqual([])
    expect(placements.flatMap(p => Object.keys(p.tints)).filter(name => !(name in roles))).toEqual([])
  })
})

describe('待合', () => {
  it('症例の患者が、全員前後のベンチに座れる', () => {
    expect(bundledCaseRepository.list().length).toBeLessThanOrEqual(2 * benches.seats)
  })

  it('壁を横切る線だけを、さえぎられたとみなす', () => {
    const wall = [{ x: 0, z: 0, w: .2, d: 2 }]
    expect(crosses(wall, { x: -1, z: 0 }, { x: 1, z: 0 })).toBe(true)
    expect(crosses(wall, { x: -1, z: 0 }, { x: -.5, z: 0 })).toBe(false)
    expect(crosses(wall, { x: -1, z: 1.5 }, { x: 1, z: 1.5 })).toBe(false)
    expect(crosses(wall, { x: -1, z: 0 }, { x: 1, z: 2.4 })).toBe(false)
    expect(crosses(wall, { x: 0, z: 3 }, { x: 0, z: -3 })).toBe(true)
  })
})
