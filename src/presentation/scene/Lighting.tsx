import { outdoor } from './palette'

// rich は、部屋を写した環境光（picture.ts）が周りの明るさを受け持つとき。
export function Lighting({ small, rich }: { small: boolean; rich: boolean }) {
  const size = small ? 1024 : 2048
  return <>
    <color attach="background" args={[outdoor.sky]} />
    <fog attach="fog" args={[outdoor.haze, 27, 75]} />
    <hemisphereLight args={['#fbf9f4', '#e8d6c2', rich ? .8 : small ? 1.57 : 1.34]} />
    {/* 窓からの散乱光で顔の正面を補い、直射光だけに影を付ける。 */}
    <directionalLight position={[4, 5, -6]} intensity={rich ? .5 : .62} color="#eef5ff" />
    {/* 南向きの壁が日陰で灰色に沈まないよう、床の照り返しに見立てた弱い暖色を足す（影なし）。 */}
    <directionalLight position={[-3, 2, 6]} intensity={rich ? .22 : .42} color="#fff3e4" />
    <directionalLight castShadow position={[-9, 12, -14]} intensity={2.85} color="#fff1dc"
      shadow-mapSize-width={size} shadow-mapSize-height={size}
      shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={17} shadow-camera-bottom={-17}
      shadow-camera-near={.5} shadow-camera-far={52}
      shadow-normalBias={.017} shadow-bias={-.00012} shadow-radius={small ? 2.4 : 2.6} />
    {/* 天井面の少し上から広く照らし、器具の周りの白飛びを防ぐ。 */}
    {!small && <>
      <pointLight position={[-6.3, 3.15, -.4]} intensity={4.8} distance={5.7} decay={1.4} color="#fff4e6" />
      <pointLight position={[-.45, 3.15, -3]} intensity={4.2} distance={5.1} decay={1.4} color="#fff5ea" />
      <pointLight position={[4.25, 3.15, 2.05]} intensity={3.7} distance={4.9} decay={1.4} color="#fff5ea" />
      {/* 廊下の両端も器具の真下を明るくし、奥へ向かって光が続いて見えるようにする。 */}
      <pointLight position={[-.45, 3.15, 2.05]} intensity={3.1} distance={4.4} decay={1.4} color="#fff5ea" />
      <pointLight position={[8.55, 3.15, 2.05]} intensity={3.1} distance={4.4} decay={1.4} color="#fff5ea" />
    </>}
  </>
}
