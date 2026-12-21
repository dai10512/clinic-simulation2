import { useCallback, useLayoutEffect, useState, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from 'three'
import { useGame } from '../../application/gameStore'
import { MonitorView, type MonitorProps } from './monitorView'
import { connect } from './input'
import { Navigation, type Display } from './navigation'
import { connectPlayback } from './playback'
import { People } from './people/people'
import { createClinic } from './world'
import { ViewControls } from './ViewControls'
import './scene.css'

type StageProps = MonitorProps & { finish?: () => void; nav: Navigation; fail: () => void; reception: boolean; field: RefObject<HTMLDivElement | null> }

function Stage({ nav, fail, reception, field, finish, chart, project, onView, openChart }: StageProps) {
  const { camera, gl, invalidate, size } = useThree()
  const model = nav.clinic.model
  const [monitor] = useState(() => new MonitorView(model.computer))
  const bounds = useRef<{ field: DOMRect; area: DOMRect } | null>(null)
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
    // 着席中は見回した向きから寄せる。引くときは患者の方へ戻す。
    if (chart && (!nav.sitting || nav.overhead || nav.people?.arrival.entering || !project)) nav.visit('医師席')
    if (!chart && monitor.atScreen) nav.visit('医師席')
    invalidate()
  }, [nav, monitor, chart, project, invalidate])
  useLayoutEffect(() => {
    if (!finish) return
    nav.visit('医師席')
    nav.people?.arrival.leave()
    nav.wake()
  }, [nav, finish])
  useLayoutEffect(() => connectPlayback(nav, useGame), [nav])
  // 初回案内の裏で呼び出しが終わらないようにする。
  const onboarding = useGame(game => game.phase === 'room' && !game.onboardingSeen)
  useLayoutEffect(() => { if (!onboarding) invalidate() }, [onboarding, invalidate])
  // 全画面に描きながら、操作欄の外に視線の中心を置く。
  useLayoutEffect(() => {
    const area = field.current
    const visit = area?.closest('.visit')
    if (!area || !visit) return
    const frameView = () => {
      const rect = area.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      bounds.current = { field: rect, area: visit.getBoundingClientRect() }
      invalidate()
    }
    const observer = new ResizeObserver(frameView)
    observer.observe(area)
    observer.observe(visit)
    frameView()
    return () => observer.disconnect()
  }, [field, invalidate, size, chart, project, finish])
  // 描画中の例外も外の境界に渡し、問診と診察を続けられるようにする。
  useFrame(({ scene, gl: renderer }, dt) => {
    try {
      const layout = bounds.current
      if (camera instanceof PerspectiveCamera && layout && size.width && size.height && !onboarding) {
        const rect = layout.field
        camera.setViewOffset(rect.width, rect.height, size.left - rect.left, size.top - rect.top, size.width, size.height)
        if (nav.frame(camera, dt)) renderer.shadowMap.needsUpdate = true
        if (monitor.frame(camera, size, layout.area, dt, project, nav.reduced.matches || !!finish, onView)) invalidate()
      }
      renderer.render(scene, camera)
      nav.aim()
      if (finish && nav.people?.arrival.gone) finish()
    } catch {
      fail()
    }
  }, 1)
  return <>
    <color attach="background" args={['#cbe9f7']} />
    <fog attach="fog" args={['#e5f4ed', 29, 76]} />
    <hemisphereLight args={['#fffdf7', '#e6e4dc', 2.07]} />
    <directionalLight position={[5, 4, 3]} intensity={.49} color="#e0f4ff" />
    <directionalLight castShadow position={[-9, 12, -14]} intensity={2.13} color="#fff1d2"
      shadow-mapSize-width={small ? 1024 : 2048} shadow-mapSize-height={small ? 1024 : 2048}
      shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={17} shadow-camera-bottom={-17}
      shadow-camera-near={.5} shadow-camera-far={52}
      shadow-normalBias={.021} shadow-bias={-.00015} shadow-radius={3} />
    <primitive object={model.main} dispose={null} />
  </>
}

export default function ClinicScene({ locked, finish, ...monitor }: MonitorProps & { locked: boolean; finish?: () => void }) {
  const field = useRef<HTMLDivElement>(null)
  const reception = useGame(game => game.phase === 'reception')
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
      <Canvas frameloop="demand" shadows={{ autoUpdate: false }} flat dpr={[1, matchMedia('(pointer: coarse)').matches ? 1 : 1.6]}
        camera={{ near: .035, far: 160, fov: 63 }}>
        <Stage {...monitor} finish={finish} nav={nav} fail={fail} reception={reception} field={field} />
      </Canvas>
    </div>
    {!locked && display && <ViewControls nav={nav} display={display} />}
  </div>
}
