// Node 24 で、描画や外部通信なしに実際の間取りと移動処理を確かめる。
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { aisle, bedside, chair, door, free, hall, patientSeat, move, roomWidth, views } from '../src/presentation/scene/motion.ts'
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
  const queue = [[-55, 40]]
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
assert.ok(!closed(aisle.near, aisle.z), '閉じたドアを通れました')
assert.ok(!closed(chair.x, chair.z))
assert.ok(!closed(-6, -1.48))
const p = { x: -6, z: -.48 }
move(blocks, p, .5, -5)
assert.ok(p.z > -.79 && p.x > -5.51, 'カウンターに沿って滑れません')
const inside = { x: -6, z: -1.48 }
move(blocks, inside, 0, 1)
assert.ok(free(blocks, inside.x, inside.z), '家具から抜けられません')

nav.visit('ドア')
nav.keys.add('KeyW')
frames(62)
assert.ok(display.open && !display.canClose)
nav.toggleDoor()
assert.ok(display.open, '戸口で閉じました')
frames(22)
nav.cancel()
assert.ok(nav.z < .2)
const open = reach()
for (const [name, [x, z]] of Object.entries(views)) {
  if (name !== '医師席') assert.ok(open(x, z), name)
}
for (const [x, z] of [[chair.x + .63, chair.z], [1.4, 3.6], [4.1, 3.6], [-1.3, 3.5], [6.2, -1.6], [7, 1.4], [0, 15]]) {
  assert.ok(open(x, z), [x, z].join(','))
}
assert.ok(!open(aisle.near + roomWidth, aisle.z), '診察室 2 の戸を通れました')
assert.ok(open(door.x, door.z))
assert.ok(hall.south - hall.north - .2 >= 1.2 && hall.south - hall.north - .2 <= 1.5)
assert.ok(bedside.x - .42 - chair.x < 1.2 && Math.abs(bedside.z - chair.z) < .5)
assert.ok(open(bedside.x, aisle.z), '診察台の足側に通路がありません')
assert.ok(chair.z < patientSeat.z && patientSeat.z < 0)
assert.ok(aisle.far - aisle.near >= 1.4)
for (let i = 0; i <= 25; i++) assert.ok(free(blocks, aisle.near + (aisle.far - aisle.near) * i / 25, aisle.z), '歩行診察の場所')
nav.toggleDoor()
frames(30)
assert.ok(!display.open && !reach()(aisle.near, aisle.z))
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
console.log('診察室 2 の施錠、ほかの部屋と屋外への経路、衝突、引き戸、歩行場所、立ち座り、全体視点を確認しました。')
