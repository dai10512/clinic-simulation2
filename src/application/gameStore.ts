import { create } from 'zustand'
import type { Animation, CaseData, CaseRepository, Choice } from '../domain/case'
import { review } from '../domain/scoring'
import { shuffle } from './shuffle'

/** 1症例の進み方：受付（待合の患者を選ぶ）→ 診察室（問診・診察・カルテ）→ 判断 → 答え合わせ */
export type Phase = 'reception' | 'room' | 'decision' | 'result'
export type RoomMode = 'interview' | 'exam' | 'chart'

type State = {
  /** 遊べる症例の一覧 */
  cases: CaseData[]
  caseData: CaseData | null
  /** 患者を呼んだ回数。同じ症例の遊び直しも、新しい来院として扱う */
  visits: number
  phase: Phase
  mode: RoomMode
  /** 聞いた問診の id（聞いた順） */
  askedHistory: string[]
  /** 行った診察の id（行った順） */
  doneExams: string[]
  /** 患者の吹き出し */
  feedback: { kind: 'answer' | 'finding'; text: string } | null
  feedbackVersion: number
  /** 人形に今付けている動き */
  animation: Animation
  /** カルテの S・O に入れたメモの id */
  soapS: string[]
  soapO: string[]
  /** 判断の選択肢。患者を呼ぶたびに並べ替え、画面とキーで同じ並びを使う */
  assessment: Choice[]
  decision: Choice[]
  assessmentId: string | null
  decisionId: string | null
  /** 直近に振り分けたメモ（ドロップ直後の反応用）。n は操作のたびに増える */
  flash: { id: string; section: 'S' | 'O'; n: number } | null
  /** カルテの初回ガイドを閉じたか（端末に覚えておく） */
  tutorialSeen: boolean
  onboardingSeen: boolean
  lastPlacement: { soapS: string[]; soapO: string[] } | null
  /** 症例ごとの最高点（端末に覚えておく） */
  bestScores: Record<string, { score: number; max: number }>

  /** 起動時に一度だけ呼び、症例の一覧を読み込む */
  init: (repo: CaseRepository) => void
  startCase: (c: CaseData) => void
  /** 待合の番号（0 から）で患者を呼ぶ。受付のときだけ効く */
  callPatient: (index: number) => void
  setMode: (m: RoomMode) => void
  ask: (historyId: string) => void
  examine: (examId: string) => void
  toggleSoap: (section: 'S' | 'O', id: string) => void
  /** メモを S か O に入れる（もう一方に入っていれば移す）。null は振り分けを外す */
  placeSoap: (section: 'S' | 'O' | null, id: string) => void
  dismissTutorial: () => void
  dismissOnboarding: () => void
  undoPlacement: () => void
  goDecision: () => void
  backToRoom: () => void
  setAssessment: (id: string) => void
  setDecision: (id: string) => void
  submit: () => void
  backToReception: () => void
}

const initialProgress = {
  phase: 'reception' as Phase,
  mode: 'interview' as RoomMode,
  askedHistory: [],
  doneExams: [],
  feedback: null,
  feedbackVersion: 0,
  animation: 'none' as Animation,
  soapS: [],
  soapO: [],
  assessment: [] as Choice[],
  decision: [] as Choice[],
  assessmentId: null,
  decisionId: null,
  flash: null as State['flash'],
  lastPlacement: null,
}

const TUTORIAL_KEY = 'clinic-sim:chart-tutorial-seen'
const ONBOARDING_KEY = 'clinic-sim:onboarding-seen'

const readSeen = (key: string) => {
  try {
    return globalThis.localStorage?.getItem(key) === '1'
  } catch {
    return false
  }
}

// 減点を入れる前の点数とは比べられないので、採点を変えたら番号を上げる
const BEST_KEY = 'clinic-sim:best-scores-2'
const readBest = (): State['bestScores'] => {
  try {
    const raw = globalThis.localStorage?.getItem(BEST_KEY)
    const v: unknown = raw ? JSON.parse(raw) : {}
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    // 壊れた値（数でない点数など）は捨てる
    const out: State['bestScores'] = {}
    for (const [id, b] of Object.entries(v as Record<string, unknown>)) {
      const { score, max } = (b ?? {}) as { score?: unknown; max?: unknown }
      if (typeof score === 'number' && typeof max === 'number' && Number.isFinite(score) && Number.isFinite(max)) out[id] = { score, max }
    }
    return out
  } catch {
    return {}
  }
}

