// Node 24 で、描画や外部通信なしに実際の間取りと移動処理を確かめる。
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { obstructed } from './visibility.mjs'
import { aisle, bedside, chair, counterAt, divider, door, free, hall, patientSeat, move, riseOffset, roomWidth, roomX, views } from '../src/presentation/scene/motion.ts'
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
    assert.ok(Math.abs(x) < 150 && z < 215 && z > -110, '敷地を越えました')
    seen.add(name)
    queue.push([x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1])
  }
  // 格子の間にある点は、囲む4点のどれかに届けば届いたとみなす。
  return (x, z) => [Math.floor, Math.ceil].some(fx => [Math.floor, Math.ceil].some(fz =>
    seen.has(fx(10 * x - 1e-9) + ',' + fz(10 * z - 1e-9))))
}

const closed = reach()
assert.ok(!closed(aisle.far, aisle.z), '閉じたドアを通れました')
assert.ok(!closed(chair.x, chair.z))
assert.ok(!closed(counterAt.x + .5, counterAt.z))
const p = { x: -6, z: -.48 }
move(blocks, p, .5, -5)
assert.ok(p.z > counterAt.z + .69 && p.x > -5.51, 'カウンターに沿って滑れません')
const inside = { x: counterAt.x + .5, z: counterAt.z }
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
assert.ok(nav.z < door.z - .4)
const open = reach()
for (const [name, [x, z]] of Object.entries(views)) {
  if (name !== '医師席') assert.ok(open(x, z), name)
}
for (const [x, z] of [[chair.x + riseOffset, chair.z], [1.9, 4.3], [5.1, 4.3], [-1.2, 4.3], [7.7, -1.9], [8.6, 2.05], [0, 15]]) {
  assert.ok(open(x, z), [x, z].join(','))
}
assert.ok(!open(door.x + roomWidth, door.z), '診察室 2 の戸を通れました')
assert.ok(open(door.x + roomWidth, door.z - .46), '奥から診察室 2 に行けません')
assert.ok(!open(divider.x, aisle.z))
const staff = { x: chair.x + riseOffset, z: chair.z }
const around = staff.z - (divider.end - .54)
move(blocks, staff, 0, -around)
move(blocks, staff, 2 * (divider.x - staff.x), 0)
move(blocks, staff, 0, around)
assert.ok(Math.abs(staff.x - roomX(chair.x + riseOffset, false)) < .01 && Math.abs(staff.z - chair.z) < .01)
clinic.model.bake()
clinic.model.main.updateMatrixWorld()
for (const active of [true, false]) {
  const eye = new Vector3(roomX(patientSeat.x, active), 1.29, patientSeat.z)
  for (const { x, z } of [patientSeat, chair, bedside]) {
    const target = new Vector3(roomX(x, !active), 1.29, z)
    assert.ok(obstructed(clinic.model, eye, target), '隣の診察室が見えます')
  }
}
assert.ok(open(door.x, door.z) && open(aisle.far, aisle.z))
assert.ok(hall.south - hall.north - .2 >= 1.5 && hall.south - hall.north - .2 <= 1.8)
for (const active of [true, false]) {
  assert.ok(Math.abs(roomX(bedside.x, active) - divider.x) < .6)
  assert.ok(!free(blocks, roomX(bedside.x, active), bedside.z))
  assert.ok(open(roomX(bedside.x, active), divider.end - .5))
}
assert.ok(chair.z < patientSeat.z && patientSeat.z < 0)
assert.ok(aisle.far - aisle.near >= 1.4)
for (let i = 0; i <= 25; i++) assert.ok(free(blocks, aisle.near + (aisle.far - aisle.near) * i / 25, aisle.z), '歩行診察の場所')
nav.toggleDoor()
frames(30)
assert.ok(!display.open && !reach()(aisle.far, aisle.z))
nav.visit('医師席')
frames(1)
assert.equal(display.view, '肩ごし')
assert.ok(camera.position.y > 1.21 && camera.position.z < chair.z)
nav.firstPerson()
frames(24)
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
console.log('職員通路・仕切り・診察室 2 の閉じた戸、ほかの部屋と屋外への経路、衝突、引き戸、歩行場所、立ち座り、全体視点を確認しました。')
