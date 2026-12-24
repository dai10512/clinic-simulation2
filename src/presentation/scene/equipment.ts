import { interior } from './palette.ts'
import { dispenser } from './desk.ts'
import { seat } from './furniture.ts'
import { half, ink, mint, type Model, steel, teal, white } from './model.ts'
import { basket, bedside, door, outer, roomX } from './motion.ts'

function pedalBin(m: Model, x: number, z: number) {
  m.block(x, z, .274, .31)
  m.asset('bin', {}, () => {
    m.rod(x, .194, z, .26, .388, '#d0dcdc', 0, 0, .86)
    m.rod(x, .371, z, .264, .045, ink)
    m.rod(x, .407, z, .274, .042, white)
    m.box(x, .032, z + .114, .107, .035, .111, steel)
  }, x, 0, z)
}

// 枕元と足元に布を分け、医師席に面したレールの中央を開けておく。
function curtain(m: Model, active: boolean) {
  const side = active ? 1 : -1
  const rail = roomX(bedside.x - .53, active)
  const foot = bedside.z + 1.13
  m.box(rail, 2.66, bedside.z, .036, .042, 2.26, white)
  m.box(rail + side * .47, 2.66, foot, .976, .042, .036, white)
  for (const x of [rail, rail + side * .93]) for (const z of [foot, foot - 2.26]) {
    if (x === rail || z === foot) m.rod(x, 2.786, z, .019, .228, steel)
  }
  function folds(n: number) {
    const width = .108 * n
    m.block(width / 2, 0, width, .09, false)
    m.asset('curtain', {}, () => {
      for (let i = 0; i < n; i++) {
        const x = (i + .5) * .108
        m.rod(x, 2.575, 0, .015, .149, steel)
        for (const s of [-1, 1]) {
          const dx = x + s * .027
          const a = s * .82
          m.box(dx, 1.338, 0, .081, 2.334, .009, s > 0 ? interior.linen : '#e5e2da', 'cloth', a)
          m.box(dx, 2.346, 0, .082, .046, .011, interior.hem, 'cloth', a)
          m.box(dx, .21, 0, .082, .078, .011, interior.hem, 'cloth', a)
        }
      }
    })
  }
  m.at(rail, foot - 2.19, -half, () => folds(8))
  m.at(rail + side * .108, foot, active ? 0 : Math.PI, () => folds(8))
}

export function consultingDetails(m: Model, active: boolean) {
  curtain(m, active)
  seat(m, active ? -.95 : 6.1, active ? door.z - .41 : -.36, Math.PI + (active ? -.18 : .18))
  m.at(roomX(basket.x, active), basket.z, 0, () => {
    m.block(0, 0, .37, .454)
    m.asset('basket', {}, () => {
      m.box(0, .068, 0, .365, .052, .449, '#96765d')
      for (const s of [-1, 1]) {
        m.box(0, .183, s * .217, .364, .218, .016, '#c4a589')
        m.box(s * .176, .183, 0, .016, .218, .424, '#c4a589')
        for (let i = 0; i < 6; i++) {
          m.box(0, .101 + i * .038, s * .225, .347, .009, .003, '#a37f62')
          m.box(s * .184, .101 + i * .038, 0, .003, .009, .418, '#a37f62')
        }
        m.box(0, .298, s * .217, .374, .03, .022, ink)
        m.box(s * .176, .298, 0, .022, .03, .419, ink)
        for (const z of [-.17, .17]) m.rod(s * .146, .024, z, .038, .048, ink)
      }
    })
  })
  const x = roomX(-1.57, active)
  // 北の壁に並ぶごみ箱、紙タオル、消毒液。z は壁の中心から測る。
  m.at(0, outer.north, 0, () => {
    pedalBin(m, x, .455)
    m.soft(x, 1.545, .188, .347, .309, .15, white)
    m.box(x, 1.435, .267, .255, .025, .012, ink)
    m.box(x, 1.38, .276, .196, .113, .008, '#edf5ed')
    m.box(x, 1.608, .267, .044, .085, .012, mint)
    dispenser(m, roomX(-1.895, active), .97, .323)
    m.soft(x, 1.196, .179, .138, .212, .126, white, .021)
    m.box(x, 1.186, .246, .07, .103, .012, mint)
    m.rod(x, 1.085, .208, .037, .036, steel)
  })
}

