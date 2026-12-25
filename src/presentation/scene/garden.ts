import { outdoor } from './palette.ts'
import { half, ink, Model, steel, teal, white } from './model.ts'

function tree(m: Model, x: number, z: number, size: number) {
  m.block(x, z, .359 * size, .359 * size, false)
  m.face(x, .006, z, 3.7 * size, 3.7 * size, 'shade', 0, -half)
  m.rod(x, 1.41 * size, z, .178 * size, 2.91 * size, '#6d5747', 0, 0, 1.35)
  for (const side of [-1, 1]) {
    m.rod(x + side * .347 * size, 2.06 * size, z, .091 * size, 1.248 * size, '#6d5747', 0, -.71 * side)
  }
  const colors = outdoor.leaves
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.4 + z
    const r = (1.158 - i * .071) * size
    m.bush(x + Math.sin(angle) * r, (2.67 + i * .124) * size, z + Math.cos(angle) * r,
      1.589 * size, 1.754 * size, 1.494 * size, colors[(i + Math.floor(Math.abs(z))) % 4], angle)
  }
}

function car(m: Model, x: number, tint: string) {
  m.at(x, 10.1, 0, () => {
    m.block(0, 0, 1.86, 4.13)
    m.asset('car', { paint: tint }, () => {
      m.soft(0, .649, 0, 1.795, .73, 4.13, tint, .224)
      m.soft(0, 1.137, -.235, 1.654, .911, 2.622, '#405965', .347)
      m.soft(0, 1.556, -.259, 1.414, .136, 2.104, tint)
      m.soft(0, .395, 2.01, 1.581, .179, .128, ink)
      m.box(0, .678, 2.069, .793, .237, .018, ink)
      for (const side of [-1, 1]) {
        m.box(.82 * side, 1.19, -.211, .048, .47, .103, tint)
        m.soft(.589 * side, .804, 2.005, .386, .159, .113, '#fff4d0')
        m.soft(.589 * side, .804, -2.005, .386, .159, .113, '#b24737')
        m.ball(.905 * side, 1.046, .751, .24, .151, .211, tint)
        for (const dz of [-1.277, 1.277]) {
          m.rod(.827 * side, .336, dz, .681, .239, '#273137', 0, half)
          m.rod(.948 * side, .336, dz, .439, .027, steel, 0, half)
          m.rod(.965 * side, .336, dz, .181, .02, ink, 0, half)
        }
      }
    })
  })
}

function grounds(m: Model) {
  m.box(0, -.159, 0, 230, .281, 230, outdoor.grass, 'grass')
  m.box(.5, -.071, 12.5, 26.3, .13, 13, outdoor.asphalt, 'asphalt')
  m.box(.45, -.031, 6.848, 20.3, .061, 1.557, outdoor.stone, 'paving')
  m.box(-6.41, -.025, 12.96, 3.6, .048, 10.63, outdoor.stone, 'paving')
  for (let i = 0; i < 5; i++) {
    m.box(-2.2 + i * 2.767, -.003, 10.194, .091, .005, 5.1, white)
  }
  car(m, -.804, '#eef0f0')
  car(m, 4.717, '#4b606d')

  // 玄関の木の縦格子、ひさしと看板
  m.box(-6.4, 2.854, 7.235, 6.369, .172, 2.293, white)
  m.box(-6.4, 2.847, 8.39, 6.39, .151, .063, teal)
  m.label('脳神経内科クリニック', -6.4, 2.748, 8.435, 4.61, .476)
  for (const x of [-8.81, -3.782]) {
    m.block(x, 7.912, .186, .186)
    m.box(x, 1.384, 7.912, .186, 2.768, .186, white)
    for (let i = -2; i <= 2; i++) m.oak(x + i * .109, 1.376, 6.15, .079, 2.752, .12)
  }
  m.box(-1.2, 1.629, 6.112, 1.137, 1.137, .064, white)
  m.box(-1.2, 1.629, 6.175, .265, .897, .068, teal)
  m.box(-1.2, 1.629, 6.179, .897, .265, .068, teal)
}

export function garden(m: Model) {
  m.at(0, .35, 0, () => grounds(m))
  tree(m, 8.9, 5.5, .9)
  for (let i = 0; i < 8; i++) {
    tree(m, -12.8, -7.4 + 3.55 * i, .89 + .16 * (i % 3))
    tree(m, 13.8, -6.4 + 3.35 * i, 1.18 - .16 * (i % 3))
  }
  for (let i = -2; i <= 2; i++) {
    tree(m, i * 4.6 + .5, -9.07, 1.19 + .16 * Math.sin(i))
    tree(m, i * 4.9 + .5, 20.89, 1.02 + .26 * Math.cos(i))
  }
  for (const x of [-13.55, 14.55]) m.block(x, 5, .5, 30.8, false)
  for (const z of [-10.4, 20.35]) m.block(.5, z, 28.1, .5, false)
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20
    // 刈り込んだ高さと向きを、株ごとに少しずつ変える。
    const grown = 1 + .09 * Math.sin(i * 2.4) + .05 * Math.sin(i * 5.3 + 1)
    m.grove(Math.sin(a) * 48, -.05, Math.cos(a) * 48, 39, 12 + 7 * Math.sin(3 * i), 26, outdoor.distant, a)
    for (const x of [-13.6, 14.6]) {
      m.bush(x, .343, i * .79 - 10.4, 1.04, 1.362 * grown, 1.455, outdoor.hedge[i % 2], i * 2.4)
    }
    for (const z of [-10.58, 20.53]) {
      m.bush(i * .723 - 13.6, .337, z, 1.36, 1.391 * grown, .974, outdoor.hedge[(i + 1) % 2], i * 2.4)
    }
  }
}
