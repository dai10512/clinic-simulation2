import { CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { detail } from './detail.ts'
import { interior } from './palette.ts'

type Paint = CanvasRenderingContext2D

function draw(w: number, h: number, paint: (ctx: Paint) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function hills(ctx: Paint) {
  const sky = ctx.createLinearGradient(0, 0, 0, 340)
  sky.addColorStop(0, '#93acb7')
  sky.addColorStop(1, '#e4ded1')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 768, 512)
  ctx.fillStyle = '#f5edda'
  ctx.beginPath()
  ctx.arc(520, 165, 72, 0, 2 * Math.PI)
  ctx.fill()
  ;['#a3b2ab', '#7f9993', '#516f6d', '#344954'].forEach((color, i) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, 512)
    for (let x = 0; x <= 768; x++) {
      ctx.lineTo(x, 266 + 61 * i + 48 * Math.sin(.009 * x + i * 2) + 14 * Math.cos(x * .018 + i))
    }
    ctx.lineTo(768, 512)
    ctx.fill()
  })
}

function sign(ctx: Paint, text: string) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = interior.sign
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 116px "Hiragino Sans","Yu Gothic",sans-serif'
  ctx.fillText(text, width / 2, height * .54, width * .91)
}

// 同じ種から木目と塗り壁の粒を作り、再入室時も柄を保つ。
function grain(ctx: Paint, kind: string) {
  let seed = 2031
  function rand() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  const wood = kind === 'oak' || kind === 'boards'
  ctx.fillStyle = wood ? interior.oak : '#fdfdfd'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < (wood ? 3600 : 34000); i++) {
    ctx.fillStyle = rand() > .5 ? '#ffffff' : wood ? '#664931' : '#605e58'
    ctx.globalAlpha = rand() * (wood ? .075 : .065)
    const x = rand() * 512
    const y = rand() * 512
    if (wood) {
      const radius = 6 + rand() * 85
      const thickness = .22 + rand() * .58
      // 端を越えた木目を反対側に続ける。
      for (const cx of [x, x < 256 ? x + 512 : x - 512]) {
        if (cx < -radius || cx > 512 + radius) continue
        ctx.beginPath()
        ctx.ellipse(cx, y, radius, thickness, .01 * Math.sin(y / 31), 0, Math.PI * 2)
        ctx.fill()
      }
    } else ctx.fillRect(x, y, 1, 1)
  }
  ctx.globalAlpha = 1
  if (kind === 'boards') {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 3 ? '#5837170c' : '#ffffff14'
      ctx.fillRect(0, i * 64, 512, 64)
      ctx.fillStyle = '#5d493a45'
      ctx.fillRect(0, i * 64, 512, 1)
      ctx.fillRect((i * 217) % 512, i * 64, 1, 64)
    }
  }
  if (kind === 'tile' || kind === 'paving') {
    // 1枚ずつ色をわずかに変え、目地に陰を付けて、一枚板に見えないようにする。
    for (let i = 0; i < 512; i += 128) {
      for (let j = 0; j < 512; j += 128) {
        ctx.fillStyle = rand() > .5 ? '#ffffff' : '#8a7f70'
        ctx.globalAlpha = .025 + rand() * .045
        ctx.fillRect(i, j, 128, 128)
      }
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = '#ffffff55'
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i + 1, 0, 1, 512)
      ctx.fillRect(0, i + 1, 512, 1)
    }
    ctx.fillStyle = '#bdb8ae'
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i, 0, 1, 512)
      ctx.fillRect(0, i, 512, 1)
    }
  }
}

// 目地・木目・塗り壁の粒の深さ（m）。
const depths: Record<string, number> = { boards: .0022, tile: .003, paving: .006, oak: .0011, wall: .0011 }

// 箱の各面の実寸で模様を繰り返す。細い縦材は長辺に沿って木目を通す。
function patterned(kind: string) {
  const map = draw(512, 512, ctx => grain(ctx, kind))
  map.wrapS = map.wrapT = RepeatWrapping
  const floor = kind === 'boards' || kind === 'tile'
  if (kind === 'boards') map.repeat.set(1 / 1.6, 1 / 1.12)
  if (kind === 'tile' || kind === 'paving') map.repeat.set(1 / 1.8, 1 / 1.8)
  if (kind === 'oak') map.repeat.set(1 / 1.4, 1 / .88)
  const material = new MeshStandardMaterial({
    map, roughness: floor ? .39 : kind === 'oak' ? .58 : .93, envMapIntensity: .16,
  })
  // 斜めから見た壁の端が、手前の木枠や縦格子を突き抜けて白い点になるので、傾きに応じて奥へ送る。
  if (kind === 'wall') {
    material.polygonOffset = true
    material.polygonOffsetFactor = 1.5
    material.polygonOffsetUnits = 1
  }
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 sides = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec2 span = abs(normal.x) > .5 ? sides.zy : (abs(normal.y) > .5 ? sides.xz : sides.xy);
        vec2 meters = span * uv;
        #ifdef OAK
          if (span.y > span.x) meters = meters.yx;
        #endif
        vMapUv = (mapTransform * vec3(meters, 1.0)).xy;
      #endif
    `)
    // 壁の小口は継ぎ目の中に隠れる面。となりの壁より奥に描き、縦の線に見えないようにする。
    if (kind === 'wall') shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      if (abs(normal.x) > .5) {
        vec4 deeper = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - .15, 1.);
        gl_Position.z = deeper.z / deeper.w * gl_Position.w;
      }
    `)
  }
  if (kind === 'oak') material.defines = { ...material.defines, OAK: 1 }
  return detail(material, 'printed', { depth: depths[kind] ?? .0006 })
}

