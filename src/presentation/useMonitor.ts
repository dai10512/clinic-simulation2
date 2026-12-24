import { useCallback, useLayoutEffect, useState } from 'react'
import type { MonitorState } from './scene/monitorView'

export function useMonitor(chart: boolean, visits: number) {
  const [media] = useState(() => matchMedia('(min-width: 900px) and (min-height: 600px)'))
  const [wide, setWide] = useState(media.matches)
  // 表示できなかった来院だけを覚え、次の患者では 3D のモニターをもう一度試す。
  const [failedVisit, setFailedVisit] = useState<number>()
  const [view, onView] = useState<MonitorState>('room')
  // 3D が落ちると視点の知らせが来ないので、部屋に戻ったことにして次の来院の操作を止めない。
  const failed = useCallback(() => {
    setFailedVisit(visits)
    onView('room')
  }, [visits])
  useLayoutEffect(() => {
    const resize = () => setWide(media.matches)
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [media])

  const enabled = wide && failedVisit !== visits
  const project = enabled && chart
  const rect = project && typeof view === 'object' ? view : undefined
  const moving = enabled && (chart ? !rect : view !== 'room')

  // 読み込みや描画が停止してもカルテを使えるようにする。
  useLayoutEffect(() => {
    if (!moving) return
    const timer = window.setTimeout(failed, 4000)
    return () => clearTimeout(timer)
  }, [moving, failed])

  return { moving, rect, scene: { chart, project, onView, failed } }
}
