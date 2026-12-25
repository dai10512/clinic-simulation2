import { create } from 'zustand'

/**
 * 看護師・医療事務のモード（docs/proposal-role-modes.md）。
 * 1回の勤務は、場面（タスク）の列。場面ごとに選択肢を選び、すぐに正誤と理由が出る。
 */
export type StaffRole = '看護師' | '医療事務'
export type Role = '医師' | StaffRole

export type ShiftOption = {
  id: string
  label: string
  correct: boolean
  /** 選んだあとに出る返事（予診の答えなど） */
  reply?: string
}

/** 画面に並べて見せる書類（問診票・保険証・請求書など） */
export type ShiftCard = { title: string; rows: [string, string][] }

export type ShiftTask = {
  id: string
  /** 場面の名前（受付・呼び出し・会計・予診・申し送り・誘導・介助） */
  scene: string
  patient: string
  prompt: string
  cards: ShiftCard[]
  options: ShiftOption[]
  /** 選ぶ数。1 なら1つ選んだ時点で答えが決まる */
  pick: number
  explanation: string
}

export const taskMax = (task: ShiftTask) => Math.min(task.pick, task.options.filter(o => o.correct).length)

export const taskScore = (task: ShiftTask, picks: readonly string[]) =>
  picks.filter(id => task.options.find(o => o.id === id)?.correct).length

export const answered = (task: ShiftTask, picks: readonly string[]) => picks.length >= task.pick

export type ShiftReview = {
  score: number
  max: number
  misses: { task: ShiftTask; chosen: string[]; correct: string[] }[]
}

export function reviewShift(tasks: readonly ShiftTask[], picks: readonly (readonly string[])[]): ShiftReview {
  let score = 0
  let max = 0
  const misses: ShiftReview['misses'] = []
  tasks.forEach((task, i) => {
    const chosen = picks[i] ?? []
    const got = taskScore(task, chosen)
    const full = taskMax(task)
    score += got
    max += full
    if (got < full) misses.push({
      task,
      chosen: chosen.map(id => task.options.find(o => o.id === id)?.label ?? id),
      correct: task.options.filter(o => o.correct).map(o => o.label),
    })
  })
  return { score, max, misses }
}

// 勤務の採点を変えたら番号を上げる
const SHIFT_BEST_KEY = 'clinic-sim:shift-best-1'
type Best = Partial<Record<StaffRole, { score: number; max: number }>>

const readBest = (): Best => {
  try {
    const raw = globalThis.localStorage?.getItem(SHIFT_BEST_KEY)
    const v: unknown = raw ? JSON.parse(raw) : {}
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: Best = {}
    for (const role of ['看護師', '医療事務'] as const) {
      const { score, max } = ((v as Record<string, unknown>)[role] ?? {}) as { score?: unknown; max?: unknown }
      if (typeof score === 'number' && typeof max === 'number' && Number.isFinite(score) && Number.isFinite(max)) out[role] = { score, max }
    }
    return out
  } catch {
    return {}
  }
}

type ShiftState = {
  role: StaffRole | null
  tasks: ShiftTask[]
  /** 今の場面の番号。tasks.length に達したら勤務の終わり */
  index: number
  picks: string[][]
  best: Best
  /** 終わった勤務で最高点を更新したか */
  improved: boolean
  start: (role: StaffRole, tasks: ShiftTask[]) => void
  pick: (id: string) => void
  next: () => void
}

export const useShift = create<ShiftState>((set, get) => ({
  role: null,
  tasks: [],
  index: 0,
  picks: [],
  best: readBest(),
  improved: false,

  start: (role, tasks) => set({ role, tasks, index: 0, picks: tasks.map(() => []), improved: false }),

  pick: (id) => {
    const { tasks, index, picks } = get()
    const task = tasks[index]
    const current = picks[index] ?? []
    if (!task || answered(task, current) || current.includes(id) || !task.options.some(o => o.id === id)) return
    set({ picks: picks.map((p, i) => (i === index ? [...p, id] : p)) })
  },

  next: () => {
    const { tasks, index, picks, role, best } = get()
    const task = tasks[index]
    // 複数選ぶ場面は、選び切らなくても先へ進める。1つ選ぶ場面は、選ぶまで進めない。
    if (!task || (task.pick === 1 && !answered(task, picks[index] ?? []))) return
    const nextIndex = index + 1
    if (nextIndex < tasks.length || !role) return set({ index: nextIndex })
    const { score, max } = reviewShift(tasks, picks)
    const old = best[role]
    const improved = !old || score / max > old.score / old.max
    const nextBest = improved ? { ...best, [role]: { score, max } } : best
    if (improved) {
      try {
        globalThis.localStorage?.setItem(SHIFT_BEST_KEY, JSON.stringify(nextBest))
      } catch {
        // 保存できなくても遊びは続ける
      }
    }
    set({ index: nextIndex, best: nextBest, improved })
  },
}))
