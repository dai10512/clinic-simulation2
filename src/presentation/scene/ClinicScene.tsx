import { useCallback, useLayoutEffect, useState, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { NeutralToneMapping, PCFShadowMap, PerspectiveCamera, type WebGLRenderTarget } from 'three'
import { PatientNumbers } from './PatientNumbers'
import { placeNumbers } from './numbers'
import type { Block, View } from './motion'
import { useGame, type Phase } from '../../application/gameStore'
import { MonitorView, type MonitorProps } from './monitorView'
import { connect } from './input'
import { Navigation, type Display } from './navigation'
import { connectPlayback } from './playback'
import { People } from './people/people'
import { dress } from './people/dress'
import { createClinic } from './world'
import { furnishLater } from './furnish'
import { Lighting } from './Lighting'
import { Sky } from './Sky'
import { Picture, surround } from './picture'
import { ViewControls } from './ViewControls'
import './scene.css'

type StageProps = MonitorProps & { view?: View; finish?: () => void; nav: Navigation; fail: () => void; phase: Phase; rect: DOMRect; numbers: RefObject<HTMLDivElement | null> }

const noWalls: Block[] = []

function Stage({ nav, fail, phase, rect, numbers, view, finish, chart, project, onView, openChart }: StageProps) {
  const { camera, gl, invalidate, scene: space, size } = useThree()
  const model = nav.clinic.model
  const [monitor] = useState(() => new MonitorView(model.computer))
  const previousMap = useRef(false)
  const refreshShadows = useRef(true)
  const compact = size.width < 900 || size.height < 600
  const reception = phase === 'reception'
  const small = compact || matchMedia('(pointer: coarse)').matches
  // 画面の小さい端末とタッチ端末では、陰と環境光を省いて負担を抑える。
  const rich = !small && gl.extensions.has('EXT_color_buffer_float')
  const picture = useRef<Picture>(null)
  const around = useRef<WebGLRenderTarget>(null)
  const refreshAround = useRef(false)
  useLayoutEffect(() => {
    if (!rich || !(camera instanceof PerspectiveCamera)) return
    const drawn = picture.current = new Picture(gl, space, camera)
    refreshAround.current = true
    model.polish(true)
    invalidate()
    return () => {
      drawn.dispose()
      picture.current = null
      around.current?.dispose()
      around.current = null
      space.environment = null
      model.polish(false)
    }
  }, [rich, gl, space, camera, model, invalidate])
  useLayoutEffect(() => {
    nav.setWake(invalidate)
    const disconnect = connect(nav, gl.domElement, camera, fail, openChart, useGame.getState().callPatient)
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
  // Blender の家具は読み込みを待たずに始め、届いたら差し替えて影を描き直す。
  useLayoutEffect(() => {
    let alive = true
    void furnishLater(model, () => alive).then(done => {
      if (!done) return
      refreshShadows.current = true
      refreshAround.current = true
      invalidate()
    })
    return () => { alive = false }
  }, [model, invalidate])
  useLayoutEffect(() => {
    nav.setCompact(compact)
  }, [nav, compact])
  const visits = useGame(game => game.visits)
  useLayoutEffect(() => {
    const { mode, caseData } = useGame.getState()
    nav.start(reception, mode === 'chart', caseData?.id, visits === 0)
    // 看護師・医療事務は、決まった場所から見る。
    if (view) nav.visit(view)
  }, [nav, reception, visits, view])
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
    nav.setReviewing(phase === 'result')
    refreshShadows.current = true
    nav.wake()
  }, [nav, phase, finish])
  useLayoutEffect(() => connectPlayback(nav, useGame), [nav])
  // 人の体は読み込みが済んでから Blender の形に替える。失敗したら球と棒の体のまま。
  useLayoutEffect(() => {
    let alive = true
    dress(model.main, () => alive).then(changed => {
      if (!alive || !changed) return
      refreshShadows.current = true
      invalidate()
    }, () => {})
    return () => { alive = false }
  }, [model, invalidate])
  // 初回案内の裏で呼び出しが終わらないようにする。
  const onboarding = useGame(game => game.phase === 'room' && !game.onboardingSeen)
  useLayoutEffect(() => { if (!onboarding) invalidate() }, [onboarding, invalidate])
  // 静止した受付でも、初期化・回転後の寸法で必ず描き直す。
  useLayoutEffect(() => {
    invalidate()
    const id = requestAnimationFrame(() => invalidate())
    return () => cancelAnimationFrame(id)
  }, [invalidate, rect, size])
  // 描画中の例外も外の境界に渡し、問診と診察を続けられるようにする。
  useFrame(({ scene, gl: renderer }, dt) => {
    try {
      if (camera instanceof PerspectiveCamera && size.width && size.height && (!onboarding || refreshShadows.current)) {
        // 屋根を外す切り替えでは、カメラを天井に通さず表示を徐々に戻す。
        if (previousMap.current !== nav.overhead) {
          previousMap.current = nav.overhead
          if (!nav.reduced.matches) renderer.domElement.animate(
            [{ opacity: .25, transform: nav.overhead ? 'scale(1.1)' : 'scale(.98)' }, { opacity: 1, transform: 'none' }],
            { duration: 260, easing: 'ease-out' })
        }
        camera.setViewOffset(rect.width, rect.height, size.left - rect.left, size.top - rect.top, size.width, size.height)
        if (nav.frame(camera, onboarding ? 0 : dt) || refreshShadows.current) renderer.shadowMap.needsUpdate = true
        refreshShadows.current = false
        if (monitor.frame(camera, size, rect, dt, project, nav.reduced.matches || !!finish, onView)) invalidate()
      }
      if (picture.current && camera instanceof PerspectiveCamera) {
        // 屋根を外した全体の視点では写さず、部屋に戻ったときに写す。
        if (refreshAround.current && !nav.overhead) {
          refreshAround.current = false
          around.current?.dispose()
          around.current = surround(renderer, scene)
          scene.environment = around.current.texture
        }
        picture.current.render(scene, camera)
      } else renderer.render(scene, camera)
      nav.aim()
      if (numbers.current && nav.people) {
        placeNumbers(numbers.current, nav.people.waiting, camera, size, nav.overhead ? noWalls : model.walls)
      }
      if (finish && nav.people?.arrival.gone) finish()
    } catch {
      fail()
    }
  }, 1)
  return <>
    <Sky />
    <Lighting small={small} rich={rich} />
    <primitive object={model.main} dispose={null} />
  </>
}

export default function ClinicScene({ locked, finish, view, ...monitor }: MonitorProps & { locked: boolean; finish?: () => void; view?: View }) {
  const field = useRef<HTMLDivElement>(null)
  const numbers = useRef<HTMLDivElement>(null)
  const phase = useGame(game => game.phase)
  const [rect, setRect] = useState<DOMRect>()
  // 親のレイアウト確定後に Canvas を載せる。別の React ルートから親の ref を読まない。
  useLayoutEffect(() => {
    const area = field.current!
    const measure = () => {
      const next = area.getBoundingClientRect()
      if (!next.width || !next.height) return
      setRect(old => old && old.width === next.width && old.height === next.height &&
        old.left === next.left && old.top === next.top ? old : next)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  const [failed, setFailed] = useState(false)
  const fail = useCallback(() => setFailed(true), [])
  const [display, update] = useState<Display>()
  const [nav] = useState(() => {
    const clinic = createClinic()
    const navigation = new Navigation(clinic, update)
    const { caseData, cases } = useGame.getState()
    const first = caseData ?? cases[0]
    if (first) navigation.people = new People(clinic.model, first, cases)
    clinic.model.bake()
    return navigation
  })
  useLayoutEffect(() => {
    nav.setLocked(locked)
    nav.wake()
  }, [nav, locked])
  if (failed) throw new Error('3D の描画に失敗しました')
  return <div ref={field} inert={locked} className="scene space" role="group" aria-label="クリニックの3D表示">
    <span className="scene-loading" aria-hidden="true">読み込み中…</span>
    <div className="viewport">
      {rect && <Canvas frameloop="demand" shadows={{ autoUpdate: false, type: PCFShadowMap }}
        gl={{ alpha: false, toneMapping: NeutralToneMapping, toneMappingExposure: .9 }}
        dpr={[1, matchMedia('(pointer: coarse)').matches ? 1 : 1.6]}
        camera={{ near: .035, far: 160, fov: 63 }}>
        <Stage {...monitor} view={view} finish={finish} nav={nav} fail={fail} phase={phase} rect={rect} numbers={numbers} />
      </Canvas>}
    </div>
    {phase === 'reception' && !view && nav.people && <PatientNumbers ref={numbers} count={nav.people.waiting.length} />}
    {!locked && display && <ViewControls nav={nav} display={display} />}
  </div>
}
