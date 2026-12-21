import type { useGame } from '../../application/gameStore.ts'
import type { Navigation } from './navigation.ts'

// 再選択も1回として再生し、カルテの編集や採点では再生し直さない。
export function connectPlayback(nav: Navigation, game: typeof useGame) {
  const sync = () => {
    const { feedback, animation } = game.getState()
    nav.play(animation, feedback?.kind)
  }
  if (game.getState().feedback) sync()
  return game.subscribe((state, before) => {
    if (state.feedbackVersion !== before.feedbackVersion || state.feedback !== before.feedback ||
        state.mode !== before.mode) sync()
  })
}
