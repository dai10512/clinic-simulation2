import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Model } from './model'
import { outdoor } from './palette'

export function Lighting({ model, small }: { model: Model; small: boolean }) {
  const gl = useThree(state => state.gl)
  useLayoutEffect(() => {
    if (small || !gl.extensions.has('EXT_color_buffer_float')) return
    const room = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    try {
      const map = generator.fromScene(room)
      model.reflections(map.texture)
      return () => {
        model.reflections(null)
        map.dispose()
      }
    } finally {
      generator.dispose()
      room.dispose()
    }
  }, [gl, model, small])

  const size = small ? 1024 : 2048
  return <>
    <color attach="background" args={[outdoor.sky]} />
    <fog attach="fog" args={[outdoor.haze, 23, 70]} />
    <hemisphereLight args={['#f8fbff', '#e1d8ce', small ? 1.57 : 1.34]} />
    {/* 窓からの散乱光で顔の正面を補い、直射光だけに影を付ける。 */}
    <directionalLight position={[4, 5, -6]} intensity={.62} color="#eef5ff" />
    <directionalLight castShadow position={[-9, 12, -14]} intensity={2.85} color="#fff6e8"
      shadow-mapSize-width={size} shadow-mapSize-height={size}
      shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={17} shadow-camera-bottom={-17}
      shadow-camera-near={.5} shadow-camera-far={52}
      shadow-normalBias={.017} shadow-bias={-.00012} shadow-radius={small ? 2.4 : 4} />
    {/* 天井面の少し上から広く照らし、器具の周りの白飛びを防ぐ。 */}
    {!small && <>
      <pointLight position={[-5.7, 3.15, -.54]} intensity={4.1} distance={4.8} decay={1.4} color="#fff9f2" />
      <pointLight position={[-.825, 3.15, -2.84]} intensity={3.6} distance={4.3} decay={1.4} color="#fffaf5" />
      <pointLight position={[3.125, 3.15, 1.4]} intensity={3.2} distance={4.1} decay={1.4} color="#fffaf5" />
    </>}
  </>
}
