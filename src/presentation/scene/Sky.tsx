import { BackSide, Color } from 'three'
import { outdoor } from './palette'

// 地平線へ白くかすむ空と、薄い雲。遠くの林より外に置き、奥行きは書かない。
const sky = {
  uniforms: { high: { value: new Color(outdoor.zenith) }, low: { value: new Color(outdoor.haze) } },
  vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */`
    varying vec3 way;
    uniform vec3 high;
    uniform vec3 low;
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = p - i;
      f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
    }
    void main() {
      vec3 d = normalize(way);
      float rise = max(d.y, 0.);
      vec3 color = mix(low, high, 1. - pow(1. - rise, 3.2));
      // 高さのそろった雲の層を、斜めに見上げた形にする。
      vec2 p = d.xz / (rise + .16) * 1.5;
      p += .35 * noise(p * 1.7);
      float puff = 0.;
      float size = .5;
      for (int i = 0; i < 5; i++) { puff += noise(p) * size; p = p * 2.07 + 11.; size *= .5; }
      float cloud = smoothstep(.47, .78, puff) * smoothstep(.02, .22, rise);
      color = mix(color, vec3(1.02, 1., .97) * mix(1.05, .84, smoothstep(.6, .95, puff)), cloud * .82);
      gl_FragColor = vec4(color, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
}

export function Sky() {
  return <mesh renderOrder={-1} raycast={() => null} frustumCulled={false}>
    <sphereGeometry args={[86, 32, 20]} />
    <shaderMaterial args={[sky]} side={BackSide} depthWrite={false} fog={false} />
  </mesh>
}
