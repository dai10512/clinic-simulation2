import type { CaseData } from '../domain/case'
import type { ShiftOption, ShiftTask } from './shift'
import { shuffle } from './shuffle'

/**
 * 医療事務の勤務：受付（保険証の照合）・呼び出し・会計・予約と、電話の問い合わせ。
 * 医療の判断は入れない。保険証・金額は、実在の制度によらない架空の簡略化。
 */

/** ゲームの中の今日。保険証の有効期限は、この日と比べる */
export const CLERK_TODAY = '2026年12月25日'
const YEAR = 2026

type Problem = 'ok' | 'expired' | 'name'

// 見た目の似た字。保険証の名前の書き違いを作る。
const lookalike: Record<string, string> = { 仲: '中', 大: '太', 比: '北', 山: '出', 宮: '官', 金: '全', 中: '仲', 城: '域' }

function misspell(name: string, others: readonly string[]) {
  const chars = [...name]
  const i = chars.findIndex(c => lookalike[c])
  if (i >= 0) {
    chars[i] = lookalike[chars[i]!]!
    return chars.join('')
  }
  // 似た字がない名前は、ほかの人の姓に入れ替える。
  const family = others.map(o => o.split(' ')[0]).find(f => f && f !== name.split(' ')[0])
  return family ? `${family} ${name.split(' ').slice(1).join(' ')}` : `${name}子`
}

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`

const reasons: Record<Problem, string> = {
  ok: '名前・生年月日が問診票と合い、有効期限も切れていないので、そのまま受け付けます。',
  expired: `有効期限が今日（${CLERK_TODAY}）より前です。新しい保険証がないか、患者さんに確かめてもらいます。`,
  name: '保険証の名前が、問診票と1字違います。取り違えを防ぐため、受け付ける前に確かめます。',
}

function checkTask(data: CaseData, number: number, problem: Problem, others: readonly string[]): ShiftTask {
  const { name, age, sex } = data.patient
  const born = `${YEAR - age}年4月10日`
  const ok = problem === 'ok'
  return {
    id: `check-${data.id}`,
    scene: '受付',
    patient: name,
    prompt: `${name}さんが来院しました（受付番号 ${number}）。問診票と保険証を見比べて、受け付けますか。今日は ${CLERK_TODAY} です。`,
    cards: [
      { title: '問診票', rows: [['氏名', name], ['生年月日', born], ['年齢', `${age}歳`], ['性別', sex]] },
      { title: '保険証', rows: [
        ['氏名', problem === 'name' ? misspell(name, others) : name],
        ['生年月日', born],
        ['有効期限', problem === 'expired' ? `${YEAR}年11月30日` : `${YEAR + 1}年11月30日`],
      ] },
    ],
    options: [
      { id: 'accept', label: 'このまま受け付ける', correct: ok },
      { id: 'ask', label: '受け付ける前に、患者さんに確かめる', correct: !ok },
    ],
    pick: 1,
    explanation: reasons[problem],
  }
}

function callTask(order: readonly CaseData[], waiting: readonly number[], step: number, random: () => number): ShiftTask {
  const first = Math.min(...waiting)
  const options: ShiftOption[] = shuffle(waiting, random).map(n => ({
    id: `call-${n}`,
    label: `受付番号 ${n}　${order[n - 1]!.patient.name}さん`,
    correct: n === first,
  }))
  return {
    id: `call-${step}`,
    scene: '呼び出し',
    patient: order[first - 1]!.patient.name,
    prompt: '診察室から「次の方どうぞ」と声がかかりました。待合の誰を呼びますか。',
    cards: [{ title: '待合', rows: waiting.map(n => [`受付番号 ${n}`, `${order[n - 1]!.patient.name}さん`] as [string, string]) }],
    options,
    pick: 1,
    explanation: `受付の順に呼びます。いちばん早く受け付けたのは、受付番号 ${first} の${order[first - 1]!.patient.name}さんです。`,
  }
}

const bills = [1230, 1580, 2140, 2970, 3460, 4280]

function payTask(data: CaseData, random: () => number): ShiftTask {
  const { name } = data.patient
  const amount = bills[Math.floor(random() * bills.length)]!
  const paid = amount > 4000 ? 10000 : 5000
  const change = paid - amount
  const wrong = [change + 100, change - 100, change + 1000, change - 1000, change + 10].filter(v => v > 0 && v !== change)
  const options = shuffle([change, ...shuffle(wrong, random).slice(0, 2)], random)
    .map(v => ({ id: `change-${v}`, label: yen(v), correct: v === change }))
  return {
    id: `pay-${data.id}`,
    scene: '会計',
    patient: name,
    prompt: `診察を終えた${name}さんの会計です。${yen(paid)}を受け取りました。おつりはいくらですか。`,
    cards: [{ title: '会計', rows: [['氏名', name], ['お支払い', yen(amount)], ['お預かり', yen(paid)]] }],
    options,
    pick: 1,
    explanation: `${yen(paid)} − ${yen(amount)} ＝ ${yen(change)}。おつりは声に出して数えながら渡します。`,
  }
}

const days = ['月曜', '火曜', '水曜', '木曜', '金曜'] as const
const times = ['午前', '午後'] as const

/**
 * 次回の予約。患者さんの都合に合い、まだ空いている枠を選ぶ。
 * 空き具合は架空。都合に合う2枠のうち、片方は埋まっている。
 */
function bookTask(data: CaseData, random: () => number): ShiftTask {
  const { name } = data.patient
  const [a, b] = shuffle([...days], random) as [string, string]
  const time = times[Math.floor(random() * times.length)]!
  const [open, full] = random() < 0.5 ? [a, b] : [b, a]
  const slots = days.flatMap(d => times.map(t => `来週${d}・${t}`))
  const fullSlots = new Set([`来週${full}・${time}`, ...shuffle(slots, random).slice(0, 4)])
  fullSlots.delete(`来週${open}・${time}`)
  const free = slots.filter(s => !fullSlots.has(s))
  const answer = `来週${open}・${time}`
  const decoys = shuffle(free.filter(s => s !== answer), random).slice(0, 1)
  const options = shuffle([answer, `来週${full}・${time}`, ...decoys], random)
    .map(s => ({ id: `book-${s}`, label: s, correct: s === answer }))
  return {
    id: `book-${data.id}`,
    scene: '予約',
    patient: name,
    prompt: `${name}さんから「次は来週の${a}か${b}の${time}がいいです」と言われました。どの枠を予約しますか。`,
    cards: [{ title: '来週の予約表', rows: days.map(d => [d, times.map(t => `${t} ${fullSlots.has(`来週${d}・${t}`) ? '満' : '空き'}`).join('　')] as [string, string]) }],
    options,
    pick: 1,
    explanation: `${name}さんの都合は${a}か${b}の${time}です。${full}の${time}は埋まっているので、空いている${open}の${time}を予約します。`,
  }
}

// 架空の受付時間。○は受け付ける、－は休み。
const hours: [string, string, string][] = [
  ['月〜金', '○', '○'],
  ['土曜', '○', '－'],
  ['日曜・祝日', '－', '－'],
]
const questions: { ask: string; open: boolean; why: string }[] = [
  { ask: '土曜の午後は診てもらえますか', open: false, why: '土曜は午前だけです。午後は休みなので、午前か平日をすすめます。' },
  { ask: '土曜の午前は診てもらえますか', open: true, why: '土曜の午前は受け付けています。' },
  { ask: '水曜の午後は診てもらえますか', open: true, why: '平日（月〜金）は午前・午後とも受け付けています。' },
  { ask: '日曜の午前は診てもらえますか', open: false, why: '日曜・祝日は休みです。月曜からの受付をすすめます。' },
]

/** 電話の問い合わせ。受付時間の表を見て答える（時間は架空）。 */
function phoneTask(random: () => number): ShiftTask {
  const q = questions[Math.floor(random() * questions.length)]!
  return {
    id: 'phone',
    scene: '電話',
    patient: '電話の方',
    prompt: `開院前に電話が鳴りました。「${q.ask}」と聞かれています。受付時間の表を見て答えましょう。`,
    cards: [{ title: '受付時間', rows: [['', '午前　午後'], ...hours.map(([d, am, pm]) => [d, `${am}　　${pm}`] as [string, string])] }],
    options: [
      { id: 'open', label: 'はい、受け付けています', correct: q.open },
      { id: 'closed', label: 'その時間はお休みです', correct: !q.open },
    ],
    pick: 1,
    explanation: q.why,
  }
}

/** 3人分の勤務。受付 → 呼び出し → 会計が、人ごとに重なって進む。 */
export function clerkShift(cases: readonly CaseData[], random: () => number = Math.random): ShiftTask[] {
  const order = shuffle(cases, random).slice(0, 3)
  if (!order.length) return []
  const names = order.map(c => c.patient.name)
  const problems = shuffle<Problem>(['ok', 'expired', 'name'], random)
  const check = (i: number) => checkTask(order[i]!, i + 1, problems[i] ?? 'ok', names)
  const tasks: ShiftTask[] = []
  // 受付した順に番号を振る。呼び出しは、まだ待っている人から選ぶ。
  const waiting: number[] = []
  const arrive = (i: number) => {
    if (!order[i]) return
    tasks.push(check(i))
    waiting.push(i + 1)
  }
  // 待っているのが1人だけなら迷わないので、場面にしない。
  const call = () => {
    if (!waiting.length) return
    if (waiting.length > 1) tasks.push(callTask(order, waiting, tasks.length, random))
    waiting.splice(waiting.indexOf(Math.min(...waiting)), 1)
  }
  const pay = (i: number) => { if (order[i]) tasks.push(payTask(order[i], random)) }
  tasks.push(phoneTask(random))
  arrive(0)
  arrive(1)
  call()
  arrive(2)
  pay(0)
  call()
  pay(1)
  call()
  pay(2)
  // 最後の人は、帰りに次回の予約を取る。
  const last = order[order.length - 1]
  if (last) tasks.push(bookTask(last, random))
  return tasks
}
