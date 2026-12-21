export type Block = { x: number; z: number; w: number; d: number }
export type Point = { x: number; z: number }

export const door = { x: .3, z: .6, w: 1.24, d: .1 }
export const chair = { x: -.95, z: -2.98, w: .61, d: .61 }
export const patientSeat = { x: chair.x, z: -.57 }
export const stand = .61
export const aisle = { z: patientSeat.z - stand, near: -1.115, far: .345 }
export const basket = { x: -.12, z: patientSeat.z }
export const benches = { x: -6.75, front: .48, back: 2.04, spacing: .607 }
export const roomWidth = 3.95
export const bedside = { x: .61, z: -2.79 }
export const hall = { west: -2.8, east: 8.35, north: door.z, south: 2.2 }
export const radius = .25

// 長方形の内側でも負の距離を返す。めり込んだら外へ向かう移動を許す。
function clearance(b: Block, x: number, z: number) {
  const dx = Math.abs(b.x - x) - b.w / 2
  const dz = Math.abs(b.z - z) - b.d / 2
  return dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz)
}

export function free(blocks: Block[], x: number, z: number, from?: Point) {
  for (const block of blocks) {
    const dist = clearance(block, x, z)
    if (dist < radius && (!from || dist <= clearance(block, from.x, from.z))) return false
  }
  return true
}

export function move(blocks: Block[], p: Point, dx: number, dz: number) {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / .08)
  for (let i = 0; i < steps; i++) {
    const x = p.x + dx / steps
    const z = p.z + dz / steps
    if (free(blocks, x, p.z, p)) p.x = x
    if (free(blocks, p.x, z, p)) p.z = z
  }
}

export function nearDoor(p: Point, margin: number) {
  return clearance(door, p.x, p.z) < margin
}

// 視点は x, z, 左向きの角度, 上向きの角度（ラジアン）。
export const views = {
  受付: [-4.63, .83, .48, -.125],
  待合: [-5.34, 4.39, .25, -.203],
  廊下: [-1.62, 1.94, -1.34, -.063],
  診察室: [-.32, -3.49, 2.79, -.274],
  医師席: [chair.x, chair.z, Math.PI - .393, -.16],
  ドア: [.88, 1.91, .325, .104],
  お手洗い: [-1.61, 2.63, -3.02, -.32],
  スタッフルーム: [1.02, 2.62, -2.12, -.23],
  検査室: [6.12, .13, -.35, -.205],
  屋外: [-3.54, 13.87, .21, .015],
} as const
export type View = keyof typeof views
