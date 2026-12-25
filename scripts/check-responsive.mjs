// Node 24。ブラウザを使わず、操作欄の外に人物が映るかを実際のモデルで調べる。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'
import { People } from '../src/presentation/scene/people/people.ts'
import { interaction } from '../src/presentation/scene/interaction.ts'
import { benches, chair, crosses, free } from '../src/presentation/scene/motion.ts'
import { spread } from '../src/presentation/scene/numbers.ts'
import './visibility.mjs'

globalThis.matchMedia = () => ({ matches: false })
const dir = new URL('../src/infrastructure/cases/', import.meta.url)
const cases = readdirSync(dir).filter(file => file.endsWith('.json'))
  .map(file => JSON.parse(readFileSync(new URL(file, dir), 'utf8')))

// 画面の幅・高さ、3D の道具の列と作業の欄を除いた領域の左・上・幅・高さ（想定値）。
// 縦持ちは上に院名の1行・下にシート・右端に道具の列、横持ちは左に欄・下端に道具の列。
const layouts = [
  [390, 844, 8, 62, 312, 370],
  [360, 640, 8, 62, 282, 249],
  [844, 390, 346, 4, 494, 326],
  [844, 390, 388, 4, 452, 382],
  [768, 1024, 10, 66, 686, 437],
  [390, 844, 8, 62, 312, 626],
  [844, 390, 4, 4, 836, 326],
  [1280, 800, 420, 18, 842, 712],
]
const part = (person, name) => person.getObjectByName(name).getWorldPosition(new Vector3())
function visible(camera, main, person, point, label) {
  const ray = new Raycaster(camera.position, point.clone().sub(camera.position).normalize(), 0,
    point.distanceTo(camera.position) - .01)
  const hidden = ray.intersectObject(main, true).some(hit =>
    hit.object.parent.visible && !hit.object.material.transparent && !person.getObjectById(hit.object.id))
  assert.ok(!hidden, label + ' が隠れています')
}

for (const data of cases) {
  const clinic = createClinic()
  const nav = new Navigation(clinic, () => {})
  const model = clinic.model
  nav.people = new People(model, data, cases)
  model.bake()
  const doctor = model.main.getObjectByName('医師')
  const camera = new PerspectiveCamera(63, 1, .035, 160)
  nav.setCompact(true)
  for (const reception of [true, false]) {
    nav.start(reception, true, reception ? undefined : data.id)
    if (reception) assert.ok(free(model.blocks, nav.x, nav.z))
    const patient = model.main.getObjectByName('患者')
    for (const [width, height, left, top, w, h] of layouts) {
      camera.setViewOffset(w, h, -left, -top, width, height)
      nav.frame(camera, 1 / 60)
      camera.updateMatrixWorld()
      model.main.updateMatrixWorld()
      const place = (point, label) => {
        point.project(camera)
        const x = ((1 + point.x) * width / 2 - left) / w
        const y = ((1 - point.y) * height / 2 - top) / h
        assert.ok(point.z < 1 && x > 0 && x < 1 && y > 0 && y < 1, label + ' が領域外です')
        return x
      }
      if (reception) {
        // 選ぶ前は、全員の顔が見え、番号どうしが重ならないこと。前のベンチの番号は左から順に並ぶ。
        assert.ok(nav.greeting && !doctor.visible)
        let last = 0
        const tags = []
        for (const [i, { figure, arrival }] of nav.people.waiting.entries()) {
          for (const name of ['右の目', '左の目', '右の肩', '左の肩']) {
            const label = ['受付', w, h, i + 1 + '番', name].join(' ')
            const point = part(figure.root, name)
            visible(camera, model.main, figure.root, point, label)
            place(point, label)
          }
          const x = place(new Vector3(arrival.body.x, 1.42, arrival.body.z), `受付 ${w} ${h} ${i + 1}番の番号`)
          const y = ((1 - new Vector3(arrival.body.x, 1.42, arrival.body.z).project(camera).y) * height / 2 - top) / h
          tags.push({ x: left + x * w, y: top + y * h, shown: true, n: i + 1 })
          if (arrival.body.z === benches.front) {
            assert.ok(last === 0 || (x - last) * w > 40, `${w} ${h} ${i + 1}番の番号が左から順に並んでいません`)
            last = x
          }
        }
        // 画面と同じく、近すぎる番号を左右に離してから、重なりと領域の外を調べる。
        spread(tags)
        for (const [k, a] of tags.entries()) {
          assert.ok(a.x > left + 16 && a.x < left + w - 16 && a.y > top + 34, `受付 ${w} ${h} ${a.n}番の番号が、離したあと領域外です`)
          for (const b of tags.slice(k + 1)) {
            assert.ok(Math.abs(a.x - b.x) >= 40 || Math.abs(a.y - b.y) >= 40, `${w} ${h} ${a.n}番と${b.n}番の番号が重なっています`)
          }
        }
        continue
      }
      assert.ok(doctor.visible && patient.visible)
      for (const side of ['左', '右']) {
        for (const name of ['目', '肩', '足首']) {
          const label = [data.id, '医師席', w, h, side + 'の' + name].join(' ')
          const point = part(patient, side + 'の' + name)
          visible(camera, model.main, patient, point, label)
          const x = place(point, label)
          assert.ok(x > .32 && x < .68, label + ' が中央から離れています')
        }
        place(part(doctor, side + 'の肩'), '医師の肩')
      }
    }
  }
  model.dispose()
  console.log(data.id, '受付・医師席の構図を', layouts.length, '通りで確認')
}

