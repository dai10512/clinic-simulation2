import { CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'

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
  sky.addColorStop(0, '#88c4c9')
  sky.addColorStop(1, '#fff5d5')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 768, 512)
  ctx.fillStyle = '#fff7d7'
  ctx.beginPath()
  ctx.arc(520, 165, 72, 0, 2 * Math.PI)
  ctx.fill()
  ;['#9ac8ba', '#61a59e', '#30827c', '#195962'].forEach((color, i) => {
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
  ctx.fillStyle = '#106c65'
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
  ctx.fillStyle = wood ? '#e3bb90' : '#fafafa'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < (wood ? 2500 : 30000); i++) {
    ctx.fillStyle = rand() > .5 ? '#ffffff' : wood ? '#854425' : '#55696a'
    ctx.globalAlpha = rand() * (wood ? .12 : .08)
    const x = rand() * 512
    const y = rand() * 512
    if (wood) {
      ctx.beginPath()
      ctx.ellipse(x, y, 8 + rand() * 110, .3 + rand(), .006 * Math.sin(y / 40), 0, Math.PI * 2)
      ctx.fill()
    } else ctx.fillRect(x, y, 2, 2)
  }
  ctx.globalAlpha = 1
  if (kind === 'boards') {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 3 ? '#764c2410' : '#ffffff24'
      ctx.fillRect(0, i * 64, 512, 64)
      ctx.fillStyle = '#75482c50'
      ctx.fillRect(0, i * 64, 512, 1)
      ctx.fillRect((i * 217) % 512, i * 64, 1, 64)
    }
  }
  if (kind === 'tile') {
    ctx.fillStyle = '#bac6c1'
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i, 0, 1, 512)
      ctx.fillRect(0, i, 512, 1)
    }
  }
}

export function finish(kind: string) {
  if (kind === 'light') return new MeshBasicMaterial()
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
    return new MeshBasicMaterial({ map })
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
    return new MeshBasicMaterial({ map, alphaTest: .5 })
  }
  if (kind === 'shade') {
    const map = draw(128, 128, ctx => {
      const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
      fade.addColorStop(0, '#30221672')
      fade.addColorStop(.55, '#3426213a')
      fade.addColorStop(1, '#402a1b00')
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, 128, 128)
    })
    return new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  }
  if (kind === 'glass') return new MeshStandardMaterial({ transparent: true, opacity: .14, depthWrite: false })
  if (kind.startsWith('sign:')) {
    const text = kind.slice(5)
    return new MeshBasicMaterial({ map: draw(144 * (text.length + 1), 192, ctx => sign(ctx, text)) })
  }
  if (kind === 'art') return new MeshBasicMaterial({ map: draw(768, 512, hills) })
  if (kind === 'matte') return new MeshStandardMaterial({ roughness: .75 })
  const map = draw(512, 512, ctx => grain(ctx, kind))
  map.wrapS = map.wrapT = RepeatWrapping
  if (kind === 'boards') map.repeat.set(4, 7)
  if (kind === 'tile') map.repeat.set(5, 5)
  if (kind === 'wall') map.repeat.set(3, 2)
  return new MeshStandardMaterial({ map, roughness: kind === 'oak' ? .55 : .85 })
}
