import { strandLights, strandNoise, strands } from './strands.ts'
import { Color, ShaderChunk, type MeshStandardMaterial } from 'three'

// 画像を使わずに、表面の細かな凹凸と色むらを足す。形の元の位置から計算するので、動いても模様は体に付いてくる。
export type Detail = 'skin' | 'hair' | 'strands' | 'cloth' | 'leaf' | 'grass' | 'printed' | 'eye' | 'gloss' | 'asphalt'

const noise = /* glsl */`
  varying vec3 rest;
  varying vec2 chart;
  float hash3(vec3 p) {
    p = fract(p * .1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = p - i;
    f = f * f * (3. - 2. * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  // 高さ（m）の変化で面の向きを傾ける。
  vec3 bumped(vec3 n, float height, float facing) {
    vec3 dx = dFdx(vViewPosition);
    vec3 dy = dFdy(vViewPosition);
    vec3 r1 = cross(dy, n);
    vec3 r2 = cross(n, dx);
    float det = dot(dx, r1) * facing;
    vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
    // 輪郭の縁では変化が大きく出すぎて光の点になるので、傾きに上限を付ける。
    float lean = length(slope) / max(abs(det), 1e-12);
    return normalize(n + slope / max(abs(det), 1e-12) * min(1., LEAN / max(lean, 1e-4)));
  }
  // 模様の大きさが画素より細かくなったら消し、ちらつきを防ぐ。
  float visibleAt(float size) {
    float pixel = max(length(dFdx(rest)), length(dFdy(rest)));
    return 1. - smoothstep(.25, .7, pixel / size);
  }
`

