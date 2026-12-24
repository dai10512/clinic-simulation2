import { Vector3, type Camera } from 'three'

const head = new Vector3()

// 番号は 3D の描画に合わせて動かす。毎回の描画で React の更新を起こさない。
export function placeNumbers(area: HTMLElement, waiting: { arrival: { body: { x: number; z: number } } }[],
  camera: Camera, size: { width: number; height: number }) {
  for (const [i, { arrival }] of waiting.entries()) {
    const tag = area.children[i]
    if (!(tag instanceof HTMLElement)) continue
    head.set(arrival.body.x, 1.42, arrival.body.z).project(camera)
    const shown = Math.abs(head.z) < 1 && Math.abs(head.x) < 1 && Math.abs(head.y) < 1
    tag.style.visibility = shown ? 'visible' : 'hidden'
    if (!shown) continue
    const x = (1 + head.x) * size.width / 2
    const y = (1 - head.y) * size.height / 2
    tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }
}
