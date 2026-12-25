import { interior } from './palette.ts'
import { breakRoom, cart, consultingDetails, washroom } from './equipment.ts'
import { counter, waiting } from './lobby.ts'
import { half, ink, Model, steel, teal, white } from './model.ts'
import { art, bed, cabinet, monitor, plant, seat, shelf, sink } from './furniture.ts'
import { workstation } from './desk.ts'
import { bedside, benches, chair, counterAt, door, outer, patientSeat, roomX, seatAngle } from './motion.ts'

function consulting(m: Model, active: boolean) {
  const side = active ? 1 : -1
  const x = (value: number) => roomX(value, active)
  m.part(active ? m.seat : m.main, () => seat(m, x(chair.x), chair.z, side * seatAngle, true, active))
  seat(m, x(patientSeat.x), patientSeat.z, Math.PI + side * seatAngle)
  bed(m, x(bedside.x), bedside.z)
  sink(m, x(-2.2), outer.north + .41)
  m.at(active ? -2.07 : 2.8, door.z - .41, Math.PI, () => shelf(m, 0, 0))
  m.at(x(-2.67), -1.49, side * half, () => art(m, 0, 0))
  // 戸を開けたとき、患者の横顔を隠す腰板付きのついたて。
  const width = 1.53
  m.at(active ? -.3 : 5.725, active ? door.z - .855 : .05, active ? half : 0, () => {
    m.block(0, 0, width, .08)
    m.asset('screen_' + Math.round(width * 100), {}, () => {
      m.oak(0, .46, 0, width, .92, .074)
      m.box(0, 1.382, 0, width, .924, .044, interior.screen)
      for (const x of [-1, 1]) m.oak(x * (width / 2 - .035), 1.382, 0, .07, .924, .074)
      m.oak(0, 1.863, 0, width, .038, .08)
    })
  })
  workstation(m, active)
  consultingDetails(m, active)
}

function receptionDesk(m: Model) {
  m.at(counterAt.x, outer.north + .15, 0, () => {
    m.oak(0, 1.45, 0, 3.55, 2.9, .09)
    for (let i = -22; i <= 22; i++) m.oak(i * .079, 1.45, .067, .051, 2.9, .047, '#f6efe9')
    m.soft(0, 1.93, .123, .842, .842, .063, white)
    m.box(0, 1.93, .17, .182, .565, .04, teal)
    m.box(0, 1.93, .173, .565, .182, .04, teal)
    cabinet(m, 0, .42, 3.47, 7)
    plant(m, 1.35, .435, .52, .875)
  })
  m.at(counterAt.x, counterAt.z, 0, () => {
    m.block(0, 0, 3.65, .89)
    m.asset('counter', {}, () => {
      m.box(0, .08, 0, 3.41, .16, .694, ink)
      m.soft(0, .587, 0, 3.57, .954, .814, interior.ceiling, .105)
      m.oak(0, .555, .408, 3.29, .763, .025)
      for (let i = -23; i <= 23; i++) m.oak(i * .069, .555, .434, .047, .763, .028)
      m.soft(0, 1.062, 0, 3.67, .079, .895, white)
    })
    m.label('受付', 0, .632, .464, 1.05, .466)
  })
  counter(m)
  m.part(m.roof, () => {
    const { z } = counterAt
    for (const dx of [-1.28, 0, 1.28]) {
      const x = counterAt.x + dx
      m.rod(x, 2.611, z, .012, .579, ink)
      m.rod(x, 2.303, z, .077, .12, '#c49053')
      m.rod(x, 2.208, z, .146, .17, teal, 0, 0, 2.9)
      m.ball(x, 2.135, z, .209, .147, .209, '#fff7ed')
    }
  })
  plant(m, outer.west + .56, -.77, 1.38)
  plant(m, -3.48, -1.44, 1.14)
}

function reception(m: Model) {
  receptionDesk(m)
  waiting(m)
  for (const z of [benches.front, benches.back]) {
    m.at(benches.x, z, Math.PI, () => {
      m.block(0, 0, 2.506, .657)
      const color = z === benches.front ? interior.bench : interior.seat
      m.asset('bench', { cloth: color }, () => {
        for (const x of [-1, 1]) for (const dz of [-.212, .212]) m.rod(x, .18, dz, .055, .36, steel)
        m.oak(0, .359, 0, 2.491, .099, .58)
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * benches.spacing
          m.soft(x, .469, 0, .597, .147, .582, color, .055, 0, 'cloth')
          m.soft(x, .727, -.257, .597, .57, .132, color, .061, -.12, 'cloth')
        }
        for (const x of [-1.225, 1.225]) {
          m.box(x, .497, 0, .045, .298, .473, white)
          m.oak(x, .665, 0, .075, .049, .542)
        }
      })
    })
  }
}

function staff(m: Model) {
  m.at(.71, 4.3, half, () => {
    cabinet(m, 0, 0, 2.2, 4)
    plant(m, -.59, 0, .54, .875)
  })
  m.at(6.205, 4.5, -half, () => {
    for (let i = -1.5; i <= 1.5; i++) {
      const x = i * .543
      m.block(x, 0, .543, .569)
      m.asset('locker', {}, () => {
        m.box(x, 1, 0, .543, 2, .54, '#9b9fa2')
        m.box(x, 1, .274, .535, 1.981, .026, '#d4d7d6')
        m.box(x - .16, 1.067, .304, .04, .168, .033, steel)
        for (let j = 0; j < 3; j++) m.box(x, 1.727 + j * .039, .289, .245, .014, .005, steel)
      }, x)
    }
  })
  // 机の北側を空け、入口からロッカーまで通れるようにする。
  m.at(3.45, 4.9, 0, () => {
    m.block(0, 0, 2.037, .853)
    m.asset('table', {}, () => {
      m.oak(0, .72, 0, 2.037, .075, .853)
      for (const s of [-1, 1]) for (const dx of [-.86, .86]) m.rod(dx, .344, s * .333, .058, .688, ink)
    })
    for (const s of [-1, 1]) seat(m, .52 * s, .744, Math.PI)
    plant(m, 0, 0, .35, .758)
  })
}

export function rooms(m: Model) {
  consulting(m, true)
  consulting(m, false)
  reception(m)
  staff(m)
  cart(m)
  breakRoom(m)
  washroom(m)
  bed(m, 9.93, -3.07)
  cabinet(m, 7.77, -3.88, 2.1, 4)
  monitor(m, 7.77, .875, -3.975)
  m.at(7.01, -2.5, half, () => shelf(m, 0, 0))
  seat(m, 7.77, -2.92, Math.PI)
  plant(m, 9.98, .515)
  m.at(6.73, -.6, half, () => art(m, 0, 0))
  m.at(10.37, -3.13, -half, () => art(m, 0, 0))
  // お手洗いの手洗い台、便座と手すり
  m.at(-2.39, 4.5, half, () => sink(m, 0, 0))
  m.at(-.95, outer.south - .549, Math.PI, () => {
    m.block(0, 0, .54, .896)
    m.asset('toilet', {}, () => {
      m.soft(0, .525, -.295, .521, .858, .276, white, .065)
      m.rod(0, .953, -.295, .071, .014, steel)
      m.rod(0, .167, .059, .321, .334, white)
      m.ball(0, .313, .122, .471, .331, .627, white)
      m.soft(0, .478, .122, .465, .075, .598, '#edf4f4')
    })
    m.rod(.457, .656, -.147, .045, .672, steel, half)
  })
}
