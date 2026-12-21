import type { Phase } from './gameStore'

/** 進み具合の6つの段階（ステップガイドに出す） */
export const STEPS = ['受付', '問診', '診察', 'カルテ', '判断', '答え合わせ'] as const

export type GuideInput = {
  phase: Phase
  askedCount: number
  askedTotal: number
  examCount: number
  examTotal: number
  /** 問診・診察のメモの数（カルテに振り分ける対象） */
  memoCount: number
  /** S か O のどちらかに振り分け済みのメモの数 */
  sortedCount: number
  assessmentChosen: boolean
  decisionChosen: boolean
}

export type Guide = {
  /** STEPS の何番目が「いま」か（title のときは -1） */
  current: number
  /** 次にすること（短い案内文） */
  next: string
}

/**
 * 画面の状態から、いまの段階と次の案内を決める（案内だけで、操作は縛らない）。
 * 症例の中身には触れず、「あと何個」だけを出す。
 */
export function guideFor(g: GuideInput): Guide {
  switch (g.phase) {
    case 'title':
      return { current: -1, next: '症例を選びましょう' }
    case 'reception':
      return { current: 0, next: '患者さんの情報を見て「診察室に呼ぶ」を押しましょう' }
    case 'room': {
      const askLeft = g.askedTotal - g.askedCount
      if (askLeft > 0) {
        return { current: 1, next: `患者に質問しましょう（あと${askLeft}個）` }
      }
      const examLeft = g.examTotal - g.examCount
      if (examLeft > 0) {
        return { current: 2, next: `診察をしましょう（あと${examLeft}個）` }
      }
      const unsorted = g.memoCount - g.sortedCount
      if (unsorted > 0) {
        return { current: 3, next: `パソコンでカルテを書きましょう（メモをあと${unsorted}個振り分け）` }
      }
      return { current: 3, next: '判断へ進みましょう（カルテの「判断へ進む」）' }
    }
    case 'decision':
      if (!g.assessmentChosen) return { current: 4, next: '① 考えられること（A）を選びましょう' }
      if (!g.decisionChosen) return { current: 4, next: '② 次にすること（P）を選びましょう' }
      return { current: 4, next: '③「答え合わせ」を押しましょう' }
    case 'result':
      return { current: 5, next: '結果を見て、もう一度遊べます' }
  }
}

export function waitingForPatient({
  phase, sceneUnavailable, seated, waitedOut, collectedCount,
}: {
  phase: Phase
  sceneUnavailable: boolean
  seated: boolean
  waitedOut: boolean
  collectedCount: number
}): boolean {
  return phase === 'room' && !sceneUnavailable && !seated && !waitedOut && collectedCount === 0
}
