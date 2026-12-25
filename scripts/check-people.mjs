// Node 24。実際の間取りを使い、描画なしで患者の経路と引き戸を検査する。
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { parseCase } from '../src/domain/case.ts'
import { createClinic } from '../src/presentation/scene/world.ts'
import { basket, benches, chair, door, free, front, move, patientSeat, seatAngle, views } from '../src/presentation/scene/motion.ts'
import { screen } from '../src/presentation/scene/furniture.ts'
import { People } from '../src/presentation/scene/people/people.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'

globalThis.matchMedia = () => ({ matches: false })
const dir = new URL('../src/infrastructure/cases/', import.meta.url)
const cases = readdirSync(dir).filter(name => name.endsWith('.json'))
  .map(name => parseCase(JSON.parse(readFileSync(new URL(name, dir), 'utf8'))))

function setup(data) {
  const clinic = createClinic()
  const nav = new Navigation(clinic, () => {})
  nav.people = new People(clinic.model, data, cases)
  return nav
}

const camera = new PerspectiveCamera(63, 1.4, .035, 160)
function frames(nav, count) {
  for (let i = 0; i < count; i++) nav.frame(camera, 1 / 60)
}

for (const data of cases) {
  const nav = setup(data)
  const { arrival } = nav.people
  const { body, legs } = arrival
  const { blocks, main, occupied } = nav.clinic.model
  const tote = main.getObjectByName('患者の手荷物')
  const bag = tote.position
  const screenBlock = blocks.find(b => b.x < 0 && b.x > -1 && b.d > 1 && b.w < .1)
  assert.ok(screenBlock)
  function checkBag() {
    // ついたてを曲がるとき、手に提げたかばんの四隅も通れること。
    if (body.z > door.z || body.z < -1.3 || body.x < -1) return
    for (const x of [-.07, .07]) for (const z of [-.143, .143]) {
      const corner = tote.localToWorld(new Vector3(x, -.2, z))
      assert.ok(corner.z < screenBlock.z - screenBlock.d / 2 || corner.x > screenBlock.x + screenBlock.w / 2,
        '手荷物がついたてに当たりました')
    }
  }
  // 座る場所のうち、立ち座り中だけは座面との重なりを許す。
  const obstacles = blocks.filter(b => b !== body && b !== legs)
  // 5人目からは後ろのベンチに座る。
  const row = cases.indexOf(data) >= benches.seats ? benches.back : benches.front
  const bench = obstacles.find(b => b.x === benches.x && b.z === row)
  const seat = obstacles.find(b => b.x === patientSeat.x && b.z === patientSeat.z)
  const leaving = obstacles.filter(b => b !== bench)
  const sitting = obstacles.filter(b => b !== seat)
  nav.start(true, false)
  frames(nav, 10)
  assert.equal(body.z, row)
  assert.ok(!free(blocks, legs.x, legs.z))
  const home = body.x
  nav.start(false, false)
  assert.ok(!occupied.visible && bag.x < -5)
  let crossed = false
  let putDown = false
  for (let i = 0; i < 1080; i++) {
    const previous = body.z
    frames(nav, 1)
    checkBag()
    if (bag.x === basket.x && bag.z === basket.z) {
      assert.ok(bag.y < .5)
      if (!putDown) {
        assert.ok(crossed && !arrival.seated && Math.abs(body.x - basket.x) < .03)
        camera.updateMatrixWorld()
        const grip = bag.clone().project(camera)
        assert.ok(Math.abs(grip.x) < 1 && Math.abs(grip.y) < 1, '荷物が画面外')
        putDown = true
      }
    } else assert.ok(!putDown)
    const lowering = body.x <= front.x && body.z >= front.z &&
      Math.abs((body.x - front.x) * Math.cos(seatAngle) - (body.z - front.z) * Math.sin(seatAngle)) < .001
    const active = body.x === home ? leaving : lowering ? sitting : obstacles
    assert.ok(free(active, body.x, body.z), '壁・家具・人と接触 ' + JSON.stringify(body) + JSON.stringify(active.filter(b => !free([b], body.x, body.z))))
    assert.ok(!free(blocks, body.x, body.z))
    if (previous >= door.z && body.z < door.z && Math.abs(body.x - door.x) < door.w / 2) {
      crossed = true
      assert.equal(nav.clinic.panel.x, door.x + door.w)
      nav.toggleDoor()
      frames(nav, 1)
      assert.equal(nav.clinic.panel.x, door.x + door.w)
      // 戸口で停止しても、医師が横を通れる。
      const doctor = { x: door.x - .335, z: door.z - .635 }
      move(blocks, doctor, 0, 1.8)
      assert.ok(doctor.z > door.z + .9)
    }
    assert.equal(occupied.visible, crossed)
  }
  assert.ok(crossed && putDown && arrival.seated)
  assert.equal(nav.clinic.panel.x, door.x)
  assert.equal(body.x, patientSeat.x)
  assert.equal(body.z, patientSeat.z)
  assert.ok(chair.z < legs.z && legs.z < body.z && body.z < door.z)
  camera.updateMatrixWorld()
  const interview = camera.position.clone()
  const face = new Vector3(body.x, 1.29, body.z).project(camera)
  const monitor = nav.clinic.model.computer.localToWorld(new Vector3(0, screen.rise, screen.front)).project(camera)
  assert.ok(face.x > -1 && face.x < 0 && monitor.x > 0 && monitor.x < 1)
  assert.ok(Math.abs(face.y) < 1 && Math.abs(monitor.y) < 1)
  assert.ok(Math.hypot(basket.x - body.x, basket.z - body.z) < .65)
  const patient = main.getObjectByName('患者')
  assert.equal(patient.rotation.y, Math.PI + seatAngle)
  nav.visit('全体')
  frames(nav, 1)
  const doctor = main.children.find(part => part.position.x === chair.x && part.position.z === chair.z)
  const knee = (person, side) => person.getObjectByName(side + 'の膝').getWorldPosition(new Vector3())
  for (const [a, b] of [['左', '右'], ['右', '左']]) {
    const gap = knee(doctor, a).distanceTo(knee(patient, b)) - .153
    assert.ok(gap >= .5 && gap <= .8, '膝の間隔 ' + gap)
  }
  nav.visit('医師席')
  nav.people.breathe()
  frames(nav, 140)
  let redraws = 0
  nav.setWake(() => redraws++)
  frames(nav, 5)
  assert.equal(redraws, 0)
  arrival.leave()
  for (let i = 0; i < 270 && !arrival.gone; i++) {
    frames(nav, 1)
    checkBag()
  }
  assert.ok(arrival.gone && bag.z > door.z)
  // 通常の退室・途中で飛ばす・動きを減らす場合は同じ医師席に戻る。
  for (const exit of ['退室後', '飛ばす', '省略']) {
    if (exit === '飛ばす') {
      arrival.leave()
      frames(nav, 35)
    }
    arrival.reset(false)
    frames(nav, 60)
    assert.ok(!patient.visible && !tote.visible && !occupied.visible && !arrival.exiting)
    assert.equal(nav.clinic.panel.x, door.x)
    assert.ok(camera.position.equals(interview), '退室後に肩ごしへ戻りません')
    nav.start(true, false)
    frames(nav, 1)
    assert.ok(patient.visible && tote.visible && !arrival.called && body.z === row)
    nav.start(false, false)
    frames(nav, 5)
    nav.people.seatPatient()
    frames(nav, 1)
    assert.ok(arrival.seated && occupied.visible)
  }
  console.log(data.id, '入退室・荷物・着席・描画の停止・退室の省略・再挑戦を確認')
}

const nav = setup(cases[0])
nav.start(false, false)
nav.visit('ドア')
nav.x = door.x
nav.z = door.z
frames(nav, 600)
const { arrival } = nav.people
const before = arrival.body.z
frames(nav, 45)
assert.ok(before > door.z && before === arrival.body.z, '医師の前で待たない')
nav.visit('医師席')
frames(nav, 600)
assert.ok(arrival.seated)
for (const view of Object.keys(views)) {
  const test = setup(cases[0])
  test.start(false, false)
  test.visit(view)
  frames(test, 1080)
  assert.ok(test.people.arrival.seated, view + 'の撮影位置が通行を妨げています')
}
for (const reduced of [true, false]) {
  const test = setup(cases[0])
  test.reduced.matches = reduced
  test.start(false, !reduced)
  frames(test, 1)
  assert.ok(test.people.arrival.seated && test.clinic.model.occupied.visible)
  assert.equal(test.clinic.model.main.getObjectByName('患者の手荷物').position.z, basket.z)
}
console.log('医師とのすれ違い・撮影位置・動きを減らす設定・判断からの復帰を確認')
