import { ShaderChunk } from 'three'

// 髪の毛筋。頂点の色（scripts/blender/hair_mh.py の feather）の、赤が明るさ、緑と青が毛の流れる向き、
// 透明度が毛の詰まり具合。流れに沿って乱れをならし、毛先では毛と毛のあいだを抜く。
export const strandNoise = /* glsl */`
  float hash2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3. - 2. * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y);
  }
  // 太さ size（UV の幅）の毛筋。流れに沿って平均するので、毛筋は細長くつながる。
  // 平均する間隔は、乱れの升目と拍子が合って横じまが出ないよう、割り切れない長さにする。
  float strandsOf(vec2 along, float size) {
    float pixel = max(length(dFdx(chart)), length(dFdy(chart)));
    float seen = 1. - smoothstep(.35, 1., pixel / size);
    if (seen <= 0.) return .5;
    float sum = 0.;
    for (int i = -4; i <= 4; i++) sum += noise2((chart + along * float(i) * size * 1.618) / size);
    return mix(.5, smoothstep(-.15, 1.15, (sum / 9. - .5) * 2.8 + .5), seen);
  }
`

export const strands = /* glsl */`
#ifdef USE_MAP
  if (vMapUv.x > 1.5) {
    // 板の上に植えた毛束（scripts/blender/locks_mh.py）。横は番号と幅の位置、縦は根元 0 から毛先 1。
    float number = floor((vMapUv.x - 2.) * .5 + .001);
    vec2 lay = vec2(vMapUv.x - 2. - number * 2., 1. - vMapUv.y);
    float across = lay.x * 6. + number * 13.;
    float hairs = mix(.5, noise2(vec2(across, lay.y * 1.3 + number)), 1. - smoothstep(.5, 1.4, fwidth(across)));
    float middle = lay.x * 2. - 1.;
    // 毛ごとに長さが違い、毛先へ向かって細く分かれる。
    float left = .42 + hairs * .75 - .95 * lay.y * lay.y - .5 * pow(abs(middle), 3.);
    float soft = clamp(fwidth(left), .06, .3);
    diffuseColor = vec4(diffuse, smoothstep(-soft, soft, left - .2));
    tone = vec3((.35 + 1.1 * hairs) * mix(.55, 1.15, smoothstep(0., .5, lay.y)) * vColor.r * 2.);
    hairShift = (hairs - .5) * .22 + (vColor.r - .5) * .3;
    height = hairs * .0004;
    rough = (.5 - hairs) * .2;
  } else {
  // 写真の毛筋（scripts/blender/skin_mh.py の comb）。赤が詰まり具合、緑が明るさの比の 1/3。
  vec4 shot = texture2D(map, vMapUv);
  float bright = shot.g * 3.;
  float thin = max(fwidth(shot.r), .12);
  // 毛先は、明るい毛だけを残して房に分ける。
  float tuft = shot.r * 1.35 - .42 + (bright - 1.) * .3 * (1. - shot.r) - (1. - vColor.a) * 1.4;
  diffuseColor = vec4(diffuse, smoothstep(-thin, thin, tuft));
  tone = vec3(.3 + .85 * bright);
  hairShift = (bright - 1.) * .12;
  height = bright * .0009;
  rough = (1. - bright) * .12;
  }
#else
  vec2 twice = vColor.gb * 2. - 1.;
  // 2倍角を半分にして、毛の向きに戻す。縦の毛で割り算が0に近づかないよう、大きい方の式を使う。
  float c = twice.x / max(length(twice), 1e-4);
  float s = twice.y / max(length(twice), 1e-4);
  vec2 along = normalize(c > 0. ? vec2(1. + c, s) : vec2(s, 1. - c));
  float lock = strandsOf(along, .017);
  float strand = strandsOf(along, .0052);
  float fine = strandsOf(along, .0019);
  float hairs = strand * .45 + fine * .55;
  // 毛の詰まった所は抜かず、薄い所ほど細い毛だけを残す。
  // 面の継ぎ目では変化の量が跳ね上がるので、上限を付けて、詰まった所に穴を開けない。
  float edge = clamp(fwidth(hairs) * .8, .08, .3);
  float dense = mix(vColor.a, 1., smoothstep(.36, .66, vColor.a)) * 1.5 - .12;
  // 輪郭の近くでは毛が重なって見えるので、毛先のほかは、すき間を閉じる。
  float graze = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  dense += smoothstep(.55, .9, graze) * smoothstep(.12, .4, vColor.a) * .8;
  diffuseColor = vec4(diffuse, smoothstep(-edge, edge, dense - .06 - mix(.5, hairs, .9)));
  tone = vec3((.45 + lock * .4 + strand * .36 + fine * .42) * mix(1., vColor.r * 2., .55));
  hairShift = (hairs - .5) * .12 + (lock - .5) * .14;
  height = lock * .0016 + strand * .0006 + fine * .0002;
  rough = (.5 - hairs) * .24;
#endif
`

// 毛は細い円柱なので、つやは点ではなく、毛の流れを横切る帯になる。根元側に白い帯、毛先側に髪の色の帯。
export const strandLights = `varying vec3 hairLay;
float hairShift = 0.;
float hairBand(vec3 lay, vec3 n, float shift, vec3 middle, float sharp) {
  // つむじから外へ向かう向きを、面に沿わせて毛の向きとみなす。
  lay = normalize(lay - n * dot(lay, n) + n * shift);
  float along = dot(lay, normalize(middle));
  return pow(max(1. - along * along, 0.), sharp * .5);
}
` + ShaderChunk.lights_physical_pars_fragment
  .replace('irradiance * specularBRDF', `irradiance * (
      vec3(.022) * hairBand(hairLay, geometryNormal, hairShift - .08, directLight.direction + geometryViewDir, 50.)
      + (material.diffuseColor * .8 + .004) * hairBand(hairLay, geometryNormal, hairShift + .16, directLight.direction + geometryViewDir, 34.))`)
