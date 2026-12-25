import {
  DepthTexture, HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, ShaderMaterial, UnsignedIntType,
  PMREMGenerator, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from 'three'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'

// 陰は日なたより色の付いた面のすき間で濃くなる。明るい面では、照り返しのぶん薄く暖かくする。
const develop = /* glsl */`
  varying vec2 at;
  uniform sampler2D view;
  uniform sampler2D shade;
  uniform sampler2D depth;
  uniform vec2 range;
  uniform bool plain;
  float far(vec2 p) {
    float z = texture2D(depth, p).r;
    return range.x * range.y / (range.y - z * (range.y - range.x));
  }
  void main() {
    vec3 color = min(texture2D(view, at).rgb, vec3(6.));
    if (!plain) {
    // 奥行きの近い所どうしをならし、陰のざらつきを消す。髪のすき間のように近い所がない点は、まわりの平均に寄せる。
    float near = far(at);
    vec2 dot = 1. / vec2(textureSize(shade, 0));
    float open = 0.;
    float total = 0.;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
      vec2 p = at + vec2(x, y) * dot;
      float w = max(0., 1. - abs(far(p) - near) / (near * .03)) + .04;
      open += texture2D(shade, p).r * w;
      total += w;
    }
    open /= total;
    // 髪の内側のような狭いすき間でも、まわりの照り返しで真っ黒にはならない。暗い側だけを持ち上げる。
    open = sqrt((open * open + .1) / 1.1);
    vec3 bounce = clamp(color, 0., 1.);
    vec3 a = 2.0404 * bounce - .3324;
    vec3 b = -4.7951 * bounce + .6417;
    vec3 c = 2.7552 * bounce + .6903;
    color *= max(vec3(open), ((open * a + b) * open + c) * open);
    }
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// 描く画素の細かさと、陰を調べる数（0 は陰を省く）。動きが重いパソコンでは、下の段へ落とす。
const steps = [{ fine: 1, samples: 16 }, { fine: .8, samples: 10 }, { fine: .64, samples: 8 }, { fine: .64, samples: 0 }]
// 続けて描いた1コマが、この時間（秒）を超えたら重いとみなす。
const heavy = .0225
const watched = 40
// コマが極端に遅いときは、40コマを待たずにこの時間（秒）で決める。
const patience = 3

// 部屋のすみ・家具の下・人の服のひだに落ちる柔らかい陰を、画面の奥行きから足して描く。
// 陰は CSS の画素の細かさで求め、画面の倍率が高いパソコンの負担を抑える。
export class Picture {
  private gl: WebGLRenderer
  private target: WebGLRenderTarget
  private shade: GTAOPass
  private material: ShaderMaterial
  private sheet: Mesh<PlaneGeometry, ShaderMaterial>
  private flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private size = new Vector2()
  private step = 0
  private last = 0
  private frames = 0
  private late = 0
  private spent = 0
  private calm = 0

  constructor(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    this.gl = gl
    this.target = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    })
    this.shade = new GTAOPass(scene, camera, 1, 1)
    this.shade.output = GTAOPass.OUTPUT.Off
    this.shade.setGBuffer(this.target.depthTexture!)
    this.shade.updateGtaoMaterial({ radius: .42, distanceExponent: 1.4, thickness: .6, distanceFallOff: 1, scale: 1.25, samples: 16 })
    this.shade.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 12, rings: 2, samples: 16 })
    this.material = new ShaderMaterial({
      uniforms: {
        view: { value: this.target.texture }, shade: { value: this.shade.gtaoMap },
        depth: { value: this.target.depthTexture }, range: { value: new Vector2(camera.near, camera.far) },
        plain: { value: false },
      },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: develop, depthTest: false, depthWrite: false,
    })
    this.sheet = new Mesh(new PlaneGeometry(2, 2), this.material)
    this.sheet.frustumCulled = false
  }

  // 続けて描いているあいだの間隔を見て、半分より多くのコマが遅れたら1段軽くする。戻すと行き来するので戻さない。
  private pace() {
    const now = performance.now() / 1000
    const gap = now - this.last
    const going = this.calm > 0
    this.last = now
    if (this.step === steps.length - 1) return
    this.calm = 2
    if (!going) {
      requestAnimationFrame(this.settle)
      return
    }
    this.frames++
    this.spent += Math.min(gap, 1)
    if (gap > heavy) this.late++
    if (this.frames < watched && this.spent < patience) return
    if (this.late > this.frames / 2) this.lighten()
    this.frames = this.late = this.spent = 0
  }

  // 描かないコマが続いたら、休んでいるとみなす。休み明けの間隔は、重さに数えない。
  private settle = () => {
    if (--this.calm > 0) requestAnimationFrame(this.settle)
  }

  private lighten() {
    const { samples } = steps[++this.step]
    this.material.uniforms.plain.value = !samples
    if (!samples) return
    this.shade.updateGtaoMaterial({ samples })
    this.shade.updatePdMaterial({ samples })
  }

  render(scene: Scene, camera: PerspectiveCamera) {
    const { gl, target, shade, size } = this
    this.pace()
    const { fine, samples } = steps[this.step]
    gl.getDrawingBufferSize(size).multiplyScalar(fine).round()
    if (target.width !== size.x || target.height !== size.y) {
      target.setSize(size.x, size.y)
      const ratio = Math.max(gl.getPixelRatio(), 1)
      shade.setSize(Math.ceil(size.x / ratio), Math.ceil(size.y / ratio))
    }
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    if (samples) shade.render(gl, target, target, 0, false)
    gl.setRenderTarget(null)
    gl.render(this.sheet, this.flat)
  }

  dispose() {
    this.target.depthTexture?.dispose()
    this.target.dispose()
    this.shade.dispose()
    this.sheet.geometry.dispose()
    this.material.dispose()
  }
}

// 待合の中ほどから見た部屋そのものを環境光にする。床の木の色や窓の明るさが、人と物に回り込む。
const middle = new Vector3(-6.2, 1.75, -.9)
export function surround(gl: WebGLRenderer, scene: Scene) {
  const generator = new PMREMGenerator(gl)
  try {
    scene.environment = null
    return generator.fromScene(scene, 0, .1, 90, { size: 128, position: middle })
  } finally {
    generator.dispose()
  }
}
