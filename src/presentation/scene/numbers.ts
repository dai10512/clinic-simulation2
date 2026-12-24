import { Vector3, type Camera } from 'three'
import { crosses, type Block, type Point } from './motion.ts'

const head = new Vector3()

// 壁の向こうの人の番号は出さない。全体の視点では walls を空にして、全員の番号を出す。
// 番号は 3D の描画に合わせて動かす。毎回の描画で React の更新を起こさない。
export function placeNumbers(area: HTMLElement, waiting: { arrival: { body: Point } }[],
  camera: Camera, size: { width: number; height: number }, walls: Block[]) {
  for (const [i, { arrival }] of waiting.entries()) {
    const tag = area.children[i]
    if (!(tag instanceof HTMLElement)) continue
    head.set(arrival.body.x, 1.42, arrival.body.z).project(camera)
    const shown = Math.abs(head.z) < 1 && Math.abs(head.x) < 1 && Math.abs(head.y) < 1 &&
      !crosses(walls, camera.position, arrival.body)
    tag.style.visibility = shown ? 'visible' : 'hidden'
    if (!shown) continue
    const x = (1 + head.x) * size.width / 2
    const y = (1 - head.y) * size.height / 2
    tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }
}
