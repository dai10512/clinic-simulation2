import { half, ink, mint, type Model, steel, teal, white } from './model.ts'
import { monitor, plant } from './furniture.ts'

export function dispenser(m: Model, x: number, y: number, z: number) {
  m.soft(x, y + .095, z, .108, .19, .096, white, .018)
  m.box(x, y + .088, z, .11, .074, .098, mint)
  m.rod(x, y + .199, z, .046, .024, teal)
  m.rod(x, y + .226, z, .016, .039, steel)
  m.box(x, y + .245, z + .026, .031, .014, .103, white)
}

export function pens(m: Model, x: number, y: number, z: number) {
  m.rod(x, y + .056, z, .089, .112, teal)
  m.rod(x, y + .113, z, .076, .004, ink)
  for (const dx of [-.025, 0, .025]) {
    m.rod(x + dx, y + .109, z + dx * .4, .012, .159, dx > 0 ? '#b95039' : ink, 0, -dx * 7)
    m.rod(x + dx * 1.44, y + .17, z + dx * .4, .013, .009, white, 0, -dx * 7)
  }
}

export function clock(m: Model, x: number, y: number, z: number, size: number) {
  m.rod(x, y, z, size, .048, ink, half)
  m.rod(x, y, z + .021, size * .91, .012, '#fffdf0', half)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    m.rod(x + Math.sin(a) * size * .38, y + Math.cos(a) * size * .38, z + .029,
      .025 * size, .08 * size, steel, 0, -a)
  }
  m.rod(x - size * .10, y + size * .064, z + .034, .036 * size, .26 * size, ink, 0, 1)
  m.rod(x + size * .15, y + size * .09, z + .039, .024 * size, .36 * size, ink, 0, -1.03)
  m.rod(x, y, z + .043, .079 * size, .012, '#d8764b', half)
}

function phone(m: Model) {
  m.soft(0, .808, 0, .255, .068, .217, '#f7f5e9', .014)
  m.box(.041, .843, -.059, .128, .005, .051, ink)
  m.box(.041, .846, -.059, .113, .004, .036, mint)
  for (let i = -1; i <= 1; i++) for (let j = 0; j < 4; j++) {
    m.box(.041 + .038 * i, .848, -.009 + j * .028, .031, .012, .02, j === 3 ? teal : steel)
  }
  for (const z of [-.084, .084]) m.soft(-.079, .87, z, .071, .068, .068, ink, .022)
  m.soft(-.079, .888, 0, .047, .038, .188, ink, .016)
}

export function workstation(m: Model, active: boolean) {
  // モニターの台はそのまま、正面と入力機器を窓側の医師へ向ける。
  if (active) {
    m.computer.position.set(-2.042, .774, -2.348)
    m.computer.rotation.y = 1.98
    m.part(m.computer, () => monitor(m, 0, 0, 0, 0, true))
  } else {
    m.at(-2.042, -2.348, 1.98, () => monitor(m, 0, .774, 0))
  }
  m.at(-1.86, -1.79, 2.22, () => phone(m))
  m.at(-2.37, -1.85, 2.24, () => clock(m, 0, .89, 0, .232))
  m.at(-2.115, -1.56, half, () => {
    plant(m, -.91, -.34, .394, .774)
    pens(m, .087, .774, .19)
    dispenser(m, -.823, .774, .253)
    // 二段の書類受け。上の用紙には色付きの見出しだけを置く。
    for (const y of [.78, .865]) {
      m.box(-.4, y, -.109, .319, .012, .38, ink)
      for (const s of [-1, 1]) m.box(-.4 + s * .155, y + .042, -.104, .009, .085, .39, teal)
      m.box(-.4, y + .039, -.295, .305, .077, .011, teal)
      m.box(-.4, y + .024, -.089, .274, .036, .342, white)
      m.box(-.4, y + .044, -.218, .21, .003, .021, mint)
    }
    m.box(-.361, .782, .327, .31, .016, .386, '#507887')
    m.box(-.361, .796, .327, .279, .012, .351, white)
    m.box(-.361, .806, .168, .113, .012, .043, steel)
  })
}
