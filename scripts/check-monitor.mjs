// Node 24。描画なしで実際のモニターの面とカルテの四隅を照合する。
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { MonitorView } from '../src/presentation/scene/monitorView.ts'
import { bedside, benches, chair, divider, door, hall, patientSeat, roomWidth } from '../src/presentation/scene/motion.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'
import { interaction } from '../src/presentation/scene/interaction.ts'
import { obstructed } from './visibility.mjs'

globalThis.matchMedia = () => ({ matches: false })
const clinic = createClinic()
const { model } = clinic
model.bake()
model.main.updateMatrixWorld()
const nav = new Navigation(clinic, () => {})
nav.start(false, false)
const camera = new PerspectiveCamera(63, 1, .035, 160)
const monitor = new MonitorView(model.computer)
const display = model.computer.children.find(mesh => mesh.geometry.type === 'PlaneGeometry')
const matrix = new Matrix4()
display.getMatrixAt(0, matrix)
matrix.premultiply(display.matrixWorld)
const center = new Vector3().setFromMatrixPosition(matrix)
const ray = new Raycaster()
let view = 'room'
let calls = 0
const actions = interaction(nav, camera, () => calls++)

// 左の作業の欄または下のシートを除いた領域を想定する（上の帯・下の注意書きの帯はない）。
for (const [width, height, left, top, right, bottom] of [
  [1280, 800, 522, 18, 18, 18], [900, 600, 406, 10, 10, 10], [1024, 768, 409, 10, 10, 10],
  [1920, 1080, 534, 22, 22, 22], [900, 1200, 406, 10, 10, 10],
  [390, 844, 8, 62, 8, 678], [844, 390, 388, 4, 4, 4],
]) {
  const canvas = { width, height, left: 0, top: 0 }
  const area = { width: width - left - right, height: height - top - bottom, left, top }
  function frame(active, reduced = false) {
    camera.setViewOffset(area.width, area.height, -left, -top, width, height)
    nav.frame(camera, 1 / 60)
    monitor.frame(camera, canvas, area, 1 / 60, active, reduced, state => { view = state })
    camera.updateMatrixWorld()
  }

  frame(false)
  const initial = camera.matrixWorld.clone()
  const coords = center.clone().project(camera)
  // 受付中には押せない。入室後はクリックと照準のどちらでも開ける。
  calls = 0
  actions.click(coords.x, coords.y)
  assert.equal(calls, 0)
  nav.people = { arrival: { called: true }, exam: {} }
  actions.click(coords.x, coords.y)
  assert.equal(calls, 1)
  // 操作欄の外の中央にモニターを合わせる。画面全体の中央とは異なる。
  camera.lookAt(center)
  camera.updateMatrixWorld()
  const aim = center.clone().project(camera)
  assert.ok(Math.abs((1 + aim.x) * width / 2 - left - area.width / 2) < .01)
  assert.ok(Math.abs((1 - aim.y) * height / 2 - top - area.height / 2) < .01)
  nav.aim()
  assert.equal(nav.target, 'カルテを開く')
  actions.key()
  assert.equal(calls, 2)
  nav.setLocked(true)
  nav.aim()
  assert.equal(nav.target, undefined)
  nav.setLocked(false)
  nav.people = undefined
  if (width < 900 || height < 600) continue
  for (let i = 0; i < 6; i++) frame(true)
  assert.equal(view, 'moving')
  for (let i = 0; i < 10; i++) frame(false)
  assert.equal(view, 'room')
  assert.deepEqual(camera.matrixWorld, initial)
  for (let i = 0; i < 32; i++) frame(true)
  assert.ok(view.top > top && view.left > left && view.left + view.width < left + area.width && view.top + view.height < height - bottom)
  for (const x of [-.5, .5]) for (const y of [-.5, .5]) {
    const p = new Vector3(x, y, 0).applyMatrix4(matrix).project(camera)
    assert.ok(Math.abs((1 + p.x) * width / 2 - view.left - (x + .5) * view.width) < .501)
    assert.ok(Math.abs((1 - p.y) * height / 2 - view.top - (.5 - y) * view.height) < .501)
    ray.setFromCamera(new Vector2(p.x * .999, p.y * .999), camera)
    const hit = ray.intersectObject(model.main).find(h => h.object.parent.visible)
    assert.ok(hit.object === display, 'モニターの手前に遮る物があります')
  }
  console.log(width, height, view)
  frame(false, true)
  assert.equal(view, 'room')
  frame(true, true)
  assert.equal(typeof view, 'object')
  frame(false, true)
}
// 開閉と着席は同じ照準を共有し、遠くからは反応しない。
function aim(x, y, z) {
  camera.clearViewOffset()
  camera.lookAt(x, y, z)
  camera.updateMatrixWorld()
  model.main.updateMatrixWorld()
  nav.aim()
  return nav.target
}
assert.equal(aim(door.x, 1.1, door.z), null)
nav.visit('ドア')
nav.frame(camera, 1 / 60)
assert.equal(aim(door.x, 1.1, door.z), 'ドアを開ける')
actions.key()
for (let i = 0; i < 30; i++) nav.frame(camera, 1 / 60)
assert.equal(aim(door.x - .91, 1.29, door.z + .14), 'ドアを閉める')
// 開いた戸の正面と左右から患者の顔、診察台の中央、枕元を隠す。
for (const x of [-1.25, -.05, .85, 1.4, 2.15]) {
  const eye = new Vector3(x, 1.6, (hall.north + hall.south) / 2)
  assert.ok(obstructed(model, eye, new Vector3(patientSeat.x, 1.29, patientSeat.z)))
  for (const z of [bedside.z, bedside.z - .744]) {
    assert.ok(obstructed(model, eye, new Vector3(bedside.x, .9, z)))
  }
}
for (const z of [benches.front, benches.back]) {
  for (const dx of [-1.5, -.5, .5, 1.5]) {
    const eye = new Vector3(benches.x + dx * benches.spacing, 1.31, z)
    for (const offset of [-.55, 0, .55]) {
      assert.ok(obstructed(model, eye, new Vector3(door.x + offset, 1.4, door.z)), '待合から戸口が見えます')
    }
  }
}
nav.x = door.x + roomWidth
nav.frame(camera, 1 / 60)
assert.equal(aim(nav.x, 1.1, door.z), null, '診察室 2 の戸が反応しました')
nav.x = door.x + .15
nav.z = door.z - .65
nav.frame(camera, 1 / 60)
assert.equal(aim(divider.x - .14, 1.29, door.z - .348), 'ドアを閉める')
nav.visit('医師席')
nav.toggleSeat()
for (let i = 0; i < 60; i++) nav.frame(camera, 1 / 60)
assert.equal(aim(chair.x, .79, chair.z - .23), '座る')
actions.key()
assert.ok(nav.sitting)
model.dispose()
console.log('照準・クリック・寄せ引き・四隅の射影・待合と廊下の目隠しを確認')
