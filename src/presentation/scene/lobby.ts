import { interior } from './palette.ts'
import { clock, dispenser, pens } from './desk.ts'
import { monitor, plant } from './furniture.ts'
import { half, ink, mint, type Model, steel, teal, white } from './model.ts'
import { counterAt, outer } from './motion.ts'

function timetable(m: Model) {
  m.box(0, 1.992, 0, .87, .542, .051, white)
  m.label('診療時間', 0, 2.154, .028, .812, .143)
  for (let i = -3; i <= 3; i++) {
    m.box(.106 * i, 1.973, .028, .099, .04, .006, mint)
    for (const y of [1.812, 1.892]) {
      m.rod(.106 * i, y, .034, i === 3 ? .012 : .038, .011, teal, half)
    }
  }
  for (let i = 0; i <= 3; i++) m.box(0, 1.772 + .083 * i, .028, .767, .006, .006, steel)
}

export function counter(m: Model) {
  // アクリル板の下は書類を渡せる高さまで開ける。
  const { x, z } = counterAt
  const back = outer.north + .15
  m.at(x, z, 0, () => {
    // 会計と受付の手元を分ける不透明な側板。
    m.soft(-.68, 1.382, .26, .034, .56, .37, interior.screen, .012)
    m.oak(-.68, 1.667, .26, .039, .017, .37)
    m.box(0, 1.638, .118, 1.473, .799, .012, interior.glass, 'glass')
    for (const x of [-.73, .73]) {
      m.box(x, 1.57, .118, .021, .937, .024, steel)
      m.box(x, 1.117, .118, .074, .03, .196, ink)
    }
    for (const y of [1.237, 2.04]) m.box(0, y, .118, 1.477, .012, .018, white)
    m.box(.23, 1.111, .304, .277, .019, .194, mint)
    for (const s of [-1, 1]) {
      m.box(.23 + s * .135, 1.129, .304, .009, .038, .196, teal)
      m.box(.23, 1.129, .304 + s * .094, .268, .038, .009, teal)
    }
    m.box(.23, 1.123, .304, .089, .005, .056, white, 'matte', .12)
    m.box(-.276, 1.114, .297, .344, .024, .243, ink)
    m.box(-.276, 1.136, .297, .321, .02, .211, white)
    m.box(-.426, 1.153, .297, .035, .018, .09, steel)
    pens(m, -.565, 1.102, .286)
    plant(m, -1.566, .018, .472, 1.102)
    dispenser(m, 1.644, 1.102, .233)
    m.box(1.402, 1.115, .254, .179, .026, .159, steel)
    m.rod(1.402, 1.289, .254, .031, .358, steel)
    m.soft(1.402, 1.494, .254, .129, .212, .118, white, .027)
    m.box(1.402, 1.531, .315, .097, .074, .009, ink)
    m.rod(1.402, 1.448, .32, .04, .019, ink, half)
    m.label('会計', -.984, 1.222, .382, .323, .138)
    m.box(-.984, 1.203, .369, .35, .201, .023, white)
    for (let i = 0; i < 4; i++) {
      m.box(-1.358 + .042 * i, 1.252, .176, .036, .3, .188, i % 2 ? white : mint)
    }
    m.box(-1.295, 1.169, .278, .198, .134, .019, teal)
  })
  // 受付用端末は職員側に向け、入力欄は職員の手元にそろえる。
  m.at(x - .95, z - .033, Math.PI, () => monitor(m, 0, 1.102, 0))
  m.at(x + 1.02, z - .058, Math.PI, () => monitor(m, 0, 1.102, 0, .218))
  m.at(x - 1.284, back + .161, 0, () => clock(m, 0, 2.048, 0, .574))
  m.at(x + 1.256, back + .18, 0, () => timetable(m))
  m.at(x - 1.824, z + .243, .23, () => {
    for (const x of [-.305, .305]) m.rod(x, 2.708, 0, .014, .384, steel)
    m.soft(0, 2.306, 0, .997, .464, .068, ink)
    m.label('呼び出し番号', 0, 2.428, .036, .898, .147)
    m.label('０ １ ２', 0, 2.22, .036, .682, .224)
  })
}

function noticeBoard(m: Model) {
  m.oak(0, 1.762, 0, 1.863, .997, .058)
  m.box(0, 1.762, .033, 1.787, .923, .013, '#bb8960')
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .337
    const y = 1.818 - (i % 2) * .153
    m.box(x, y, .044, .302, .435, .008, i % 2 ? '#eee4d5' : white)
    m.box(x, y + .117, .05, .248, .066, .005, i % 2 ? '#bd8966' : mint)
    m.rod(x, y + .194, .056, .023, .019, teal, half)
    for (let j = 0; j < 4; j++) m.box(x, y + .022 - j * .042, .05, j === 3 ? .159 : .22, .012, .005, steel)
  }
  m.block(0, .175, 1.529, .346)
  for (const s of [-1, 1]) m.oak(s * .732, .497, .176, .044, .994, .348)
  for (let i = 0; i < 3; i++) {
    const y = .134 + .26 * i
    const z = .231 - i * .056
    m.oak(0, y, z, 1.447, .041, .192)
    for (let j = -2; j <= 2; j++) {
      const x = .275 * j
      m.box(x, y + .182, z, .244, .329, .029, [teal, '#ac7960', mint, '#52677c'][(i + j + 2) % 4])
      m.box(x, y + .297, z + .017, .186, .033, .006, white)
    }
    m.oak(0, y + .062, z + .081, 1.435, .137, .031)
  }
}

export function waiting(m: Model) {
  m.at(-2.94, 4.7, -half, () => noticeBoard(m))
  m.at(outer.west + .54, outer.south - .502, 0, () => {
    m.block(0, 0, .64, .326)
    m.box(0, .035, 0, .631, .07, .31, ink)
    for (const s of [-1, 1]) {
      m.box(0, .472, s * .145, .63, .041, .021, steel)
      for (const x of [-.303, .303]) m.rod(x, .261, s * .145, .022, .458, steel)
    }
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * .148
      m.rod(x, .48, 0, .018, .298, steel, half)
      if (i === 2) continue
      m.rod(x, .411, 0, .11, .628, [teal, '#bb7453', mint, ink][i], 0, 0, .17)
      m.rod(x, .783, 0, .019, .146, ink)
      m.rod(x + .04, .854, 0, .02, .096, ink, 0, half)
      m.rod(x + .078, .831, 0, .02, .066, ink)
    }
  })
  // 自動ドアの脇の消毒液。
  m.at(-4.2, outer.south - .49, 0, () => {
    m.block(0, 0, .36, .36)
    m.rod(0, .034, 0, .36, .068, ink)
    m.rod(0, .513, 0, .039, .892, steel)
    m.box(0, .954, 0, .301, .031, .29, teal)
    m.at(0, 0, -half, () => dispenser(m, 0, .97, 0))
  })
}