// 待合では、体のどこを押してもその人だけを呼ぶ。
const clinic = createClinic()
const nav = new Navigation(clinic, () => {})
nav.people = new People(clinic.model, cases[0], cases)
clinic.model.bake()
// 開いた直後は医師席に座り、「待合」で待っている人を見られる。
nav.start(true, false, undefined, true)
assert.ok(nav.lobby && nav.sitting && !nav.greeting && nav.x === chair.x && nav.z === chair.z, '医師席から始まること')
nav.visit('受付')
assert.ok(nav.greeting && !nav.sitting, '待合の視点に移れること')
nav.start(true, false)
assert.ok(nav.greeting, '2回目からの受付は待合の視点にすること')
const camera = new PerspectiveCamera(63, 1.4, .035, 160)
nav.frame(camera, 1 / 60)
camera.updateMatrixWorld()
clinic.model.main.updateMatrixWorld()
const called = []
const actions = interaction(nav, camera, () => {}, i => called.push(i))
for (const { figure } of nav.people.waiting) {
  for (const name of ['右の目', '左の肩', '上体']) {
    const point = part(figure.root, name).project(camera)
    actions.click(point.x, point.y)
  }
}
assert.deepEqual(called, cases.flatMap((_, i) => [i, i, i]))
// 歩いて近づいたときも、照準を合わせて E で呼べる。見回すと正面の構図をやめる。
nav.rotate(1, 0)
assert.ok(!nav.greeting && nav.canAim)
nav.frame(camera, 1 / 60)
camera.updateMatrixWorld()
called.length = 0
for (const { figure } of nav.people.waiting) {
  const point = part(figure.root, '上体').project(camera)
  actions.click(point.x, point.y)
}
assert.deepEqual(called, cases.map((_, i) => i), '見回したあとも、全員を押して呼べること')
for (const [i, { figure, arrival }] of nav.people.waiting.entries()) {
  // 後ろのベンチの人には、ベンチのあいだに入って近づく。
  camera.clearViewOffset()
  camera.position.set(nav.x = figure.root.position.x, 1.5, nav.z = arrival.body.z - 1.23)
  camera.lookAt(part(figure.root, '上体'))
  camera.updateMatrixWorld()
  nav.aim()
  assert.equal(nav.target, `${i + 1}番の患者を呼ぶ`)
  actions.key()
}
assert.deepEqual(called.slice(-cases.length), cases.map((_, i) => i))
// 番号と呼び出しは、壁や戸の向こうの人には届かない。
const seen = view => {
  nav.visit(view)
  nav.select('目線')
  nav.frame(camera, 1 / 60)
  return nav.people.waiting.map(({ arrival }) => !crosses(clinic.model.walls, camera.position, arrival.body))
}
for (const view of ['受付', '待合']) assert.ok(seen(view).every(Boolean), view + 'から番号が見えません')
for (const view of ['診察室', '医師席', '検査室', 'スタッフルーム', 'お手洗い']) {
  assert.ok(!seen(view).some(Boolean), view + 'から壁越しに番号が見えます')
}
clinic.model.dispose()
console.log('壁越しに番号が見えないことを確認')
console.log('患者を押す・近づいて E で呼ぶ操作を確認')
