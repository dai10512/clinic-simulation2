import { createRoot } from 'react-dom/client'
import { useGame } from './application/gameStore'
import { bundledCaseRepository } from './infrastructure/caseRepository'
import { App } from './presentation/App'

useGame.getState().init(bundledCaseRepository)
createRoot(document.getElementById('root')!).render(<App />)
