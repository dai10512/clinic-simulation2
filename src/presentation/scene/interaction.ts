import { Matrix4, Raycaster, Vector2, Vector3, type Camera, type Intersection, type Object3D } from 'three'
import type { Navigation } from './navigation.ts'
import { crosses } from './motion.ts'

export type Action = '座る' | 'カルテを開く' | 'ドアを開ける' | 'ドアを閉める' | `${number}番の患者を呼ぶ`

function visible(hit: Intersection) {
  for (let part: Object3D | null = hit.object; part; part = part.parent) {
    if (!part.visible) return false
  }
  return true
}

export function interaction(nav: Navigation, camera: Camera, openChart: () => void, call: (index: number) => void = () => {}) {
  const { main, seat, panel, switchPlate, computer, walls } = nav.clinic.model
  const targets = [seat, panel, switchPlate, computer]
  const ray = new Raycaster()
  const hits: Intersection[] = []
  const pointer = new Vector2()
  const previous = new Matrix4()
  const projection = new Matrix4()
  let slide = -1
  let doorAction = nav.doorAction

  const body = new Vector3()
  // 待っている人は、頭と胸のまわりを当たりにする。体の面を1つずつ調べるより軽い。
  function patientAt(reach: number) {
    let best = .09
    let found = -1
    for (const [i, { arrival }] of nav.people?.waiting.entries() ?? []) {
      const { x, z } = arrival.body
      if (Math.hypot(x - nav.x, z - nav.z) > reach) continue
      if (crosses(walls, camera.position, arrival.body)) continue
      for (const y of [.75, 1.15]) {
        const distance = ray.ray.distanceSqToPoint(body.set(x, y, z))
        if (distance >= best) continue
        best = distance
        found = i
      }
    }
    return found
  }

  // 照準と E は近くの人だけ。押すときは、番号と同じく離れた人も呼べる。
  function pick(x: number, y: number, reach = 2.6): Action | null {
    ray.setFromCamera(pointer.set(x, y), camera)
    if (nav.lobby) {
      const index = patientAt(reach)
      if (index >= 0) return `${index + 1}番の患者を呼ぶ`
      if (nav.greeting) return null
    }
    // 肩ごしでも、操作が届く距離は医師の位置を基準にする。
    const shoulder = nav.view === '肩ごし'
    ray.far = shoulder ? 3.65 : 2.25
    hits.length = 0
    ray.intersectObjects(targets, true, hits)
    const target = hits.find(visible)
    if (!target) return null
    if (shoulder && Math.hypot(target.point.x - nav.x, target.point.y - (nav.sitting ? 1.21 : 1.6),
      target.point.z - nav.z) > 2.25) return null
    const part = target.object.parent
    if (part === computer && !nav.people?.arrival.called) return null
    // 候補があるときだけ、壁やほかの物で手前が隠れていないか調べる。
    ray.far = target.distance + .001
    hits.length = 0
    ray.intersectObject(main, true, hits)
    if (hits.find(visible)?.object.parent !== part) return null
    if (part === seat) return nav.sitting ? null : '座る'
    if (part === computer) return 'カルテを開く'
    return nav.doorAction
  }

  function activate(action: Action | null) {
    if (action === 'カルテを開く') openChart()
    else if (action === '座る') nav.toggleSeat()
    else if (action && action === nav.doorAction) nav.toggleDoor()
    else if (action?.endsWith('番の患者を呼ぶ')) call(parseInt(action) - 1)
  }

  nav.aim = () => {
    if (!nav.canAim) {
      slide = -1
      nav.indicate(undefined)
      return
    }
    if (previous.equals(camera.matrixWorld) && projection.equals(camera.projectionMatrix) &&
        slide === panel.position.x && doorAction === nav.doorAction && !nav.people?.arrival.entering && !nav.people?.exam.playing) return
    previous.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    doorAction = nav.doorAction
    slide = panel.position.x
    // 全画面の中央ではなく、視線の軸を投影した位置が操作欄の外の照準。
    const elements = projection.elements
    nav.indicate(pick(-elements[8], -elements[9]))
  }
  return {
    click: (x: number, y: number) => activate(pick(x, y, Infinity)),
    key() {
      if (nav.target) activate(nav.target)
      else if (!nav.lobby || nav.sitting) nav.toggleSeat()
    },
  }
}
