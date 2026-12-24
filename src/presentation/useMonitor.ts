import { useCallback, useLayoutEffect, useState } from 'react'
import type { MonitorState } from './scene/monitorView'

export function useMonitor(chart: boolean, visits: number) {
  const [media] = useState(() => matchMedia('(min-width: 900px) and (min-height: 600px)'))
  const [wide, setWide] = useState(media.matches)
  const [unavailable, setUnavailable] = useState(false)
  const [view, onView] = useState<MonitorState>('room')
  const failed = useCallback(() => setUnavailable(true), [])
  useLayoutEffect(() => {
    const resize = () => setWide(media.matches)
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [media])

  // 次の患者では、3D のモニターをもう一度試す。
  useLayoutEffect(() => setUnavailable(false), [visits])

  const enabled = wide && !unavailable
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
