import type { Phase, RoomMode } from './gameStore'

/** 進み具合の6つの段階（ステップガイドに出す） */
export const STEPS = ['受付', '問診', '診察', 'カルテ', '判断', '答え合わせ'] as const

export type GuideInput = {
  phase: Phase
  mode: RoomMode
  askedCount: number
  examCount: number
  /** 問診・診察のメモの数（カルテに振り分ける対象） */
  memoCount: number
  /** S か O のどちらかに振り分け済みのメモの数 */
  sortedCount: number
  assessmentChosen: boolean
  decisionChosen: boolean
}

export type Guide = {
  /** STEPS の何番目が「いま」か */
  current: number
  /** 次にすること（短い案内文） */
  next: string
}

/**
 * 画面の状態から、いまの段階と次の案内を決める（案内だけで、操作は縛らない）。
 * 症例の中身には触れない。どれが必要かは、遊ぶ人が考える。
 */
export function guideFor(g: GuideInput): Guide {
  switch (g.phase) {
    case 'reception':
      return { current: 0, next: '待合の患者さんを番号で選んで、診察室に呼びましょう' }
    case 'room': {
      if (g.mode === 'interview') {
        return { current: 1, next: g.askedCount
          ? '必要なことを聞けたら、「診察」へ進みましょう'
          : '必要だと思う質問を選びましょう（余計な質問・診察は減点）' }
      }
      if (g.mode === 'exam') {
        return { current: 2, next: g.examCount
          ? '必要な診察が済んだら、カルテを開きましょう'
          : '必要だと思う診察を選びましょう（余計な質問・診察は減点）' }
      }
      if (!g.memoCount) return { current: 3, next: 'まず「問診」と「診察」で、情報を集めましょう' }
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
