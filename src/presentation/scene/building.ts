import { half, ink, Model, steel, teal, white } from './model.ts'
import { door } from './motion.ts'

const height = 2.9
const plaster = '#fffcf3'

function wall(m: Model, left: number, right: number) {
  const x = (left + right) / 2
  const w = right - left
  m.box(x, height / 2, 0, w, height, .18, plaster, 'wall')
  m.oak(x, .066, 0, w, .132, .208, '#e4dbcc')
  m.block(x, 0, w, .2, false)
  for (const side of [-1, 1]) m.face(x, .005, side * .108, w * 1.32, .38, 'shade', 0, -half)
}

function windowWall(m: Model, left: number, right: number, x: number, w: number) {
  wall(m, left, x - w / 2)
  wall(m, x + w / 2, right)
  m.block(x, 0, w, .36, false)
  m.box(x, .425, 0, w, .85, .18, plaster, 'wall')
  m.box(x, 2.7, 0, w, .4, .18, plaster, 'wall')
  m.box(x, 1.675, 0, w, 1.65, .018, '#b5edea', 'glass')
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

function slidingDoor(m: Model) {
  const { x, z, w } = door
  m.box(x - .982, 1.935, z + .136, .586, .25, .079, ink)
  m.part(m.occupied, () => {
    m.label('診察中', x - .982, 1.935, z + .177, .546, .214)
    m.box(x - .982, 2.078, z + .143, .447, .035, .039, '#8bfcc5', 'light')
  })
  m.part(m.switchPlate, () => {
    for (const side of [-1, 1]) {
      m.box(x - .81, 1.29, z + side * .115, .182, .218, .046, white)
      m.mark(x - .81, 1.29, z + side * .14, side < 0 ? Math.PI : 0)
    }
  })
  m.part(m.panel, () => {
    m.at(x, z, 0, () => {
      m.oak(0, 1.1, 0, w, 2.19, .069)
      for (const s of [-1, 1]) {
        m.box(0, 1.43, s * .036, .24, 1.22, .009, '#bbe0d9')
        m.box(-.49, 1.07, s * .088, .052, .4, .112, ink)
        m.box(-.49, 1.07, s * .149, .018, .35, .016, white)
      }
    })
  })
}

function entrance(m: Model) {
  wall(m, -9.09, -8.1)
  wall(m, -3.5, -2.8)
  m.box(-5.8, 2.655, 0, 4.6, .49, .18, plaster, 'wall')
  m.box(-5.8, 2.36, 0, 4.6, .1, .2, ink)
  for (const x of [-7.4, -4.2]) {
    m.block(x, 0, 1.4, .18, false)
    m.box(x, 1.16, 0, 1.4, 2.32, .03, '#85c1c3', 'glass')
    for (const y of [.1, 1, 1.085]) m.box(x, y, 0, 1.4, y < .2 ? .2 : .04, .05, teal)
    for (const dx of [-.68, .68]) m.box(x + dx, 1.15, 0, .05, 2.3, .1, ink)
  }
  m.box(-5.8, .003, -.69, 2.15, .006, 1.15, '#608c87')
  m.label('玄関', -5.8, 2.64, -.095, .63, .25, Math.PI)
}

export function building(m: Model) {
  // 床材は境界の壁の下で突き合わせ、遠景でも面が重ならないようにする。
  m.box(-5.94, -.06, .5, 6.28, .12, 11.16, '#fff6e9', 'boards')
  m.box(3.14, -.06, -1.24, 11.88, .12, 7.68, '#edf0df', 'tile')
  m.box(-.85, -.06, 4.34, 3.9, .12, 3.48, '#edf0df', 'tile')
  m.box(5.09, -.06, 4.34, 7.98, .12, 3.48, white, 'boards')
  m.at(0, -5, 0, () => {
    wall(m, -9.09, -2.8)
    windowWall(m, -2.8, 3.6, -.84, 3.21)
    windowWall(m, 3.6, 9.09, 6, 3)
  })
  m.at(-9, 0, half, () => windowWall(m, -5.91, 4.91, -.6, 5.9))
  m.at(9, 0, -half, () => windowWall(m, -4.91, 5.91, 1.56, 1.49))
  m.at(-2.8, 0, half, () => opening(m, -5.91, 4.91, -1.6, 1.79, '待合'))
  m.at(3.6, 0, half, () => wall(m, -.51, 4.91))
  m.at(1.1, 0, half, () => wall(m, -5.91, -2.69))
  m.at(0, .6, 0, () => {
    opening(m, -2.71, 3.6, door.x, door.w, '診察室')
    opening(m, 3.6, 8.91, 5.3, 1.25, '検査室')
  })
  m.at(0, 2.6, 0, () => {
    opening(m, -2.71, 1.1, -.62, 1.18, 'お手洗い', -1)
    opening(m, 1.1, 8.91, 3, 1.25, 'スタッフルーム', -1)
  })
  m.at(0, 6, 0, () => {
    entrance(m)
    wall(m, -2.8, 1.1)
  })
  m.at(0, 6, Math.PI, () => windowWall(m, -9.09, -1.1, -5.5, 4.1))
  slidingDoor(m)
  // 廊下を歩く向きから読める両面の突出し札。
  for (const [name, x, z] of [
    ['診察室', .77, .949], ['検査室', 4.441, .949],
    ['お手洗い', -1.49, 2.251], ['スタッフ', 2.149, 2.251],
  ] as const) {
    m.box(x, 2.254, z, .047, .228, .513, white)
    for (const s of [-1, 1]) m.label(name, x + s * .025, 2.254, z, .467, .19, s * half)
  }
  for (const z of [.72, 2.48]) {
    if (z > 1) m.oak(5, .9, z, 2, .085, .065)
    m.oak(7.46, .9, z, 2.59, .085, .065)
  }
  m.part(m.roof, () => {
    m.box(0, 3, .5, 18.7, .2, 11.7, '#fafbf5')
    m.box(0, 3.16, .5, 18.74, .12, 11.74, teal)
    m.box(0, 3.24, .5, 18.45, .04, 11.45, '#c5d8d7')
    for (const x of [-6, .3, 6.4]) for (const z of [-3.4, -.8, 1.6, 4.4]) {
      m.box(x, 2.866, z, 1.43, .067, .45, steel)
      m.box(x, 2.828, z, 1.37, .015, .39, '#fffef4', 'light')
    }
  })
}
