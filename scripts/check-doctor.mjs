// Node 24。実際に描く医師のメッシュを含め、視線・関節・カメラの通り道を確認する。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'
import { People } from '../src/presentation/scene/people/people.ts'
import { chair, views } from '../src/presentation/scene/motion.ts'
import { screen } from '../src/presentation/scene/furniture.ts'
import { interaction } from '../src/presentation/scene/interaction.ts'
import './visibility.mjs'

globalThis.matchMedia = () => ({ matches: false })
const dir = new URL('../src/infrastructure/cases/', import.meta.url)
const cases = readdirSync(dir).filter(name => name.endsWith('.json'))
  .map(name => JSON.parse(readFileSync(new URL(name, dir), 'utf8')))
const clinic = createClinic()
const { model } = clinic
const nav = new Navigation(clinic, () => {})
nav.people = new People(model, cases[0], cases)
model.bake()
const doctor = model.main.getObjectByName('医師')
const patient = model.main.getObjectByName('患者')
const camera = new PerspectiveCamera(63, 1.4, .035, 160)
const ray = new Raycaster()
const point = new Vector3()

function frames(count) {
  for (let i = 0; i < count; i++) nav.frame(camera, 1 / 60)
  model.main.updateMatrixWorld()
  camera.updateMatrixWorld()
}

function unobstructed(name) {
  patient.getObjectByName(name).getWorldPosition(point)
  if (doctor.visible) {
    ray.set(camera.position, point.clone().sub(camera.position).normalize())
    ray.far = camera.position.distanceTo(point)
    assert.ok(!ray.intersectObject(doctor).length, name + ' が医師に隠れています')
  }
  point.project(camera)
  assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1, name + ' が画面外')
}

nav.start(false, true)
frames(30)
assert.ok(nav.view === '肩ごし' && doctor.visible && model.seat.visible)
assert.ok(doctor.getObjectsByProperty('castShadow', true).length > 0)
const original = camera.position.clone()
const arm = doctor.getObjectByName('左の肘')
const leg = doctor.getObjectByName('左の膝')
const seated = leg.rotation.x
let opened = false
const actions = interaction(nav, camera, () => { opened = true })
for (const ratio of [.8, 1, 1.4, 2.1]) {
  camera.aspect = ratio
  camera.updateProjectionMatrix()
  frames(1)
  for (const side of ['左', '右']) {
    for (const joint of ['目', '肩', '手首']) unobstructed(side + 'の' + joint)
  }
  const monitor = model.computer.localToWorld(new Vector3(0, screen.rise, screen.front)).project(camera)
  assert.ok(Math.abs(monitor.x) < 1)
  opened = false
  actions.click(monitor.x, monitor.y)
  assert.ok(opened)
}
nav.setChart(true)
frames(30)
assert.ok(doctor.rotation.y < -1)
nav.setChart(false)
frames(30)
nav.firstPerson()
frames(1)
assert.ok(!doctor.visible && camera.position.z > original.z && camera.position.z < chair.z)
frames(30)
assert.equal(camera.position.z, chair.z)
nav.reduced.matches = true
nav.select('肩ごし')
frames(1)
assert.ok(doctor.visible && original.equals(camera.position))
nav.reduced.matches = false
for (const [action, parts] of [
  ['rest_tremor', ['右の手首']], ['arm_flex', ['右の肘', '右の手首']],
  ['reflex_normal', ['右の膝', '左の膝', '右の足首', '左の足首']],
  ['gait_shuffling', ['腰', '左の目', '右の足首', '左の足首']],
]) {
  nav.play(action, 'finding')
  frames(30)
  const angle = arm.rotation.x
  for (let i = 0; i < 55; i++) {
    frames(6)
    for (const name of parts) unobstructed(name)
    if (action === 'arm_flex' && i === 10) assert.notEqual(arm.rotation.x, angle)
  }
}
nav.play('none')
frames(350)
nav.toggleSeat()
frames(12)
assert.ok(doctor.position.x > chair.x && leg.rotation.x < seated)
frames(30)
assert.equal(doctor.position.x, nav.x)
nav.visit('廊下')
frames(30)
const facing = camera.getWorldDirection(new Vector3())
const before = doctor.position.clone()
nav.keys.add('KeyW')
frames(12)
const delta = doctor.position.clone().sub(before)
assert.ok(Math.abs(delta.x * facing.z - delta.z * facing.x) < .0001)
assert.ok(delta.dot(facing) > .3 && leg.rotation.x > .01)
nav.cancel()
frames(30)
for (const name of Object.keys(views)) {
  nav.visit(name)
  for (let i = 0; i < 48; i++) {
    nav.rotate(Math.PI / .12, 0)
    frames(1)
    const { x, z } = camera.position
    assert.ok(doctor.visible)
    assert.ok(model.cameraBlocks.every(b => Math.abs(x - b.x) > b.w / 2 + .04 ||
      Math.abs(z - b.z) > b.d / 2 + .04), name + ' で壁や家具に接触')
  }
}
model.dispose()
console.log('肩ごし・目線の切り替え、歩行・着席・パソコンへの向き、影、診察の視線と壁際の旋回を確認')
