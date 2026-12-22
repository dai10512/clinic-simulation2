// 修正前に node scripts/compare-tone.mjs before、修正後に同じコマンドで after。
// 生成した比較ページは開発サーバーや外部素材なしで開ける。
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const version = process.argv[2]
if (!['before', 'after'].includes(version)) throw new Error('before または after を指定してください')
const dir = 'tmp/tone'
await mkdir(dir, { recursive: true })
const [result] = await build({
  configFile: false, publicDir: false,
  define: { 'import.meta.env.DEV': 'true', 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    lib: { entry: 'scripts/tone-view.tsx', name: version, formats: ['iife'] },
  },
})
const code = result.output.find(file => file.type === 'chunk').code
if (!code.includes('__clinicView')) throw new Error('撮影用の視点を使えません')
await writeFile(dir + '/' + version + '.js', code)
if (version === 'after') {
  await readFile(dir + '/before.js')
  await writeFile(dir + '/index.html', `<!doctype html>
<html lang="ja"><meta charset="utf-8"><title>診療所の光と色</title>
<style>
body{margin:0 auto;padding:16px;max-width:2300px;background:#ebedec;color:#263534;font:16px system-ui}
header{position:sticky;top:0;background:#ebedec;text-align:center;padding:10px}
section,nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
h2{font-size:18px}img{width:100%;cursor:zoom-in}img:fullscreen{object-fit:contain;cursor:zoom-out}
.visit{position:fixed;top:0;left:0;opacity:0;pointer-events:none}
.visit,.scene,.viewport{width:1280px;height:800px}
</style>
<header><div></div><nav><b>変更前</b><b>変更後</b></nav></header>
<p role="status">描画中…</p><button hidden>比較画像を保存</button><main></main><div class="visit"></div>
<script src="before.js"></script><script src="after.js"></script>
<script>
document.querySelector('header div').textContent = after.notice
const statusLine = document.querySelector('p')
const host = document.querySelector('.visit')
function save(columns) {
  const sheet = document.createElement('canvas')
  sheet.width = 2560
  sheet.height = 60 + columns[0].length * 860
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#ebedec'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.fillStyle = '#263534'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText(after.notice, 24, 40)
  columns.forEach((column, side) => column.forEach((img, i) => {
    ctx.fillText(img.alt, side * 1280 + 24, i * 860 + 101)
    ctx.drawImage(img, side * 1280, i * 860 + 120, 1280, 800)
  }))
  sheet.toBlob(blob => {
    const link = document.createElement('a')
    link.download = 'clinic-tone.png'
    link.href = URL.createObjectURL(blob)
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  })
}
async function compare() {
  const columns = [[], []]
  for (const name of after.views) {
    const title = document.createElement('h2')
    title.textContent = name
    const row = document.createElement('section')
    for (const [i, column] of columns.entries()) {
      const img = new Image()
      img.alt = name + (i ? ' 変更後' : ' 変更前')
      img.onclick = () => document.fullscreenElement ? document.exitFullscreen() : img.requestFullscreen()
      column.push(img)
      row.append(img)
    }
    document.querySelector('main').append(title, row)
  }
  await before.render(host, columns[0])
  // 前の描画の後片付けが終わってから、次の視点操作を登録する。
  for (let i = 0; window.__clinicView && i < 180; i++) await new Promise(requestAnimationFrame)
  if (window.__clinicView) throw new Error('変更前の描画が終了しませんでした')
  await after.render(host, columns[1])
  await Promise.all(columns.flat().map(img => img.decode()))
  const button = document.querySelector('button')
  button.onclick = () => save(columns)
  button.hidden = false
  statusLine.textContent = '画像を押すと拡大します。'
}
compare().catch(error => { statusLine.textContent = error.message })
</script></html>`)
}
