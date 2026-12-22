// 比較ページ専用。ゲームの記録は保存せず、同じ症例と視点で描画する。
import { createRoot } from 'react-dom/client'
import { addAfterEffect } from '@react-three/fiber'
import { useGame } from '../src/application/gameStore'
import { DEV_BADGE, DISCLAIMER } from '../src/application/notices'
import { bundledCaseRepository } from '../src/infrastructure/caseRepository'
import ClinicScene from '../src/presentation/scene/ClinicScene'
import type { View } from '../src/presentation/scene/motion'

export const notice = DEV_BADGE + '　' + DISCLAIMER
export const views: View[] = ['受付', '待合', '廊下', '屋外', '医師席']

const frame = () => new Promise(requestAnimationFrame)
function capture(canvas: HTMLCanvasElement, view: View) {
  return new Promise<string>((resolve, reject) => {
    // 描画バッファが破棄される前に読む。撮影のために本体の設定は変えない。
    const stop = addAfterEffect(() => {
      stop()
      clearTimeout(timer)
      resolve(canvas.toDataURL())
    })
    const timer = setTimeout(() => {
      stop()
      reject(new Error(view + 'の描画が完了しませんでした'))
    }, 15000)
    window.__clinicView?.(view)
  })
}

export async function render(host: HTMLElement, images: HTMLImageElement[]) {
  const game = useGame.getState()
  game.init(bundledCaseRepository)
  game.startCase(useGame.getState().cases[0])
  useGame.setState({ onboardingSeen: true })
  const root = createRoot(host)
  root.render(<ClinicScene chart={false} project={false} locked={false} onView={() => {}} openChart={() => {}} />)
  try {
    for (let i = 0; !window.__clinicView && i < 600; i++) await frame()
    const canvas = host.querySelector('canvas')
    if (!canvas || !window.__clinicView) throw new Error('3Dを表示できません')
    window.__clinicPause?.(true)
    for (const [i, view] of views.entries()) {
      if (view === '医師席') {
        game.enterRoom()
        await frame()
        await frame()
        window.__clinicPlay?.('none')
      }
      await frame()
      images[i].src = await capture(canvas, view)
    }
  } finally {
    root.unmount()
  }
}
