import { useCallback, useLayoutEffect, useState, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera } from 'three'
import { useGame, type Phase } from '../../application/gameStore'
import { MonitorView, type MonitorProps } from './monitorView'
import { connect } from './input'
import { Navigation, type Display } from './navigation'
import { connectPlayback } from './playback'
import { People } from './people/people'
import { createClinic } from './world'
import { Lighting } from './Lighting'
import { ViewControls } from './ViewControls'
import './scene.css'

type StageProps = MonitorProps & { finish?: () => void; nav: Navigation; fail: () => void; phase: Phase; field: RefObject<HTMLDivElement | null> }

function Stage({ nav, fail, phase, field, finish, chart, project, onView, openChart }: StageProps) {
  const { camera, gl, invalidate, size } = useThree()
  const model = nav.clinic.model
  const [monitor] = useState(() => new MonitorView(model.computer))
  const previousMap = useRef(false)
  const refreshShadows = useRef(true)
  const bounds = useRef<DOMRect | null>(null)
  const reception = phase === 'reception'
  const small = matchMedia('(pointer: coarse)').matches
  useLayoutEffect(() => {
    nav.setWake(invalidate)
    const disconnect = connect(nav, gl.domElement, camera, fail, openChart)
    const timer = window.setInterval(() => {
      if (!nav.reduced.matches && !document.hidden && !nav.locked && !nav.people?.arrival.paused) {
        nav.people?.breathe()
        invalidate()
      }
    }, 5300)
    return () => {
      clearInterval(timer)
      disconnect()
      nav.setWake(() => {})
      model.dispose()
    }
  }, [nav, model, camera, gl, invalidate, fail, openChart])
  useLayoutEffect(() => {
    nav.start(reception, useGame.getState().mode === 'chart')
  }, [nav, reception])
  useLayoutEffect(() => {
    nav.setChart(chart)
    // 肩ごしでは常に机側の肩を通ってモニターに寄る。
    if (chart && (nav.view === '肩ごし' || !nav.sitting || nav.overhead || nav.people?.arrival.entering || !project)) nav.visit('医師席')
    if (!chart && monitor.atScreen) nav.visit('医師席')
    invalidate()
  }, [nav, monitor, chart, project, invalidate])
  useLayoutEffect(() => {
    if (phase === 'decision') {
      nav.visit('医師席')
      nav.people?.seatPatient()
    } else if (phase === 'result') {
      nav.visit('医師席')
      if (finish) nav.people?.arrival.leave()
      else nav.people?.arrival.reset(false)
    }
    refreshShadows.current = true
    nav.wake()
  }, [nav, phase, finish])
  useLayoutEffect(() => connectPlayback(nav, useGame), [nav])
  // 初回案内の裏で呼び出しが終わらないようにする。
  const onboarding = useGame(game => game.phase === 'room' && !game.onboardingSeen)
  useLayoutEffect(() => { if (!onboarding) invalidate() }, [onboarding, invalidate])
  // 全画面に描きながら、操作欄の外に視線の中心を置く。
  useLayoutEffect(() => {
    const area = field.current
    if (!area) return
    const frameView = () => {
      const rect = area.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      bounds.current = rect
      invalidate()
    }
    const observer = new ResizeObserver(frameView)
    observer.observe(area)
    frameView()
    return () => observer.disconnect()
  }, [field, invalidate, size, chart, project, finish])
  // 描画中の例外も外の境界に渡し、問診と診察を続けられるようにする。
  useFrame(({ scene, gl: renderer }, dt) => {
    try {
      const rect = bounds.current
      if (camera instanceof PerspectiveCamera && rect && size.width && size.height && !onboarding) {
        // 屋根を外す切り替えでは、カメラを天井に通さず表示を徐々に戻す。
        if (previousMap.current !== nav.overhead) {
          previousMap.current = nav.overhead
          if (!nav.reduced.matches) renderer.domElement.animate(
            [{ opacity: .25, transform: nav.overhead ? 'scale(1.1)' : 'scale(.98)' }, { opacity: 1, transform: 'none' }],
            { duration: 260, easing: 'ease-out' })
        }
        camera.setViewOffset(rect.width, rect.height, size.left - rect.left, size.top - rect.top, size.width, size.height)
        if (nav.frame(camera, dt) || refreshShadows.current) renderer.shadowMap.needsUpdate = true
        refreshShadows.current = false
        if (monitor.frame(camera, size, rect, dt, project, nav.reduced.matches || !!finish, onView)) invalidate()
      }
      renderer.render(scene, camera)
      nav.aim()
      if (finish && nav.people?.arrival.gone) finish()
    } catch {
      fail()
    }
  }, 1)
  return <>
    <Lighting model={model} small={small} />
    <primitive object={model.main} dispose={null} />
  </>
}

export default function ClinicScene({ locked, finish, ...monitor }: MonitorProps & { locked: boolean; finish?: () => void }) {
  const field = useRef<HTMLDivElement>(null)
  const phase = useGame(game => game.phase)
  const [failed, setFailed] = useState(false)
  const fail = useCallback(() => setFailed(true), [])
  const [display, update] = useState<Display>()
  const [nav] = useState(() => {
    const clinic = createClinic()
    const navigation = new Navigation(clinic, update)
    const { caseData, cases } = useGame.getState()
    if (caseData) navigation.people = new People(clinic.model, caseData, cases)
    clinic.model.bake()
    return navigation
  })
  useLayoutEffect(() => {
    nav.setLocked(locked)
    nav.wake()
  }, [nav, locked])
  if (failed) throw new Error('3D の描画に失敗しました')
  return <div ref={field} inert={locked} className="scene space" role="group" aria-label="クリニックの3D表示">
    <div className="viewport">
      <Canvas frameloop="demand" shadows={{ autoUpdate: false, type: PCFShadowMap }}
        gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.03 }}
        dpr={[1, matchMedia('(pointer: coarse)').matches ? 1 : 1.6]}
        camera={{ near: .035, far: 160, fov: 63 }}>
        <Stage {...monitor} finish={finish} nav={nav} fail={fail} phase={phase} field={field} />
      </Canvas>
    </div>
    {!locked && display && <ViewControls nav={nav} display={display} />}
  </div>
}