// tone は色への掛け算、height は凹凸、rough は粗さへの足し算。
const surfaces: Record<Detail, string> = {
  // 血色のむらと毛穴。
  skin: /* glsl */`
    float patchy = noise3(rest * 46.) * .6 + noise3(rest * 120.) * .4 - .5;
    #ifdef USE_MAP
      // 写真（skin_mh.py の RANGE）。色むらは写真が持ち、暗い毛穴としわをへこませる。
      tone = vec3(1.25);
      float grain = dot(texture2D(map, vMapUv).rgb, vec3(.3, .5, .2));
      height = grain * .0011 + noise3(rest * 900.) * .0001 * visibleAt(.0011);
      rough = patchy * .1;
    #else
      tone = vec3(1.) + patchy * vec3(.05, .13, .13);
      float pore = noise3(rest * 900.) * visibleAt(.0011);
      height = pore * .00016 + noise3(rest * 260.) * .00016 * visibleAt(.0038);
      rough = patchy * .16;
    #endif
    // 髪の下の頭皮。生え際は、短い毛の濃さにむらを付けて肌へなじませる。
    #ifdef USE_COLOR_ALPHA
      // face_mh.py の BRIGHT。
      tone *= 1.25;
      // 透明度は、半分より上が頭皮の濃さ、下が剃ったひげの濃さ（face_mh.py）。
      float crowned = max(0., vColor.a * 2. - 1.);
      float shaved = max(0., 1. - vColor.a * 2.);
      float stubble = noise3(rest * vec3(1500., 190., 1500.)) * visibleAt(.001) + .5 * (1. - visibleAt(.001)) + noise3(rest * vec3(420., 120., 420.)) * .5;
      float covered = smoothstep(.22, .92, crowned + (stubble - .7) * .6) * smoothstep(.02, .2, crowned);
      // 白髪は、毛と毛のすき間から肌が透ける。
      float pale = smoothstep(.04, .3, scalp.g);
      float hairy = mix(.5, noise3(rest * vec3(900., 150., 500.)), visibleAt(.0016));
      covered *= 1. - pale * .6 * (1. - smoothstep(.3, .62, hairy)) * (1. - smoothstep(.75, 1., crowned));
      diffuseColor.rgb = mix(diffuseColor.rgb, scalp * mix(vec3(.6), vec3(1.08, .98, .86), pale) * (.62 + .7 * hairy), covered);
      tone = mix(tone, vec3(1.), covered);
      rough += covered * .3;
      // 剃り跡：肌の下の毛で青黒く沈み、近くでは毛の1本ずつが点に見える。白髪の人は、点が明るい。
      shaved *= .75 + .5 * noise3(rest * 70.);
      float root = smoothstep(.66, .80, noise3(rest * vec3(2700., 1900., 2700.)));
      float dots = mix(.2, root, visibleAt(.001));
      tone *= mix(vec3(1.), mix(vec3(.70, .735, .77), vec3(.82, .84, .86), pale), shaved);
      diffuseColor.rgb = mix(diffuseColor.rgb, scalp * mix(1., 1.3, pale), dots * shaved * .8);
      rough += shaved * .12;
    #endif
  `,
  strands,
  // つむじから下へ流れる毛束。
  hair: /* glsl */`
    vec3 q = rest - crown;
    float turn = atan(q.x, q.z + .02);
    float sway = noise3(rest * 38.) * .16;
    float ring = 1. + 4. * clamp(q.y * 6., 0., 1.);
    float lock = noise3(vec3((turn + sway) * 16., q.y * 5., ring));
    float strand = mix(.5, noise3(vec3((turn + sway) * 74., q.y * 9., 3.)), visibleAt(.0034));
    float fine = noise3(vec3((turn + sway * .6) * 210., q.y * 14., 7.)) * visibleAt(.0012);
    tone = vec3(.62 + lock * .34 + strand * .36 + fine * .3);
    height = lock * .0046 + strand * .0007;
    rough = (.5 - strand) * .16;
  `,
  // 織り目と、体に沿うゆるいしわ。
  cloth: /* glsl */`
    vec3 bend = rest + .06 * vec3(noise3(rest * 6.), noise3(rest * 6. + 9.), noise3(rest * 6. + 17.));
    // 体に引かれた横のしわと、下へ垂れる縦のしわを、場所ごとに入れ替える。しわは細い山で、あいだは平らにする。頂がとがると段に見えるので丸める。
    float across = noise3(bend * vec3(7., 21., 7.)) * 2. - 1.;
    float down = noise3(bend * vec3(23., 5., 23.) + 5.) * 2. - 1.;
    float crease = mix(exp(-7. * across * across), exp(-7. * down * down), smoothstep(.35, .65, noise3(rest * 5. + 3.)));
    float fold = noise3(bend * 8.) * .9 + crease * .38;
    float weave = sin(rest.y * 2900.) * sin((rest.x + rest.z) * 2900.) * visibleAt(.0011);
    height = fold * .0072;
    tone = vec3(.93 + .05 * fold + .03 * noise3(rest * 240.) + .05 * weave);
    rough = 0.;
  `,
  leaf: /* glsl */`
    float clump = noise3(rest * 3.2);
    float leaves = noise3(rest * 15.) * .65 + noise3(rest * 34.) * .35;
    tone = vec3(.38 + 1.02 * leaves + .34 * clump) * mix(vec3(.86, 1., .8), vec3(1.12, 1.04, .82), clump);
    tone *= mix(.42, 1.22, chart.x) * (.8 + .4 * chart.y);
    height = leaves * .11;
    rough = 0.;
  `,
  grass: /* glsl */`
    float field = noise3(rest * .55) * .5 + noise3(rest * 3.1) * .3 + noise3(rest * 19.) * .2;
    tone = vec3(.68 + .64 * field) * mix(vec3(1.08, 1.02, .82), vec3(.9, 1., .9), noise3(rest * .22));
    height = 0.;
    rough = 0.;
  `,
  // 白目・虹彩の筋・瞳。上まぶたの影を上に落とす。rest は顔に平行な向きの m。
  eye: /* glsl */`
    vec2 e = rest.xy + vec2(0., .0002);
    float r = length(e);
    float ray = noise3(vec3(normalize(e + 1e-6) * 7., r * 260.)) * .6 + noise3(vec3(normalize(e + 1e-6) * 19., 4.)) * .4;
    float soft = max(fwidth(r), .0002);
    vec3 white = mix(vec3(.80, .77, .74), vec3(.74, .50, .45), smoothstep(.0065, .0125, abs(rest.x)));
    vec3 brown = mix(vec3(.030, .015, .009), vec3(.115, .056, .030), ray * smoothstep(.0018, .0034, r));
    brown *= 1. + .9 * smoothstep(.001, -.004, e.y);
    brown = mix(brown, vec3(.012, .008, .007), smoothstep(.0042, .0053, r));
    brown = mix(vec3(.004), brown, smoothstep(.0019 - soft, .0021 + soft, r));
    tone = mix(brown, white, smoothstep(.0051 - soft, .0054 + soft, r));
    tone *= mix(1., .34, smoothstep(.0008, .0056, rest.y));
    height = 0.;
    rough = 0.;
  `,
  // 粒の粗い舗装。大きなむらと、乾いた汚れを薄く重ねる。
  asphalt: /* glsl */`
    float worn = noise3(rest * .7) * .5 + noise3(rest * 2.6) * .3 + noise3(rest * 9.) * .2;
    float grit = noise3(rest * 170.) * visibleAt(.006) + .5 * (1. - visibleAt(.006));
    tone = vec3(.74 + .34 * worn) * (.72 + .56 * grit);
    height = grit * .0016;
    rough = (.5 - worn) * .2;
  `,
  gloss: 'height = 0.;',
  // 描いた模様の濃淡をそのまま溝の深さに使う。
  printed: /* glsl */`
    float ink = texture2D(map, vMapUv).g;
    height = ink * depth;
    rough = (.62 - ink) * .5;
  `,
}

