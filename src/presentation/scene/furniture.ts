import { interior } from './palette.ts'
import { half, ink, Model, mint, steel, teal, white } from './model.ts'
import { chair } from './motion.ts'

export function plant(m: Model, x: number, z: number, scale = 1, y = 0) {
  if (!y) m.block(x, z, .46 * scale, .46 * scale)
  m.asset('plant', {}, () => {
    m.rod(x, y + .204 * scale, z, .405 * scale, .408 * scale, '#fcf6ed', 0, 0, .74)
    m.rod(x, y + .404 * scale, z, .362 * scale, .015 * scale, '#675341')
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4
      const r = (.22 - .012 * i) * scale
      const h = (.6 + i * .036) * scale
      m.ball(x + r * Math.cos(a), y + h, z - r * Math.sin(a), .093 * scale, .62 * scale,
        .17 * scale, interior.plant[i % 3], a, -.95 + .051 * i)
    }
  }, x, y, z, scale)
}

export function art(m: Model, x: number, z: number, size = 1) {
  m.oak(x, 1.58, z, 1.32 * size, .94 * size, .055)
  m.box(x, 1.58, z + .03, 1.27 * size, .89 * size, .009, white)
  m.face(x, 1.58, z + .036, 1.095 * size, .73 * size, 'art')
}

export function cabinet(m: Model, x: number, z: number, w: number, count: number) {
  m.block(x, z, w, .55)
  m.asset('cabinet_' + Math.round(w * 100), {}, () => {
    m.box(x, .06, z, w - .08, .12, .44, steel)
    m.box(x, .46, z, w, .74, .5, '#afb2b1')
    m.oak(x, .847, z, w + .024, .055, .56)
    for (let i = 0; i < count; i++) {
      const cx = x + w * ((i + .5) / count - .5)
      m.box(cx, .462, z + .254, w / count - .007, .719, .026, white)
      m.box(cx, .772, z + .285, .135, .019, .038, steel)
    }
  }, x, 0, z)
}

export function sink(m: Model, x: number, z: number) {
  cabinet(m, x, z, .88, 2)
  m.asset('sink', {}, () => {
    m.soft(x, .915, z, .72, .108, .43, steel)
    m.ball(x, .962, z + .02, .58, .027, .345, steel)
    m.rod(x, 1.06, z - .165, .047, .209, steel)
    m.rod(x, 1.15, z - .102, .041, .155, steel, half)
    m.rod(x - .293, 1.041, z - .123, .079, .151, mint)
    m.rod(x - .293, 1.143, z - .123, .033, .055, white)
    m.box(x - .293, 1.17, z - .105, .022, .012, .057, white)
    m.box(x, 1.56, z - .269, .76, .684, .05, steel)
    m.box(x, 1.56, z - .241, .716, .64, .012, '#b8c2c6', 'metal')
  }, x, 0, z)
}

export function shelf(m: Model, x: number, z: number) {
  cabinet(m, x, z, 1.2, 3)
  m.asset('shelf', {}, () => {
    m.oak(x, 1.438, z - .24, 1.2, 1.13, .045, '#d5c2a4')
    for (const dx of [-.58, .58]) m.oak(x + dx, 1.438, z, .04, 1.13, .51)
    for (let row = 0; row < 3; row++) {
      const y = .875 + row * .38
      m.oak(x, y + .36, z, 1.2, .04, .51)
      for (let i = 0; i < 6; i++) {
        const dx = x + (row === 1 ? -1 : 1) * (.51 - .078 * i)
        m.box(dx, y + .152, z + .048, .072, .304, .27, [mint, white, teal, '#bb936a'][i % 4])
        m.box(dx, y + .193, z + .185, .041, .122, .006, '#fffbee')
        m.rod(dx, y + .058, z + .187, .022, .009, ink, half)
      }
      const cx = x + (row === 1 ? .263 : -.263)
      m.box(cx, y + .102, z, .45, .204, .382, '#ecf2eb')
      m.box(cx, y + .213, z, .47, .024, .401, white)
      m.box(cx, y + .131, z + .196, .11, .026, .012, steel)
    }
  }, x, 0, z)
}

