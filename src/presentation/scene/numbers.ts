import { Vector3, type Camera } from 'three'
import { crosses, type Block, type Point } from './motion.ts'

type Spot = { x: number; y: number; shown: boolean }
const head = new Vector3()
const spots: Spot[] = []
const gap = 50

// 重なった札を離す。同じ高さの札は左右に半分ずつ、奥の札（画面で上にある札）は上へ逃がす。
// となりを押すことがあるので、何度かくり返す。
export function spread(tags: Spot[]) {
  for (let round = 0; round < 12; round++) {
    for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) {
      const a = tags[i]
      const b = tags[j]
      if (!a.shown || !b.shown || Math.abs(a.y - b.y) >= gap) continue
      const over = gap - Math.abs(b.x - a.x)
      if (over <= 0) continue
      if (Math.abs(a.y - b.y) > 6) {
        const [upper, lower] = a.y < b.y ? [a, b] : [b, a]
        upper.y = lower.y - gap
        continue
      }
      const push = over / 2 * (b.x < a.x ? -1 : 1)
      a.x -= push
      b.x += push
    }
  }
}

// 壁の向こうの人の番号は出さない。全体の視点では walls を空にして、全員の番号を出す。
// 番号は 3D の描画に合わせて動かす。毎回の描画で React の更新を起こさない。
export function placeNumbers(area: HTMLElement, waiting: { arrival: { body: Point } }[],
  camera: Camera, size: { width: number; height: number }, walls: Block[]) {
  spots.length = waiting.length
  for (const [i, { arrival }] of waiting.entries()) {
    const spot = spots[i] ??= { x: 0, y: 0, shown: false }
    head.set(arrival.body.x, 1.42, arrival.body.z).project(camera)
    spot.shown = Math.abs(head.z) < 1 && Math.abs(head.x) < 1 && Math.abs(head.y) < 1 &&
      !crosses(walls, camera.position, arrival.body)
    spot.x = (1 + head.x) * size.width / 2
    spot.y = (1 - head.y) * size.height / 2
  }
  spread(spots)
  for (const [i, { x, y, shown }] of spots.entries()) {
    const tag = area.children[i]
    if (!(tag instanceof HTMLElement)) continue
    tag.style.visibility = shown ? 'visible' : 'hidden'
    if (shown) tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }
}
