// Node 24 で、描画や外部通信なしに実際の間取りと移動処理を確かめる。
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { aisle, chair, free, patientSeat, move, views } from '../src/presentation/scene/motion.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'

const clinic = createClinic()
const { blocks } = clinic.model
const camera = new PerspectiveCamera()
globalThis.matchMedia = () => ({ matches: false })
let display
const nav = new Navigation(clinic, value => { display = value })

function frames(n) {
  for (let i = 0; i < n; i++) nav.frame(camera, 1 / 60)
}

// 10cm ごとの格子を歩き、待合からつながっている場所を調べる。
function reach() {
  const seen = new Set()
  const queue = [[-55, 50]]
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i]
    const name = x + ',' + z
    if (seen.has(name) || !free(blocks, x / 10, z / 10)) continue
    assert.ok(Math.abs(x) < 130 && z < 200 && z > -110, '敷地を越えました')
    seen.add(name)
    queue.push([x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1])
  }
  return (x, z) => seen.has(Math.round(10 * x) + ',' + Math.round(10 * z))
}

const closed = reach()
assert.ok(!closed(0, -2), '閉じたドアを通れました')
assert.ok(!closed(chair.x, chair.z))
assert.ok(!closed(-6, -2.53))
const p = { x: -6, z: -1.2 }
move(blocks, p, .5, -5)
assert.ok(p.z > -1.86 && p.x > -5.51, 'カウンターに沿って滑れません')
const inside = { x: -6, z: -2.53 }
move(blocks, inside, 0, 1)
assert.ok(free(blocks, inside.x, inside.z), '家具から抜けられません')

nav.visit('ドア')
nav.keys.add('KeyW')
frames(64)
assert.ok(display.open && !display.canClose)
nav.toggleDoor()
assert.ok(display.open, '戸口で閉じました')
frames(36)
nav.cancel()
assert.ok(nav.z < .2)
const open = reach()
for (const [name, [x, z]] of Object.entries(views)) {
  if (name !== '医師席') assert.ok(open(x, z), name)
}
for (const [x, z] of [[chair.x + .63, chair.z], [7.4, 4], [-1, 4], [6, -2], [7, 1.6], [0, 15]]) {
  assert.ok(open(x, z), [x, z].join(','))
}
assert.ok(chair.z < patientSeat.z && patientSeat.z < 0)
assert.ok(aisle.far - aisle.near >= 1.4)
for (let i = 0; i <= 25; i++) assert.ok(free(blocks, aisle.near + (aisle.far - aisle.near) * i / 25, aisle.z), '歩行診察の場所')
nav.toggleDoor()
frames(30)
assert.ok(!display.open && !reach()(0, -2))
nav.visit('医師席')
frames(1)
assert.equal(camera.position.y, 1.21)
nav.walk(0, -1)
frames(80)
assert.ok(!display.sitting && camera.position.y === 1.6 && nav.z > chair.z + .45)
nav.visit('全体')
frames(1)
assert.ok(!clinic.model.roof.visible)
nav.toggleRoof()
frames(1)
assert.ok(clinic.model.roof.visible)
nav.firstPerson()
frames(1)
assert.equal(camera.position.x, nav.x)
console.log('全室と屋外への経路、衝突、引き戸、歩行場所、立ち座り、全体視点を確認しました。')
