import { interior } from './palette.ts'
import { half, ink, Model, steel, teal, white } from './model.ts'
import { divider, door, hall, outer, roomWidth } from './motion.ts'

const height = 2.9
const { plaster, wainscot } = interior

function wall(m: Model, left: number, right: number) {
  const x = (left + right) / 2
  const w = right - left
  m.box(x, height / 2, 0, w, height, .18, plaster, 'wall')
  m.oak(x, .066, 0, w, .132, .208, '#e4dbcc')
  m.block(x, 0, w, .2, false)
  for (const side of [-1, 1]) {
    m.face(x, .005, side * .108, w * 1.32, .38, 'shade', 0, -half)
    // 腰の高さまで温かい色の腰壁を張り、木の見切りで押さえる。
    m.box(x, .52, side * .0925, w, .78, .005, wainscot, 'wall')
    m.oak(x, .918, side * .097, w, .03, .014, '#d9c7b0')
  }
}

function windowWall(m: Model, left: number, right: number, x: number, w: number) {
  wall(m, left, x - w / 2)
  wall(m, x + w / 2, right)
  m.block(x, 0, w, .36, false)
  m.box(x, .425, 0, w, .85, .18, plaster, 'wall')
  // 窓の下も腰壁を続ける（見切りは窓台が兼ねる）。
  for (const side of [-1, 1]) m.box(x, .4885, side * .0925, w, .713, .005, wainscot, 'wall')
  m.box(x, 2.7, 0, w, .4, .18, plaster, 'wall')
  m.box(x, 1.675, 0, w, 1.65, .018, interior.glass, 'glass')
  m.oak(x, .877, .072, w + .15, .055, .36)
  for (const y of [2.22, 2.47, .94]) m.box(x, y, 0, w, .06, .135, white)
  for (const dx of [-.49, -.17, .17, .49]) m.box(x + dx * w, 1.68, 0, .057, 1.65, .12, white)
  m.box(x, 2.53, .148, w + .18, .11, .11, '#dadfd5')
  for (let i = 0; i < 5; i++) m.box(x, 2.45 - .052 * i, .143, w + .07, .015, .074, '#f2f0df')
}

function opening(m: Model, left: number, right: number, x: number, w: number, name: string, side = 1) {
  wall(m, left, x - w / 2)
  wall(m, x + w / 2, right)
  m.box(x, 2.565, 0, w, .67, .18, plaster, 'wall')
  for (const s of [-1, 1]) {
    m.oak(x + s * (w / 2 + .029), 1.112, 0, .06, 2.224, .234)
  }
  m.oak(x, 2.22, 0, w + .12, .064, .235)
  m.label(name, x, 2.53, side * .096, name.length * .167 + .13, .25, side < 0 ? Math.PI : 0)
}

function slidingDoor(m: Model, active: boolean) {
  const { x, z, w } = door
  m.box(x - .982, 1.935, z + .136, .586, .25, .079, ink)
  m.part(active ? m.occupied : m.main, () => {
    m.label('診察中', x - .982, 1.935, z + .177, .546, .214)
    m.box(x - .982, 2.078, z + .143, .447, .035, .039, '#9ddab6', 'light')
  })
  if (active) m.part(m.switchPlate, () => {
    // 室内のスイッチはついたてで隠れないよう、戸口の脇の壁に付ける。
    m.box(x - .91, 1.29, z + .115, .182, .218, .046, white)
    m.mark(x - .91, 1.29, z + .14)
    m.at(divider.x - .0705, door.z - .348, -half, () => {
      m.box(0, 1.29, 0, .182, .218, .046, white)
      m.mark(0, 1.29, .025)
    })
  })
  m.part(active ? m.panel : m.main, () => {
    m.at(x, z, 0, () => {
      m.asset('door', {}, () => {
        m.oak(0, 1.1, 0, w, 2.19, .069)
        for (const s of [-1, 1]) {
          m.box(0, 1.43, s * .036, .24, 1.22, .009, interior.screen)
          m.box(-.49, 1.07, s * .041, .068, .4, .012, ink)
          m.box(-.49, 1.07, s * .05, .018, .35, .008, white)
        }
      })
    })
  })
}

// 患者の視線を遮る高さまで。窓側は診察台の頭を回って通れる。
function examDivider(m: Model) {
  const length = hall.north - .09 - divider.end
  m.at(divider.x, divider.end + length / 2, half, () => {
    m.block(0, 0, length, .14)
    m.box(0, 1.13, 0, length, 2.26, .095, plaster, 'wall')
    m.oak(0, .082, 0, length, .164, .123)
    m.oak(0, 2.27, 0, length, .05, .14)
    for (let i = 0; i <= 3; i++) {
      m.oak((length - .05) * (i / 3 - .5), 1.207, 0, .05, 2.086, .118)
    }
  })
}

