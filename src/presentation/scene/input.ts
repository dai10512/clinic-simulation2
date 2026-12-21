import { AnimationSchema, type Animation } from '../../domain/case.ts'
import { Raycaster, Vector2, type Camera } from 'three'
import type { Navigation } from './navigation.ts'
import { views, type View } from './motion.ts'

declare global {
  interface Window {
    __clinicPlay?: (name: Animation) => void
    __clinicPause?: (paused: boolean) => void
    __clinicView?: (name: View | '全体') => void
  }
}

export function connect(nav: Navigation, canvas: HTMLCanvasElement, camera: Camera, fail: () => void) {
  const abort = new AbortController()
  const signal = abort.signal
  const keys = /^(Key[WASD]|Arrow(Left|Right|Up|Down))$/
  const blocked = () => nav.locked || !!document.querySelector('dialog[open]')
  window.addEventListener('keydown', e => {
    if (nav.overhead || blocked() || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
    const el = e.target
    if (el instanceof HTMLElement && (el.isContentEditable || el.closest('input,textarea,select'))) return
    if (keys.test(e.code)) {
      e.preventDefault()
      nav.keys.add(e.code)
      nav.wake()
    } else if (e.code === 'KeyE' || e.code === 'Space') {
      if (e.code === 'Space' && el instanceof Element && el.closest('button,a,summary')) return
      e.preventDefault()
      if (!e.repeat) nav.toggleSeat()
    }
  }, { signal })
  window.addEventListener('keyup', e => nav.keys.delete(e.code), { signal })
  window.addEventListener('blur', () => nav.cancel(), { signal })
  document.addEventListener('visibilitychange', () => nav.cancel(), { signal })
  document.addEventListener('focusin', () => { if (blocked()) nav.cancel() }, { signal })
  canvas.addEventListener('webglcontextlost', fail, { signal })
  const ray = new Raycaster()
  const pointer = new Vector2()
  const pressed = new Map<number, Vector2>()
  const start = new Vector2()
  let dragged = false
  let pan = false
  function click(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) * 2 / rect.width - 1, 1 - (event.clientY - rect.top) * 2 / rect.height)
    ray.setFromCamera(pointer, camera)
    const { main, seat, panel, switchPlate } = nav.clinic.model
    const hit = ray.intersectObject(main).find(({ object }) => {
      for (let part = object.parent; part; part = part.parent) if (!part.visible) return false
      return true
    })
    if (hit?.object.parent === seat) nav.toggleSeat()
    if (hit?.object.parent === panel || hit?.object.parent === switchPlate) nav.toggleDoor()
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault(), { signal })
  canvas.addEventListener('pointerdown', e => {
    if (blocked() || pressed.size >= (nav.overhead ? 2 : 1)) return
    canvas.setPointerCapture(e.pointerId)
    canvas.focus({ preventScroll: true })
    start.set(e.clientX, e.clientY)
    pressed.set(e.pointerId, start.clone())
    dragged = pressed.size > 1
    pan = e.button !== 0 || e.shiftKey
  }, { signal })
  canvas.addEventListener('pointermove', e => {
    const point = pressed.get(e.pointerId)
    if (!point) return
    const dx = e.clientX - point.x
    const dy = e.clientY - point.y
    if (!dragged && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return
    dragged = true
    if (pressed.size === 2) {
      for (const other of pressed.values()) {
        if (other === point) continue
        const before = point.distanceTo(other)
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
        if (before > 1 && after > 1) nav.zoom(before / after)
        nav.pan(dx / 2, dy / 2, canvas.clientWidth)
      }
    } else if (nav.overhead && pan) nav.pan(dx, dy, canvas.clientWidth)
    else nav.rotate(dx, dy)
    point.set(e.clientX, e.clientY)
  }, { signal })
  canvas.addEventListener('pointerup', e => {
    if (pressed.delete(e.pointerId) && !nav.overhead && !dragged && !pan &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) click(e)
  }, { signal })
  canvas.addEventListener('lostpointercapture', e => pressed.delete(e.pointerId), { signal })
  canvas.addEventListener('wheel', e => {
    if (!nav.overhead) return
    e.preventDefault()
    nav.zoom(Math.exp(e.deltaY * .001))
  }, { passive: false, signal })
  nav.resetPointer = () => pressed.clear()
  canvas.tabIndex = -1
  if (import.meta.env.DEV) window.__clinicView = name => {
    if (name === '全体' || Object.hasOwn(views, name)) nav.visit(name)
  }
  if (import.meta.env.DEV) window.__clinicPlay = name => {
    if (nav.people?.arrival.called && AnimationSchema.safeParse(name).success) nav.play(name, 'finding')
  }
  if (import.meta.env.DEV) window.__clinicPause = paused => {
    if (nav.people) nav.people.arrival.paused = paused
    nav.wake()
  }
  nav.reduced.addEventListener('change', () => nav.wake(), { signal })
  return () => {
    if (import.meta.env.DEV) delete window.__clinicPlay
    if (import.meta.env.DEV) delete window.__clinicPause
    if (import.meta.env.DEV) delete window.__clinicView
    nav.cancel()
    abort.abort()
  }
}
