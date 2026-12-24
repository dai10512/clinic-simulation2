import { half, ink, mint, type Model, steel, teal, white } from './model.ts'
import { chair, roomX } from './motion.ts'
import { monitor, plant } from './furniture.ts'

export function dispenser(m: Model, x: number, y: number, z: number) {
  m.asset('dispenser', {}, () => {
    m.soft(x, y + .095, z, .108, .19, .096, white, .018)
    m.box(x, y + .088, z, .11, .074, .098, mint)
    m.rod(x, y + .199, z, .046, .024, teal)
    m.rod(x, y + .226, z, .016, .039, steel)
    m.box(x, y + .245, z + .026, .031, .014, .103, white)
  }, x, y, z)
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

export function workstation(m: Model, active: boolean) {
  const side = active ? 1 : -1
  // 医師が患者さんの話を聞きながら打てるよう、画面とキーボードを椅子の左手前に寄せる。
  const pcZ = -2.42
  const pcX = roomX(-2.22, active)
  const angle = side * Math.atan2(chair.x + 2.22, chair.z - pcZ)
  if (active) {
    m.computer.position.set(pcX, .774, pcZ)
    m.computer.rotation.y = angle
    m.part(m.computer, () => monitor(m, 0, 0, 0, 0, true))
  } else {
    m.at(pcX, pcZ, angle, () => monitor(m, 0, .774, 0))
  }
  // 手前の引き出しに書類を寄せ、医師側にキーボードとマウスの余白を取る。
  m.at(roomX(-2.28, active), -1.95, side * half, () => {
    m.block(0, 0, 1.94, .78)
    m.asset(active ? 'desk_right' : 'desk_left', {}, () => {
      m.oak(0, .741, 0, 1.94, .065, .78)
      m.box(0, .405, -.313, 1.8, .592, .05, white)
      for (const dx of [-.91, .91]) m.box(dx, .354, 0, .057, .708, .68, white)
      m.box(-.61 * side, .36, 0, .51, .7, .643, '#c7c9c7')
      for (let i = 0; i < 3; i++) {
        m.box(-.61 * side, .17 + i * .211, .327, .492, .205, .03, white)
        m.box(-.61 * side, .218 + i * .211, .349, .14, .014, .019, steel)
      }
    })
    plant(m, -.795 * side, -.203, .394, .774)
    pens(m, -.08 * side, .774, -.25)
    dispenser(m, -.815 * side, .774, .21)
    clock(m, .719 * side, .89, -.196, .232)
    // 二段の書類受け。上の用紙には色付きの見出しだけを置く。
    m.asset('tray', {}, () => {
      for (const y of [.78, .865]) {
        m.box(-.45 * side, y, -.109, .319, .012, .38, ink)
        for (const s of [-1, 1]) m.box(-.45 * side + s * .155, y + .042, -.104, .009, .085, .39, teal)
        m.box(-.45 * side, y + .039, -.295, .305, .077, .011, teal)
        m.box(-.45 * side, y + .024, -.089, .274, .036, .342, white)
        m.box(-.45 * side, y + .044, -.218, .21, .003, .021, mint)
      }
    }, -.45 * side, .78, -.109)
    m.box(-.45 * side, .782, .229, .31, .016, .282, '#507887')
    m.box(-.45 * side, .796, .229, .279, .012, .254, white)
    m.box(-.45 * side, .806, .126, .113, .012, .043, steel)
  })
}
