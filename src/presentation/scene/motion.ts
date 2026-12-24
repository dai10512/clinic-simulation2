export type Block = { x: number; z: number; w: number; d: number }
export type Point = { x: number; z: number }

export const door = { x: .85, z: 1.1, w: 1.24, d: .1 }
export const chair = { x: -1.02, z: -2.58, w: .61, d: .61 }
export const patientSeat = { x: -1.41, z: -1.04 }
export const seatAngle = Math.atan2(patientSeat.x - chair.x, patientSeat.z - chair.z)
export const riseOffset = .72
export const stand = .61
// 立ち上がった位置を、入退室と歩行診察の出発点に共用する。
export const front = {
  x: patientSeat.x - stand * Math.sin(seatAngle),
  z: patientSeat.z - stand * Math.cos(seatAngle),
}
export const aisle = { z: front.z, near: -1.59, far: -.15 }
export const basket = { x: -.84, z: front.z + stand }
export const benches = { x: -7.3, front: .7, back: 2.6, spacing: .607, seats: 4 }
export const roomWidth = 4.7
export const bedside = { x: 1.39, z: -1.85 }
export const hall = { west: -2.8, east: 10.5, north: door.z, south: 3 }
// 外側の壁の中心。staff はお手洗いとスタッフルームの間の壁。
export const outer = { west: -9.6, north: -4.35, south: 6.35, staff: .3 }
// 受付のカウンターの中心。
export const counterAt = { x: -6.5, z: -1.58 }
export const divider = { x: hall.west + roomWidth, end: -3.15 }
export const radius = .25

// 診察室 2 の家具は中央の仕切りを軸に反転する。
export function roomX(x: number, active: boolean) {
  return active ? x : 2 * divider.x - x
}

// 長方形の内側でも負の距離を返す。めり込んだら外へ向かう移動を許す。
function clearance(b: Block, x: number, z: number) {
  const dx = Math.abs(b.x - x) - b.w / 2
  const dz = Math.abs(b.z - z) - b.d / 2
  return dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz)
}

// 2点を結ぶ線が、上から見た長方形のどれかを横切るか。
export function crosses(blocks: Block[], from: Point, to: Point) {
  for (const { x, z, w, d } of blocks) {
    const dx = to.x - from.x
    const dz = to.z - from.z
    // 線に平行な辺で 0 で割らないよう、ごく小さい値に置き換える。
    const px = (x - from.x) / (dx || 1e-9)
    const pz = (z - from.z) / (dz || 1e-9)
    const hx = Math.abs(w / 2 / (dx || 1e-9))
    const hz = Math.abs(d / 2 / (dz || 1e-9))
    if (Math.max(px - hx, pz - hz, 0) < Math.min(px + hx, pz + hz, 1)) return true
  }
  return false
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
  受付: [-4.46, -.9, 2.06, -.15],
  待合: [-5.9, 5.5, .25, -.203],
  廊下: [-1.6, 2.65, -1.34, -.063],
  診察室: [-.1, -3.86, 2.84, -.33],
  医師席: [chair.x, chair.z, Math.PI - .63, -.145],
  ドア: [1.412, 2.36, .395, .03],
  お手洗い: [-1.35, 3.43, -3.02, -.32],
  スタッフルーム: [1.6, 3.42, -2.12, -.23],
  検査室: [7.75, .63, -.35, -.205],
  屋外: [-4.14, 15.22, .21, .015],
} as const
export type View = keyof typeof views
