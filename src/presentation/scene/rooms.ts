import { half, ink, mint, Model, steel, teal, white } from './model.ts'
import { art, bed, cabinet, monitor, plant, seat, shelf, sink } from './furniture.ts'
import { chair } from './motion.ts'

function consulting(m: Model) {
  m.part(m.seat, () => seat(m, chair.x, chair.z, Math.PI, true))
  seat(m, chair.x, -2.84)
  bed(m, 2.84, -2.73)
  sink(m, 2.69, -4.59)
  shelf(m, 1.48, -4.59)
  plant(m, -2.28, -4.47, 1.19)
  plant(m, 3.02, -.63, .91)
  m.at(3.47, -2.81, -half, () => art(m, 0, 0))
  m.at(-2.115, -1.56, half, () => {
    m.block(0, 0, 2.33, 1.1)
    m.oak(0, .741, 0, 2.33, .065, 1.1)
    m.box(0, .405, -.365, 2.17, .592, .05, white)
    for (const dx of [-1.082, 1.082]) m.box(dx, .354, 0, .057, .708, .796, white)
    m.box(-.77, .36, 0, .51, .7, .737, '#dde8e6')
    for (let i = 0; i < 3; i++) {
      m.box(-.77, .17 + i * .211, .375, .492, .205, .03, white)
      m.box(-.77, .218 + i * .211, .397, .14, .014, .019, steel)
    }
    plant(m, .925, -.389, .417, .774)
    m.box(-.162, .792, .148, .29, .035, .38, '#507887')
    m.box(-.162, .814, .148, .271, .013, .354, white)
    m.rod(-.39, .836, .018, .095, .125, mint)
    for (const dx of [-.024, .003, .023]) m.rod(-.39 + dx, .885, .018, .013, .16, ink, 0, -dx * 6)
  })
  m.at(-2.042, -2.348, .865, () => monitor(m, 0, .774, 0))
}

function reception(m: Model) {
  m.at(-5.96, -4.85, 0, () => {
    m.oak(0, 1.45, 0, 3.55, 2.9, .09)
    for (let i = -22; i <= 22; i++) m.oak(i * .079, 1.45, .067, .051, 2.9, .047, '#fff3dd')
    m.soft(0, 1.93, .123, .842, .842, .063, white)
    m.box(0, 1.93, .17, .182, .565, .04, teal)
    m.box(0, 1.93, .173, .565, .182, .04, teal)
    cabinet(m, 0, .42, 3.47, 7)
    plant(m, 1.35, .435, .52, .875)
  })
  m.at(-5.96, -2.53, 0, () => {
    m.block(0, 0, 3.65, .89)
    m.box(0, .08, 0, 3.41, .16, .694, ink)
    m.soft(0, .587, 0, 3.57, .954, .814, '#fcf9ed', .105)
    m.oak(0, .555, .408, 3.29, .763, .025)
    for (let i = -23; i <= 23; i++) m.oak(i * .069, .555, .434, .047, .763, .028)
    m.soft(0, 1.062, 0, 3.67, .079, .895, white)
    m.label('受付', 0, .632, .453, 1.05, .466)
    monitor(m, -.89, 1.102, -.16)
    plant(m, 1.423, .012, .498, 1.102)
    for (const x of [.666, .89]) {
      m.box(x, 1.136, .126, .197, .067, .276, mint)
      m.box(x, 1.174, .126, .198, .016, .277, white)
    }
  })
  m.part(m.roof, () => {
    for (const x of [-7.24, -5.96, -4.68]) {
      m.rod(x, 2.611, -2.53, .012, .579, ink)
      m.rod(x, 2.303, -2.53, .077, .12, '#c49053')
      m.rod(x, 2.208, -2.53, .146, .17, teal, 0, 0, 2.9)
      m.ball(x, 2.135, -2.53, .209, .147, .209, '#fff7da')
    }
  })
  plant(m, -8.386, -2.19, 1.38)
  plant(m, -3.48, -2.39, 1.14)
  m.at(-2.93, -.65, -half, () => art(m, 0, 0, 1.23))
  m.at(-2.93, 4.19, -half, () => art(m, 0, 0))
  plant(m, -3.46, 5.16, 1.2)
  for (const z of [.44, 2.31]) {
    m.at(-7.117, z, Math.PI, () => {
      m.block(0, 0, 2.506, .657)
      for (const x of [-1, 1]) for (const dz of [-.212, .212]) m.rod(x, .18, dz, .055, .36, steel)
      m.oak(0, .359, 0, 2.491, .099, .58)
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * .607
        const color = z < 1 ? '#63b5a5' : '#548f96'
        m.soft(x, .469, 0, .597, .147, .582, color, .055)
        m.soft(x, .727, -.257, .597, .57, .132, color, .061, -.12)
      }
      for (const x of [-1.225, 1.225]) {
        m.box(x, .497, 0, .045, .298, .473, white)
        m.oak(x, .665, 0, .075, .049, .542)
      }
    })
  }
}

function staff(m: Model) {
  m.at(2.36, 5.59, Math.PI, () => {
    cabinet(m, 0, 0, 2.2, 4)
    plant(m, .66, 0, .54, .875)
  })
  m.at(8.605, 4.314, -half, () => {
    for (let i = -2; i <= 2; i++) {
      const x = i * .543
      m.block(x, 0, .543, .569)
      m.box(x, 1, 0, .543, 2, .54, '#afc0c1')
      m.box(x, 1, .274, .535, 1.981, .026, '#d5e7e5')
      m.box(x - .16, 1.067, .304, .04, .168, .033, steel)
      for (let j = 0; j < 3; j++) m.box(x, 1.727 + j * .039, .289, .245, .014, .005, steel)
    }
  })
  m.block(5.56, 4.29, 2.037, .853)
  m.oak(5.56, .72, 4.29, 2.037, .075, .853)
  for (const s of [-1, 1]) {
    for (const dx of [-.86, .86]) m.rod(5.56 + dx, .344, 4.29 + s * .333, .058, .688, ink)
    for (const dx of [-.52, .52]) seat(m, 5.56 + dx, 4.29 + s * .744, s > 0 ? Math.PI : 0)
  }
  plant(m, 5.56, 4.29, .35, .758)
}

export function rooms(m: Model) {
  consulting(m)
  reception(m)
  staff(m)
  bed(m, 7.95, -2.82)
  cabinet(m, 6.152, -4.419, 2.1, 4)
  monitor(m, 6.152, .875, -4.515)
  shelf(m, 4.351, -4.419)
  seat(m, 6.152, -3.415, Math.PI)
  plant(m, 8.4, -.201)
  m.at(3.73, -2.18, half, () => art(m, 0, 0))
  m.at(8.87, -2.83, -half, () => art(m, 0, 0))
  m.at(8.87, 1.56, -half, () => plant(m, 0, .504, 1.183))
  // お手洗いの手洗い台、便座と手すり
  m.at(-2.39, 4.45, half, () => sink(m, 0, 0))
  m.at(-.09, 5.451, Math.PI, () => {
    m.block(0, 0, .54, .896)
    m.soft(0, .525, -.295, .521, .858, .276, white, .065)
    m.rod(0, .953, -.295, .071, .014, steel)
    m.rod(0, .167, .059, .321, .334, white)
    m.ball(0, .313, .122, .471, .331, .627, white)
    m.soft(0, .478, .122, .465, .075, .598, '#edf4f4')
    m.rod(.457, .656, -.147, .045, .672, steel, half)
  })
}