const lit = new Set(['診察中', '呼び出し番号', '０ １ ２'])

export function finish(kind: string) {
  if (kind === 'light') return new MeshBasicMaterial({ toneMapped: false })
  if (kind === 'desktop') {
    const map = draw(1052, 600, ctx => {
      const wash = ctx.createLinearGradient(0, 0, 1052, 600)
      wash.addColorStop(0, '#18383b')
      wash.addColorStop(1, '#076e64')
      ctx.fillStyle = wash
      ctx.fillRect(0, 0, 1052, 600)
      for (const r of [72, 60, 24]) {
        ctx.fillStyle = r === 60 ? '#076e64' : '#ffffff'
        ctx.beginPath()
        ctx.arc(526, 246, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.textAlign = 'center'
      ctx.font = 'bold 60px sans-serif'
      ctx.fillText('電子カルテ', 526, 420)
    })
    return new MeshBasicMaterial({ map, toneMapped: false })
  }
  if (kind === 'mark') {
    const map = draw(128, 128, ctx => {
      for (const r of [62, 53, 21]) {
        ctx.fillStyle = r === 53 ? '#076e64' : '#ffffff'
        ctx.beginPath()
        ctx.arc(64, 64, r, 0, Math.PI * 2)
        ctx.fill()
      }
    })
    return new MeshBasicMaterial({ map, toneMapped: false, alphaTest: .5 })
  }
  if (kind === 'shade') {
    const map = draw(128, 128, ctx => {
      const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      fade.addColorStop(0, '#211f1ca0')
      fade.addColorStop(.38, '#25242376')
      fade.addColorStop(.66, '#2c292631')
      fade.addColorStop(1, '#302d2a00')
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, 128, 128)
    })
    return new MeshBasicMaterial({ map, toneMapped: false, transparent: true, depthWrite: false })
  }
  if (kind === 'glass') return new MeshStandardMaterial({
    transparent: true, opacity: .13, depthWrite: false, roughness: .12, envMapIntensity: .55,
  })
  if (kind.startsWith('sign:')) {
    const text = kind.slice(5)
    const map = draw(144 * (text.length + 1), 192, ctx => sign(ctx, text))
    // 「診察中」と番号の表示は自分で光る。壁の札は部屋の光を受け、暗い所でも読めるだけ底上げする。
    if (lit.has(text)) return new MeshBasicMaterial({ toneMapped: false, map })
    return new MeshStandardMaterial({ map, roughness: .92, envMapIntensity: .55, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .22 })
  }
  if (kind === 'art') return new MeshStandardMaterial({ map: draw(768, 512, hills), roughness: .84 })
  if (kind === 'metal') return new MeshStandardMaterial({ roughness: .29, metalness: .28, envMapIntensity: .65 })
  if (kind === 'plastic') return new MeshStandardMaterial({ roughness: .46 })
  if (kind === 'paint') return detail(new MeshStandardMaterial({ roughness: .42, envMapIntensity: .5 }), 'gloss')
  if (kind === 'window') return detail(new MeshStandardMaterial({ roughness: .09, envMapIntensity: 0 }), 'gloss')
  if (kind === 'cloth') return detail(new MeshStandardMaterial({ roughness: .98 }), 'cloth')
  if (kind === 'leaf' || kind === 'grass' || kind === 'asphalt') return detail(new MeshStandardMaterial({ roughness: .94 }), kind)
  // 天井は下からの照り返しだけで暗く沈むため、器具の光が回った明るさを自ら少し持たせる。
  if (kind === 'ceiling') return new MeshStandardMaterial({ roughness: .96, emissive: '#f4ede2', emissiveIntensity: .5 })
  if (kind === 'eye') return detail(new MeshStandardMaterial({ roughness: .07 }), 'eye')
  if (kind === 'matte') return new MeshStandardMaterial({ roughness: .79 })
  return patterned(kind)
}
