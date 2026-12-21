import { Raycaster } from 'three'

// 材質の作成時だけ必要なキャンバスの代役。色や文字の見た目は検査しない。
globalThis.document = {
  createElement() {
    const gradient = { addColorStop() {} }
    return {
      getContext() {
        return {
          canvas: this, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, fill() {}, ellipse() {}, arc() {}, fillText() {},
          createLinearGradient: () => gradient, createRadialGradient: () => gradient,
        }
      },
    }
  },
}

// 壁や家具に遮られるか、始点から目的地の直前までの視線で調べる。
export function obstructed(model, from, to) {
  const ray = new Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to) - .01)
  return ray.intersectObject(model.main).some(hit => hit.object.parent.visible && !hit.object.material.transparent)
}