const addOnce = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

export const useGame = create<State>((set, get) => ({
  cases: [],
  caseData: null,
  visits: 0,
  ...initialProgress,
  tutorialSeen: readSeen(TUTORIAL_KEY),
  onboardingSeen: readSeen(ONBOARDING_KEY),
  bestScores: readBest(),

  init: (repo) => set({ cases: repo.list() }),

  startCase: (c) => set((s) => ({ ...initialProgress, caseData: c, phase: 'room', visits: s.visits + 1,
    assessment: shuffle(c.assessment), decision: shuffle(c.decision) })),
  callPatient: (index) => {
    const { phase, cases, startCase } = get()
    const next = cases[index]
    if (phase === 'reception' && next) startCase(next)
  },
  setMode: (mode) => set({ mode, feedback: null, animation: 'none' }),

  ask: (historyId) => {
    const item = get().caseData?.history.find((h) => h.id === historyId)
    if (!item) return
    set((s) => ({
      askedHistory: addOnce(s.askedHistory, historyId),
      feedback: { kind: 'answer', text: item.answer },
      feedbackVersion: s.feedbackVersion + 1,
    }))
  },

  examine: (examId) => {
    const item = get().caseData?.exams.find((e) => e.id === examId)
    if (!item) return
    set((s) => ({
      doneExams: addOnce(s.doneExams, examId),
      animation: item.animation,
      feedback: { kind: 'finding', text: item.finding },
      feedbackVersion: s.feedbackVersion + 1,
    }))
  },

  // 1つのメモは S か O の片方だけ。すでにその欄にあればチェックを外す、もう一方にあれば移す
  toggleSoap: (section, id) => {
    const s = get()
    const inSection = (section === 'S' ? s.soapS : s.soapO).includes(id)
    get().placeSoap(inSection ? null : section, id)
  },

  placeSoap: (section, id) =>
    set((s) => {
      // 問診で聞いた・診察で調べたメモだけを入れる（ドラッグで外の文字が落とされても数えない）
      if (section && !s.askedHistory.includes(id) && !s.doneExams.includes(id)) return s
      const previousSection = s.soapS.includes(id) ? 'S' : s.soapO.includes(id) ? 'O' : null
      if (previousSection === section) return s
      const lastPlacement = { soapS: s.soapS, soapO: s.soapO }
      const soapS = s.soapS.filter((x) => x !== id)
      const soapO = s.soapO.filter((x) => x !== id)
      if (section === 'S') soapS.push(id)
      if (section === 'O') soapO.push(id)
      const flash = section ? { id, section, n: (s.flash?.n ?? 0) + 1 } : s.flash
      return { soapS, soapO, flash, lastPlacement }
    }),

  undoPlacement: () =>
    set((s) => s.lastPlacement ? { ...s.lastPlacement, flash: null, lastPlacement: null } : s),

  dismissOnboarding: () => {
    try {
      globalThis.localStorage?.setItem(ONBOARDING_KEY, '1')
    } catch {
      // 保存できなくても、この画面を開いているあいだは出さない
    }
    set({ onboardingSeen: true })
  },
  dismissTutorial: () => {
    try {
      globalThis.localStorage?.setItem(TUTORIAL_KEY, '1')
    } catch {
      // 保存できなくても、この画面を開いているあいだは出さない
    }
    set({ tutorialSeen: true })
  },

  goDecision: () => set({ phase: 'decision', feedback: null, animation: 'none' }),
  backToRoom: () => set({ phase: 'room', mode: 'chart' }),
  setAssessment: (assessmentId) => set({ assessmentId }),
  setDecision: (decisionId) => set({ decisionId }),
  submit: () => {
    const s = get()
    if (!s.assessmentId || !s.decisionId || !s.caseData) return
    const r = review(s.caseData, s)
    const prev = s.bestScores[s.caseData.id]
    const bestScores = !prev || r.score > prev.score ? { ...s.bestScores, [s.caseData.id]: { score: r.score, max: r.maxScore } } : s.bestScores
    try {
      globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify(bestScores))
    } catch {
      // 保存できなくても、この画面を開いているあいだは覚えておく
    }
    set({ phase: 'result', bestScores })
  },
  backToReception: () => set({ ...initialProgress, caseData: null }),
}))
