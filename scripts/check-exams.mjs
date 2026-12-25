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
    return next(['../domain/scoring', './shuffle'].includes(name) ? name + '.ts' : name, context)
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
const examJoints = {
  none: ['腰', '上体', '右の手首', '左の手首', '右の眉', '左の眉', '右の目', '左の目', '右の膝', '左の膝'],
  gait_normal: ['患者', '腰', '右の股関節', '左の股関節'],
  gait_shuffling: ['患者', '腰', '右の股関節', '左の股関節'],
  rest_tremor: ['右の手首'],
  arm_flex: ['右の肘'],
  reflex_normal: ['右の膝', '左の膝'],
  face_forehead_palsy_right: ['左の眉'],
  face_eyes_palsy_right: ['左の目'],
  arms_forward_tremor: ['右の肩', '左の肩', '右の手首', '左の手首'],
  arm_drift_right: ['右の肩', '左の肩', '右の目', '左の目'],
}

function measure(patient, joints) {
  return joints.flatMap(name => {
    const joint = patient.getObjectByName(name)
    return [...joint.position.toArray(), joint.rotation.x, joint.rotation.y, joint.rotation.z]
  })
}

function changed(a, b) {
  return a.some((value, i) => Math.abs(value - b[i]) > .0001)
}

for (const data of cases) {
  assert.equal(game().phase, 'reception')
  const clinic = createClinic()
  // 人物を組み込む前に建物を確定し、患者自身を視線の障害物から除く。
  clinic.model.bake()
  clinic.model.main.updateMatrixWorld()
  const nav = new Navigation(clinic, () => {})
  const people = new People(clinic.model, data, cases)
  nav.people = people
  const { arrival, exam } = people
  const { body, legs } = arrival
  const patient = clinic.model.main.getObjectByName('患者')
  const hammer = patient.getObjectByName('打腱器')
  const knees = examJoints.reflex_normal.map(name => patient.getObjectByName(name))
  const obstacles = clinic.model.blocks.filter(b => b !== body && b !== legs &&
    !(b.x === patientSeat.x && b.z === patientSeat.z))
  const camera = new PerspectiveCamera(63, 1.6, .035, 160)
  function frames(n) {
    for (let i = 0; i < n; i++) nav.frame(camera, 1 / 60)
    camera.updateMatrixWorld()
  }
  const disconnect = connectPlayback(nav, useGame)
  nav.start(true, false)
  game().callPatient(cases.indexOf(data))
  nav.start(false, false, data.id)
  frames(25)
  assert.ok(arrival.calling)
  const firstCase = data.id.startsWith('case-01-')
  let longestStep = 0
  let lean = 0
  const feet = ['右の足首', '左の足首'].map(name => patient.getObjectByName(name))
  const footA = new Vector3()
  const footB = new Vector3()
  for (let frame = 25; frame < 1080 && !arrival.seated; frame++) {
    frames(1)
    if (frame > 175 && frame < 270) {
      patient.worldToLocal(feet[0].getWorldPosition(footA))
      patient.worldToLocal(feet[1].getWorldPosition(footB))
      longestStep = Math.max(longestStep, Math.abs(footA.z - footB.z))
      lean = Math.max(lean, patient.getObjectByName('上体').rotation.x)
    }
  }
  assert.ok(arrival.seated)
  assert.equal(longestStep < .28 && lean > .12, firstCase, `${data.id} の入室の歩き方`)
  if (!firstCase) assert.ok(longestStep > .4 && lean < .01, `${data.id} の通常歩行`)
  const waitingHands = ['右の手首', '左の手首']
  const handBefore = measure(patient, waitingHands)
  frames(11)
  const handAfter = measure(patient, waitingHands)
  assert.equal(changed(handBefore.slice(0, 6), handAfter.slice(0, 6)), firstCase, `${data.id} の着席後の右手`)
  assert.deepEqual(handBefore.slice(6), handAfter.slice(6), `${data.id} の着席後の左手`)
  for (const item of data.history) game().ask(item.id)
  frames(10)
  assert.ok(arrival.seated && exam.playing)
  frames(120)
  assert.ok(!exam.playing)
  const original = camera.matrixWorld.clone()
  game().setMode('exam')
  for (const reduced of [false, true]) for (const item of data.exams) {
    nav.reduced.matches = reduced
    const action = item.animation
    checked.add(action)
    const joints = examJoints[action]
    const before = measure(patient, joints)
    const kneeBefore = knees.map(knee => knee.rotation.x)
    if (reduced) {
      nav.visit('廊下')
      nav.walk(0, -1)
    } else nav.visit('全体')
    game().examine(item.id)
    assert.equal(exam.action, action)
    assert.equal(game().feedback.text, item.finding)
    frames(1)
    assert.ok(!nav.overhead && nav.sitting && exam.focusing)
    assert.ok(!camera.matrixWorld.equals(original))
    if (action.startsWith('face_') || action === 'arm_flex' || action === 'rest_tremor') {
      const right = new Vector3(body.x + .07, 1.12, body.z).project(camera)
      const left = new Vector3(body.x - .07, 1.12, body.z).project(camera)
      assert.ok(right.x < left.x, '患者の右側が画面左に映らない')
    }
    const sampleFrames = new Set([30, 90, 180, 252])
    const samples = []
    const kicks = []
    let kick = null
    let lastSide = -1
    function inView(part) {
      const point = part.getWorldPosition(new Vector3())
      assert.ok(!obstructed(clinic.model, camera.position, point), `${part.name} が家具に隠れました`)
      point.project(camera)
      assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1, `${part.name} が画面外`)
    }
    for (let frame = 1; frame <= 300; frame++) {
      if (frame > 1) frames(1)
      if (sampleFrames.has(frame)) {
        const sample = measure(patient, joints)
        // 「なし」は座ったまま。動きがある項目は4秒を過ぎても変化を確認する。
        assert.equal(changed(before, sample), action !== 'none', `${action} の ${frame / 60} 秒（動きを減らす設定 ${reduced}）`)
        samples.push(sample)
        if (action === 'arm_flex' || action.endsWith('tremor')) {
          for (const name of [...joints, '右の手首']) inView(patient.getObjectByName(name))
        }
      }
      if (action === 'reflex_normal') {
        const angles = knees.map((knee, i) => kneeBefore[i] - knee.rotation.x)
        const side = angles.findIndex(angle => angle > .005)
        if (side < 0) kick = null
        else {
          assert.ok(angles[1 - side] < .0001, '左右の膝が同時に動きました')
          if (!kick) {
            assert.equal(side, (lastSide + 1) % 2, '膝の反射が左右交互になっていません')
            lastSide = side
            kick = { peak: 0 }
            kicks.push(kick)
          }
          kick.peak = Math.max(kick.peak, angles[side])
        }
        if (hammer.visible && frame % 6 === 0) {
          for (const part of [hammer, ...knees, ...feet]) inView(part)
          for (const foot of feet) {
            const toe = foot.localToWorld(new Vector3(0, -.092, .182)).project(camera)
            assert.ok(Math.abs(toe.x) < 1 && Math.abs(toe.y) < 1, '靴先が画面外')
          }
        }
      }
    }
    if (action.startsWith('face_')) assert.ok(changed(samples[0], samples[1]), '表情が動いていません')
    if (action === 'reflex_normal') {
      assert.equal(kicks.length, 4)
      assert.ok(kicks.every(({ peak }) => peak > .5 && Math.abs(peak - kicks[0].peak) < .002))
      assert.ok(!hammer.visible && !exam.playing)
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
    if (action === 'reflex_normal') {
      frames(30)
      assert.ok(hammer.visible && kneeBefore[0] - knees[0].rotation.x > .4)
    }
    assert.equal(game().doneExams.filter(id => id === item.id).length, 1)
    if (action.startsWith('gait_')) {
      game().setMode('interview')
      frames(360)
      assert.ok(!exam.onFoot && body.x === patientSeat.x && body.z === patientSeat.z)
      game().setMode('exam')
      game().examine(item.id)
      frames(105)
      assert.ok(exam.onFoot)
      const seatedExam = data.exams.find(item => item.animation === 'arm_flex')
      const elbow = patient.getObjectByName('右の肘')
      game().examine(seatedExam.id)
      const beforeFlex = elbow.rotation.x
      frames(30)
      assert.ok(!exam.onFoot && body.x === patientSeat.x && elbow.rotation.x < beforeFlex - .1)
    }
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
  game().backToReception()
  console.log(data.id, '問診・診察・カルテ・判断・退室・結果を確認')
}
assert.deepEqual(checked, new Set(AnimationSchema.options))
console.log(checked.size, '種類の姿勢・再選択・視点解除を通常設定と動きを減らす設定で確認')
