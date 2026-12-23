// Node 24。ブラウザを使わず、操作欄の外に人物が映るかを実際のモデルで調べる。
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { createClinic } from '../src/presentation/scene/world.ts'
import { Navigation } from '../src/presentation/scene/navigation.ts'
import { People } from '../src/presentation/scene/people/people.ts'
import { free } from '../src/presentation/scene/motion.ts'
import './visibility.mjs'

globalThis.matchMedia = () => ({ matches: false })
const dir = new URL('../src/infrastructure/cases/', import.meta.url)
const cases = readdirSync(dir).filter(file => file.endsWith('.json'))
  .map(file => JSON.parse(readFileSync(new URL(file, dir), 'utf8')))

// 画面の幅・高さ、視点ボタンや操作欄を除いた領域の左・上・幅・高さ（想定値）。
const layouts = [
  [390, 844, 8, 192, 374, 240],
  [360, 640, 8, 192, 344, 135],
  [844, 390, 346, 136, 494, 222],
  [844, 390, 397, 136, 396, 196],
  [768, 1024, 10, 180, 748, 320],
  [390, 844, 8, 192, 374, 612],
  [844, 390, 4, 136, 836, 222],
]
for (const data of cases) {
  const clinic = createClinic()
  const nav = new Navigation(clinic, () => {})
  const model = clinic.model
  nav.people = new People(model, data, cases)
  model.bake()
  const patient = model.main.getObjectByName('患者')
  const doctor = model.main.getObjectByName('医師')
  const camera = new PerspectiveCamera(63, 1, .035, 160)
  nav.setCompact(true, false)
  for (const reception of [true, false]) {
    nav.start(reception, true)
    if (reception) assert.ok(free(model.blocks, nav.x, nav.z))
    for (const [width, height, left, top, w, h] of layouts) {
      camera.setViewOffset(w, h, -left, -top, width, height)
      nav.frame(camera, 1 / 60)
      camera.updateMatrixWorld()
      model.main.updateMatrixWorld()
      assert.ok(doctor.visible && patient.visible)
      function check(person, part) {
        const point = person.getObjectByName(part).getWorldPosition(new Vector3())
        const label = [data.id, reception ? '受付' : '医師席', w, h, person.name, part].join(' ')
        if (person === patient) {
          const ray = new Raycaster(camera.position, point.clone().sub(camera.position).normalize(), 0,
            point.distanceTo(camera.position) - .01)
          const hidden = ray.intersectObject(model.main).some(hit =>
            hit.object.parent.visible && !hit.object.material.transparent && !patient.getObjectById(hit.object.id))
          assert.ok(!hidden, label + ' が隠れています')
        }
        point.project(camera)
        const x = ((1 + point.x) * width / 2 - left) / w
        const y = ((1 - point.y) * height / 2 - top) / h
        assert.ok(point.z < 1 && x > 0 && x < 1 && y > 0 && y < 1, label + ' が領域外です')
        if (person === patient) assert.ok(x > .32 && x < .68, label + ' が中央から離れています')
      }
      for (const side of ['左', '右']) {
        for (const part of ['目', '肩', '足首']) check(patient, side + 'の' + part)
        check(doctor, side + 'の肩')
      }
    }
  }
  model.dispose()
  console.log(data.id, '受付・医師席の構図を', layouts.length, '通りで確認')
}