export function bed(m: Model, x: number, z: number) {
  m.block(x, z, .84, 2.05)
  m.at(x, z, 0, () => m.asset('bed', {}, () => bedFrame(m, 0, 0)))
}

function bedFrame(m: Model, x: number, z: number) {
  for (const dx of [-.325, .325]) for (const dz of [-.86, .86]) {
    m.rod(x + dx, .304, z + dz, .052, .574, steel)
    m.rod(x + dx, .025, z + dz, .069, .05, ink)
  }
  m.soft(x, .561, z, .78, .107, 1.98, white)
  m.soft(x, .684, z, .84, .15, 2.05, interior.pad, .057)
  m.soft(x, .82, z - .744, .585, .125, .387, '#fffdfa', .06, 0, 'cloth')
  m.soft(x, .76, z + .615, .85, .034, .47, '#f6faf0', .016)
  for (const dx of [-.418, .418]) m.box(x + dx, .668, z + .615, .012, .172, .47, '#f6faf0')
}

// 椅子はローカルの +z を向く。
export function seat(m: Model, x: number, z: number, angle = 0, doctor = false, active = false) {
  m.at(x, z, angle, () => {
    m.block(0, 0, doctor ? chair.w : .51, doctor ? chair.d : .53)
    const color = doctor ? ink : teal
    if (active) {
      m.mark(0, .792, -.18)
      m.mark(0, .792, -.296, Math.PI)
    }
    m.asset(doctor ? 'office_chair' : 'chair', { cloth: color }, () => chairFrame(m, color, doctor))
  })
}

function chairFrame(m: Model, color: string, doctor: boolean) {
  m.soft(0, .45, 0, .506, .099, .478, color, .048, 0, 'cloth')
  m.soft(0, .765, -.237, .497, .398, .087, color, .043, -.11, 'cloth')
  for (const s of [-1, 1]) {
    m.rod(s * .188, .555, -.194, .029, .276, steel)
    if (!doctor) {
      for (const dz of [-.184, .184]) m.rod(s * .196, .208, dz, .031, .416, steel)
    } else {
      m.rod(s * .263, .544, .018, .028, .235, steel)
      m.soft(s * .263, .664, .012, .067, .056, .327, ink)
    }
  }
  if (!doctor) return
  m.rod(0, .235, 0, .087, .361, steel)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4
    const px = Math.sin(a) * .245
    const pz = Math.cos(a) * .245
    m.box(px / 2, .089, pz / 2, .046, .033, .269, ink, 'matte', a)
    m.ball(px, .039, pz, .078, .078, .078, ink)
  }
}

export const screen = { height: .349, width: .612, rise: .348, front: .058 }

export function monitor(m: Model, x: number, y: number, z: number, offset = 0, interactive = false) {
  m.asset('monitor', {}, () => {
    m.soft(x, y + .014, z, .241, .028, .17, steel)
    m.box(x, y + .145, z, .063, .246, .048, ink)
    m.soft(x, y + .343, z + .03, .647, .394, .053, ink, .018)
  }, x, y, z)
  m.face(x, y + screen.rise, z + screen.front, screen.width, screen.height, interactive ? 'desktop' : 'art')
  x += offset
  m.asset('keyboard', {}, () => {
    m.box(x, y + .014, z + .283, .413, .028, .141, ink, 'plastic')
    for (let i = 0; i < 14; i++) for (let j = 0; j < 5; j++) {
      if (j === 4 && i >= 4 && i <= 9) continue
      m.box(x + (i - 6.5) * .028, y + .033, z + .233 + j * .025, .025, .013, .021, i === 13 ? mint : white, 'plastic')
    }
    m.box(x, y + .033, z + .333, .164, .013, .021, white, 'plastic')
    m.ball(x + .268, y + .023, z + .219, .07, .046, .116, ink)
    m.ball(x + .268, y + .045, z + .199, .009, .011, .028, steel)
  }, x, y, z)
}