function entrance(m: Model) {
  wall(m, outer.west - .09, -8.7)
  wall(m, -4.1, hall.west)
  m.box(-6.4, 2.655, 0, 4.6, .49, .18, plaster, 'wall')
  m.box(-6.4, 2.36, 0, 4.6, .1, .2, ink)
  for (const x of [-8, -4.8]) {
    m.block(x, 0, 1.4, .18, false)
    m.box(x, 1.16, 0, 1.4, 2.32, .03, interior.glass, 'glass')
    for (const y of [.1, 1, 1.085]) m.box(x, y, 0, 1.4, y < .2 ? .2 : .04, .05, teal)
    for (const dx of [-.68, .68]) m.box(x + dx, 1.15, 0, .05, 2.3, .1, ink)
  }
  m.box(-6.4, .003, -.69, 2.15, .006, 1.15, '#545f61', 'cloth')
  m.label('玄関', -6.4, 2.64, -.095, .63, .25, Math.PI)
}

// 待合側の袖壁の北端を回って廊下に入る。正面に戸口を見せない。
function partition(m: Model) {
  m.at(-4, 2.27, half, () => {
    wall(m, -1.04, 1.04)
    for (const x of [-1.04, 1.04]) m.oak(x, 1.45, 0, .046, 2.9, .215)
    m.label('診察室', 0, 1.73, -.101, .772, .246, Math.PI)
    for (let i = -6; i <= 6; i++) m.oak(i * .145, .682, -.103, .087, 1.22, .026)
  })
}

function roof(m: Model) {
  m.part(m.roof, () => {
    // 検査室前の廊下で折れる L 字の屋根。
    for (const [y, h, edge, color] of [[3, .2, .35, interior.ceiling], [3.16, .12, .37, teal], [3.24, .04, .22, '#adb1b0']] as const) {
      m.box(-1.5, y, 1, 16.2 + 2 * edge, h, 10.7 + 2 * edge, color)
      m.box(8.55 + edge, y, -.675, 3.9, h, 7.35 + 2 * edge, color)
    }
    for (const x of [-6.3, -.45, 4.25, 8.55]) {
      for (const z of [-3, -.4, 2.05, 4.7]) {
        if (x > 8 && z > 4) continue
        m.box(x, 2.866, z, 1.43, .067, .45, steel)
        m.box(x, 2.828, z, 1.37, .015, .39, '#fcfcf9', 'light')
      }
    }
  })
}

export function building(m: Model) {
  const { west, east, north, south } = hall
  const middle = west + roomWidth
  const lab = west + roomWidth * 2
  // 床材は壁の下で突き合わせる。
  m.box(-6.24, -.06, 1, 6.88, .12, 10.86, white, 'boards')
  m.box(3.89, -.06, -.675, 13.38, .12, 7.51, interior.vinyl, 'tile')
  m.box(-1.25, -.06, 4.755, 3.1, .12, 3.35, interior.vinyl, 'tile')
  m.box(3.49, -.06, 4.755, 6.38, .12, 3.35, white, 'boards')
  m.at(0, outer.north, 0, () => {
    wall(m, outer.west - .09, west)
    windowWall(m, west, middle, -.5, 1.35)
    windowWall(m, middle, lab, -.5 + roomWidth, 1.35)
    windowWall(m, lab, east + .09, 8.35, 1.9)
  })
  m.at(outer.west, 0, half, () => windowWall(m, -6.26, 4.26, -.95, 5.4))
  m.at(east, 0, -half, () => windowWall(m, -4.26, 2.91, 2.05, 1.06))
  m.at(west, 0, half, () => opening(m, -6.26, 4.26, -2.05, 1.34, '待合'))
  examDivider(m)
  m.at(lab, 0, half, () => wall(m, -1.01, 4.26))
  for (const x of [outer.staff, lab]) m.at(x, 0, half, () => wall(m, -6.26, -3.09))
  m.at(0, north, 0, () => {
    opening(m, west + .09, middle, door.x, door.w, '診察室 1')
    opening(m, middle, lab, door.x + roomWidth, door.w, '診察室 2')
    opening(m, lab, east - .09, 7.75, 1.13, '検査室')
  })
  slidingDoor(m, true)
  m.at(roomWidth, 0, 0, () => {
    slidingDoor(m, false)
    m.block(door.x, door.z, door.w, door.d, false)
  })
  m.at(0, south, 0, () => {
    opening(m, west + .09, outer.staff, -1.35, 1.06, 'お手洗い', -1)
    opening(m, outer.staff, lab, 1.6, 1.12, 'スタッフルーム', -1)
    wall(m, lab, east + .09)
    m.oak(4.355, .9, -.12, 4.09, .085, .065)
    m.oak(8.455, .9, -.12, 3.62, .085, .065)
  })
  m.at(0, outer.south, 0, () => {
    entrance(m)
    wall(m, west, outer.staff)
  })
  m.at(0, outer.south, Math.PI, () => windowWall(m, -lab - .09, -outer.staff, -4.1, 2.1))
  partition(m)
  for (const [name, x, z] of [
    ['診察室 1', door.x - .89, north + .349], ['診察室 2', door.x - .89 + roomWidth, north + .349], ['検査室', 6.95, north + .349],
    ['お手洗い', -2.17, south - .349], ['スタッフ', .798, south - .349],
  ] as const) {
    m.box(x, 2.254, z, .047, .228, .513, white)
    for (const s of [-1, 1]) m.label(name, x + s * .025, 2.254, z, .467, .19, s * half)
  }
  roof(m)
}