// 車の塗装とガラスに映る屋外の空と地面。部屋を写した環境光は屋外に合わないので、式で描く。
const mirrored = /* glsl */`
  {
    vec3 out3 = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float rim = .045 + .955 * pow(1. - saturate(dot(geometryViewDir, normal)), 5.);
    vec3 heaven = mix(vec3(.78, .82, .85), vec3(.24, .42, .68), smoothstep(.0, .75, out3.y));
    heaven += .5 * smoothstep(.45, .75, noise3(vec3(out3.xz / (abs(out3.y) + .25) * 1.6, 2.)));
    // 地平線のあたりは、植え込みと建物の暗い帯。
    vec3 land = mix(vec3(.10, .12, .08), vec3(.20, .20, .19), smoothstep(-.02, -.3, out3.y));
    outgoingLight += mix(land, heaven, smoothstep(.06, .16, out3.y + .05 * noise3(out3 * 9.))) * min(rim, .7);
  }
  #include <opaque_fragment>`

// 光が肌の中で散り、明暗の境が赤く柔らかくなる様子。
const lights = ShaderChunk.lights_physical_pars_fragment
  .replace('vec3 irradiance = dotNL * directLight.color;', `
  vec3 wrap = vec3(.34, .15, .1);
  vec3 irradiance = saturate((dot(geometryNormal, directLight.direction) + wrap) / ((1. + wrap) * (1. + wrap))) * directLight.color;`)
  // 写真を貼った肌は、つやを二重にする（ぼんやりした照りと、皮脂の細いつや）。
  .replace('irradiance * specularBRDF', 'dotNL * directLight.color * oily(specularBRDF, directLight.direction, geometryViewDir, geometryNormal, material)')
  .replace('void RE_Direct_Physical(', `vec3 oily(vec3 brdf, vec3 light, vec3 view, vec3 normal, PhysicalMaterial material) {
    #ifdef USE_MAP
      material.roughness *= .58;
      brdf = mix(brdf, BRDF_GGX(light, view, normal, material), .3);
    #endif
    return brdf;
  }
  void RE_Direct_Physical(`)

// 折り重なった髪の板では、ならした面の向きが奥を向き、黒くつぶれる。見る人の側へ折り返す。
const upright = `
  vec3 toViewer = normalize(vViewPosition);
  normal = normalize(normal - 2. * min(0., dot(normal, toViewer)) * toViewer);`

export function detail<T extends MeshStandardMaterial>(material: T, kind: Detail, options: { depth?: number; crown?: readonly number[]; scalp?: string } = {}) {
  const before = material.onBeforeCompile
  const number = (n: number) => n.toFixed(5)
  const { depth = .001, crown = [0, 0, 0], scalp = '#000000' } = options
  const under = new Color(scalp).toArray()
  material.onBeforeCompile = (shader, gl) => {
    before.call(material, shader, gl)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 rest;\nvarying vec2 chart;\nvarying vec3 hairLay;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        rest = position;
        chart = uv;
        hairLay = normalMatrix * (position - vec3(${crown.map(number).join()}));
        #if defined(USE_INSTANCING) && defined(WORLD_DETAIL)
          rest = (instanceMatrix * vec4(position, 1.)).xyz;
        #endif`)
    let code = shader.fragmentShader
    // 毛先のすき間から見える裏側は、表より少し暗くし、光の点も黒い筋も出ないよう上限と下限を付ける。表は、毛の凹凸で光の点が飛び出さないよう上限を付ける。
    // 透ける所は、傾きの計算（となりの画素との差）が終わってから捨てる。
    if (kind === 'strands') code = code
      .replace('#include <lights_physical_pars_fragment>', strandLights)
      .replace('#include <opaque_fragment>', 'if (diffuseColor.a < .04) discard;\noutgoingLight = gl_FrontFacing ? min(max(outgoingLight, 0.), diffuseColor.rgb * 1.7 + .03) : clamp(outgoingLight * .85, diffuseColor.rgb * .42, diffuseColor.rgb * 1.2);\n#include <opaque_fragment>')
    if (kind === 'gloss') code = code.replace('#include <opaque_fragment>', mirrored)
    if (kind === 'skin') code = code.replace('#include <lights_physical_pars_fragment>', lights)
    shader.fragmentShader = code
      .replace('void main() {', `#define LEAN ${kind === 'cloth' ? '.35' : '.9'}
${noise}${kind === 'strands' ? strandNoise : ''}
        const vec3 scalp = vec3(${under.map(number).join()});
        const float depth = ${number(depth)};
        const vec3 crown = vec3(${crown.map(number).join()});
        void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 tone = vec3(1.);
        float height = 0.;
        float rough = 0.;
        { ${surfaces[kind]} }
        diffuseColor.rgb *= tone;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + rough, .05, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumped(normal, height, faceDirection);' + (kind === 'strands' ? upright : ''))
  }
  if (kind === 'leaf' || kind === 'grass' || kind === 'eye' || kind === 'asphalt') material.defines = { ...material.defines, WORLD_DETAIL: 1 }
  material.customProgramCacheKey = () => [kind, depth, ...crown, scalp, material.defines?.OAK].join()
  return material
}