export function cart(m: Model) {
  m.at(8.9, -1.2, -.26, () => {
    m.block(0, 0, .614, .406)
    m.asset('cart', {}, () => {
      for (const s of [-1, 1]) for (const z of [-.17, .17]) {
        m.rod(s * .276, .495, z, .025, .874, steel)
        m.rod(s * .276, .055, z, .11, .04, ink, half)
        m.rod(s * .276, .055, z, .053, .044, white, half)
      }
      for (const y of [.192, .517, .862]) {
        m.box(0, y, 0, .606, .038, .39, white)
        for (const s of [-1, 1]) m.box(0, y + .032, .19 * s, .606, .029, .015, steel)
      }
      m.rod(.276, .93, 0, .028, .36, steel, half)
      m.box(-.11, .623, 0, .318, .17, .32, mint)
      m.box(-.11, .72, 0, .332, .026, .331, white)
      for (let i = 0; i < 3; i++) m.box(.092, .899 + i * .035, 0, .27, .034, .23, i === 1 ? mint : white)
    })
  })
  m.at(9.05, -2.3, 0, () => {
    m.block(0, 0, .43, .43)
    m.asset('stool', { cloth: teal }, () => {
      m.rod(0, .031, 0, .416, .062, steel)
      m.rod(0, .28, 0, .066, .46, steel)
      m.rod(0, .51, 0, .39, .092, teal)
    })
  })
  m.at(10.38, -3.2, -half, () => {
    m.box(0, .425, 0, .276, .145, .044, white)
    for (const x of [-.09, 0, .09]) for (const dx of [-.014, .014]) {
      m.box(x + dx, .425, .024, .01, .041, .008, ink)
    }
  })
}

export function breakRoom(m: Model) {
  m.at(1.48, outer.south - .508, Math.PI, () => {
    m.block(0, 0, .741, .76)
    m.asset('fridge', {}, () => {
      m.soft(0, .837, 0, .72, 1.674, .652, '#c4d3d3')
      for (const [y, h] of [[.368, .62], [1.17, .955]]) {
        m.soft(0, y, .338, .71, h, .092, white)
        m.box(-.27, y, .404, .039, .399, .046, steel)
      }
    })
  })
  m.at(.76, 3.83, half, () => {
    m.soft(0, 1.039, 0, .533, .328, .391, white)
    m.box(-.045, 1.042, .197, .394, .266, .013, ink)
    m.box(-.067, 1.042, .205, .282, .194, .008, '#455e64')
    m.box(.118, 1.042, .222, .024, .214, .048, steel)
    for (const y of [.981, 1.113]) m.rod(.206, y, .2, .074, .048, steel, half)
    m.rod(.526, .892, 0, .2, .035, ink)
    m.rod(.526, 1.017, 0, .154, .224, white, 0, 0, 1.26)
    m.rod(.526, 1.135, 0, .159, .024, ink)
    m.rod(.446, 1.079, 0, .063, .143, white, 0, .65)
    m.rod(.673, 1.025, 0, .023, .129, ink)
    for (const y of [.965, 1.087]) m.rod(.626, y, 0, .023, .108, ink, 0, half)
  })
  m.at(4.2, 3.136, 0, () => {
    m.box(0, 1.555, 0, 1.57, .988, .064, steel)
    m.box(0, 1.555, .034, 1.52, .943, .013, white)
    m.box(0, 1.066, .064, 1.53, .021, .115, steel)
    for (let i = 0; i < 3; i++) {
      m.box(-.57 + .23 * i, 1.75, .046, .2, .284, .009, ['#ffebac', mint, '#ffe0c5'][i])
      m.rod(-.57 + .23 * i, 1.882, .057, .035, .019, teal, half)
      m.box(.19 + .164 * i, 1.087, .082, .134, .02, .021, [ink, teal, '#c15c49'][i])
    }
  })
  m.at(2.9, 3.19, 0, () => {
    m.rod(0, 2, 0, .05, .22, steel, half)
    m.soft(0, 1.481, .084, .413, .932, .105, white)
    m.box(0, 1.458, .139, .011, .867, .009, '#cededb')
    for (const s of [-1, 1]) {
      m.rod(s * .105, 1.96, .083, .027, .243, ink, 0, -s * 1.18)
      m.rod(s * .231, 1.604, .079, .127, .636, '#edf5f1', 0, s * .145)
      m.box(s * .108, 1.297, .147, .133, .157, .012, '#e0e9e5')
    }
  })
}

export function washroom(m: Model) {
  pedalBin(m, -.15, outer.south - .51)
  m.at(-1.65, outer.south - .18, Math.PI, () => {
    m.box(0, .855, 0, .211, .232, .137, steel)
    m.rod(0, .855, .116, .158, .155, white, 0, half)
    m.box(0, .773, .192, .152, .166, .009, white)
    m.box(0, .955, .086, .211, .026, .238, '#dae3e2')
    m.box(0, 2.322, 0, .422, .416, .128, white)
    for (let i = -4; i <= 4; i++) m.box(0, 2.322 + i * .04, .065, .34, .018, .007, steel)
  })
  m.rod(.131, 1.682, 3.98, .032, .133, steel, 0, half)
  m.rod(.072, 1.724, 3.98, .032, .102, steel)
}
