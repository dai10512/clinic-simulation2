import type { CaseData } from '../domain/case'
import type { ShiftTask } from './shift'
import { shuffle } from './shuffle'

/**
 * 看護師の勤務：予診・申し送り・誘導・診察の介助。
 * 予診の質問と答え・メモは、症例データにあるものだけを使う。
 * 誘導と介助は、医療の判断ではなく、このゲームの簡略化した決まりで正解を決める。
 */

const PRE_QUESTIONS = 2
/** 付き添って案内する年齢（ゲームの決まり） */
export const ESCORT_AGE = 75

/** 歩きにくさが、症例の診察（歩行の動き）から分かるか */
export const walksUnsteadily = (data: CaseData) => data.exams.some(e => e.animation === 'gait_shuffling')

function interview(data: CaseData): ShiftTask {
  const { name, chiefComplaint } = data.patient
  const required = data.history.filter(h => h.required).map(h => `「${h.label}」`)
  return {
    id: `pre-${data.id}`,
    scene: '予診',
    patient: name,
    prompt: `待合の${name}さん（主訴「${chiefComplaint}」）に、医師の診察の前に話を聞きます。質問を${PRE_QUESTIONS}つ選んでください。`,
    cards: [],
    options: data.history.map(h => ({ id: h.id, label: h.label, correct: h.required, reply: h.answer })),
    pick: PRE_QUESTIONS,
    explanation: `医師が必ず聞く質問（${required.join('・')}）を先に聞いておくと、診察が早く進みます。`,
  }
}

function handoff(data: CaseData, others: readonly CaseData[], random: () => number): ShiftTask {
  const { name } = data.patient
  const mine = data.history[0]!
  const decoys = others.filter(o => o.id !== data.id).map(o => ({ id: `${o.id}-${o.history[0]!.id}`, label: o.history[0]!.memo, correct: false }))
  return {
    id: `handoff-${data.id}`,
    scene: '申し送り',
    patient: name,
    prompt: `医師に、${name}さんの予診のメモを渡します。${name}さんのメモはどれですか。`,
    cards: [],
    options: shuffle([{ id: `${data.id}-${mine.id}`, label: mine.memo, correct: true }, ...shuffle(decoys, random).slice(0, 2)], random),
    pick: 1,
    explanation: `${name}さんのメモは「${mine.memo}」です。ほかの患者さんのメモと取り違えないよう、名前と中身を確かめて渡します。`,
  }
}

function escort(data: CaseData): ShiftTask {
  const { name, age } = data.patient
  const unsteady = walksUnsteadily(data)
  const along = unsteady || age >= ESCORT_AGE
  const why = unsteady ? '歩きにくさのある方です' : age >= ESCORT_AGE ? `${ESCORT_AGE}歳以上の方です` : `${ESCORT_AGE}歳未満で、歩きにくさの話も出ていません`
  return {
    id: `escort-${data.id}`,
    scene: '誘導',
    patient: name,
    prompt: `${name}さん（${age}歳）の番です。診察室へどう案内しますか。`,
    cards: [],
    options: [
      { id: 'along', label: 'そばに付き添い、ゆっくり診察室まで案内する', correct: along },
      { id: 'call', label: '名前を呼び、診察室に入ってもらう', correct: !along },
    ],
    pick: 1,
    explanation: `${why}。このゲームでは、歩きにくさの話がある方と${ESCORT_AGE}歳以上の方に付き添います。`,
  }
}

function assist(data: CaseData): ShiftTask | null {
  const exam = data.exams.find(e => e.animation === 'gait_normal' || e.animation === 'gait_shuffling')
  if (!exam) return null
  const { name } = data.patient
  return {
    id: `assist-${data.id}`,
    scene: '介助',
    patient: name,
    prompt: `医師が${name}さんに「${exam.label}」を行います。歩く診察です。看護師は先に何をしますか。`,
    cards: [],
    options: [
      { id: 'clear', label: '歩く通り道の物を片づけ、そばで見守る', correct: true },
      { id: 'bed', label: '診察ベッドに横になってもらう', correct: false },
      { id: 'wait', label: '何もせず、診察室の外で待つ', correct: false },
    ],
    pick: 1,
    explanation: '歩く診察では、つまずく物をどけて、ふらついたときに支えられる位置にいます。',
  }
}

/** 3人分の勤務。人ごとに 予診 → 申し送り → 誘導。歩く診察の介助は、勤務で1回。 */
export function nurseShift(cases: readonly CaseData[], random: () => number = Math.random): ShiftTask[] {
  const order = shuffle(cases, random).slice(0, 3)
  // 介助は、歩きにくい人がいればその人、いなければ最年長の人。
  const helped = order.find(walksUnsteadily) ?? [...order].sort((a, b) => b.patient.age - a.patient.age)[0]
  return order.flatMap(data => {
    const tasks = [interview(data), handoff(data, cases, random), escort(data)]
    const help = data === helped ? assist(data) : null
    return help ? [...tasks, help] : tasks
  })
}
