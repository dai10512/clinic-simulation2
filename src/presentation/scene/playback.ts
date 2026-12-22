import type { useGame } from '../../application/gameStore.ts'
import type { Navigation } from './navigation.ts'

// 再選択も1回として再生し、カルテの編集や採点では再生し直さない。
export function connectPlayback(nav: Navigation, game: typeof useGame) {
  const sync = () => {
    const { feedback, animation, phase, mode } = game.getState()
    if (nav.people) nav.people.exam.interviewing = phase === 'room' && mode === 'interview'
    nav.play(animation, feedback?.kind)
  }
  sync()
  return game.subscribe((state, before) => {
    if (state.feedbackVersion !== before.feedbackVersion || state.feedback !== before.feedback ||
        state.mode !== before.mode || state.phase !== before.phase) sync()
  })
}
