// Node 24。実際のストアと3Dをつなぎ、ブラウザを使わずに症例を通して確かめる。
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { PerspectiveCamera, Vector3 } from 'three'
import { AnimationSchema, parseCase } from '../src/domain/case.ts'
import { createClinic } from '../src/presentation/scene/world.ts'
import { aisle, door, free, patientSeat } from '../src/presentation/scene/motion.ts'
import { People } from '../src/presentation/scene/people/people.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'
import { connectPlayback } from '../src/presentation/scene/playback.ts'
import { obstructed } from './visibility.mjs'

// ストア内の拡張子なしの参照を Node で読む。
const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === '../domain/scoring' ? name + '.ts' : name, context)
  },
})
const { useGame } = await import('../src/application/gameStore.ts')
hook.deregister()
const dir = new URL('../src/infrastructure/cases/', import.meta.url)
const cases = readdirSync(dir).filter(name => name.endsWith('.json'))
  .map(name => parseCase(JSON.parse(readFileSync(new URL(name, dir), 'utf8'))))
const game = useGame.getState
game().init({ list: () => cases })
globalThis.matchMedia = () => ({ matches: false })
const checked = new Set()

for (const data of cases) {
  assert.equal(game().phase, 'title')
  game().startCase(data)
  const clinic = createClinic()
  // 人物を組み込む前に建物を確定し、患者自身を視線の障害物から除く。
  clinic.model.bake()
  clinic.model.main.updateMatrixWorld()
  const nav = new Navigation(clinic, () => {})
  const people = new People(clinic.model, data, cases)
  nav.people = people
  const { arrival, exam } = people
  const { body, legs } = arrival
  const obstacles = clinic.model.blocks.filter(b => b !== body && b !== legs &&
    !(b.x === patientSeat.x && b.z === patientSeat.z))
  const camera = new PerspectiveCamera(63, 1.6, .035, 160)
  function frames(n) {
    for (let i = 0; i < n; i++) nav.frame(camera, 1 / 60)
    camera.updateMatrixWorld()
  }
  const disconnect = connectPlayback(nav, useGame)
  nav.start(true, false)
  game().enterRoom()
  nav.start(false, false)
  frames(25)
  assert.ok(arrival.calling)
  for (const item of data.history) game().ask(item.id)
  frames(10)
  assert.ok(arrival.seated && exam.playing)
  frames(120)
  assert.ok(!exam.playing)
  const original = camera.matrixWorld.clone()
  game().setMode('exam')
  nav.reduced.matches = true
  for (const item of data.exams) {
    const action = item.animation
    checked.add(action)
    game().examine(item.id)
    assert.equal(exam.action, action)
    assert.equal(game().feedback.text, item.finding)
    frames(1)
    assert.ok(!camera.matrixWorld.equals(original))
    if (action.startsWith('face_') || action === 'arm_flex' || action === 'rest_tremor') {
      const right = new Vector3(body.x + .07, 1.12, body.z).project(camera)
      const left = new Vector3(body.x - .07, 1.12, body.z).project(camera)
      assert.ok(right.x < left.x, '患者の右側が画面左に映らない')
    }
    if (action.startsWith('gait_')) {
      let peak = -Infinity
      let returned = false
      for (let i = 0; i < 900; i++) {
        frames(1)
        assert.ok(free(obstacles, body.x, body.z))
        if (body.z === aisle.z && i % 12 === 0) {
          // 画面内でもカーテンやついたてに隠れていないか、両側の頭から足まで確認。
          for (const dx of [-.26, .26]) for (const y of [.08, .9, 1.73]) {
            const p = new Vector3(body.x + dx, y, body.z)
            assert.ok(!obstructed(clinic.model, camera.position, p), '歩行が家具に隠れました')
          }
        }
        peak = Math.max(peak, body.x)
        if (peak - body.x > 1.4) returned = true
        for (const y of [0, 1.81]) {
          const point = new Vector3(body.x, y, body.z).project(camera)
          assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1, '歩行が画面外')
        }
      }
      assert.ok(returned)
    }
    frames(120)
    nav.rotate(8, 2)
    frames(1)
    assert.ok(!exam.focusing)
    game().examine(item.id)
    assert.ok(exam.focusing && exam.playing)
    assert.equal(game().doneExams.filter(id => id === item.id).length, 1)
    nav.visit('医師席')
    game().setMode('interview')
    frames(360)
    assert.ok(camera.matrixWorld.equals(original))
    assert.ok(!exam.onFoot && !exam.playing)
    assert.equal(body.x, patientSeat.x)
    assert.equal(body.z, patientSeat.z)
    game().setMode('exam')
  }
  game().setMode('chart')
  for (const id of game().askedHistory) game().placeSoap('S', id)
  for (const id of game().doneExams) game().placeSoap('O', id)
  game().goDecision()
  game().backToRoom()
  game().goDecision()
  game().setAssessment(data.assessment[0].id)
  game().setDecision(data.decision[0].id)
  game().submit()
  assert.equal(game().phase, 'result')
  nav.reduced.matches = false
  arrival.leave()
  let crossed = false
  for (let i = 0; i < 270 && !arrival.gone; i++) {
    const before = body.z
    frames(1)
    assert.ok(free(obstacles, body.x, body.z))
    if (before <= door.z && body.z > door.z) {
      crossed = true
      assert.equal(clinic.panel.x, door.x + door.w)
    }
  }
  assert.ok(crossed && arrival.gone)
  assert.ok(!clinic.model.occupied.visible)
  assert.ok(clinic.model.main.getObjectByName('患者の手荷物').position.z > door.z)
  disconnect()
  clinic.model.dispose()
  game().backToTitle()
  console.log(data.id, '問診・診察・カルテ・判断・退室・結果を確認')
}
assert.deepEqual(checked, new Set(AnimationSchema.options))
console.log(checked.size, '種類の再生・再選択・視点解除を確認')
