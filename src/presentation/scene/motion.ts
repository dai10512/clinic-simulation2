export type Block = { x: number; z: number; w: number; d: number }
export type Point = { x: number; z: number }

export const door = { x: 1.65, z: .6, w: 1.25, d: .1 }
export const chair = { x: -.95, z: -1.25, w: .61, d: .61 }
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
  受付: [-4.65, 1.5, .34, -.115],
  待合: [-5.55, 5.25, .21, -.18],
  廊下: [-3.65, 1.6, -Math.PI / 2, -.09],
  診察室: [1.55, -.05, .54, -.22],
  医師席: [chair.x, chair.z, .083, -.16],
  ドア: [1.65, 2.14, 0, -.08],
  お手洗い: [-.62, 3.05, -2.9, -.24],
  スタッフルーム: [3, 3.1, -1.88, -.21],
  検査室: [5.3, .02, -.34, -.18],
  屋外: [-2.8, 15.6, .26, .01],
} as const
export type View = keyof typeof views
