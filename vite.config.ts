import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * 本番のビルドだけに、コンテンツ セキュリティ ポリシー（CSP）を入れる。
 * 自分のサーバーのもの以外は読まない・送らない（外のスクリプト・通信・フォームの送り先・埋め込みを止める）。
 * 開発中は Vite の差し替え（インラインのスクリプト）が止まるので入れない。
 * style の 'unsafe-inline' は React の style 属性と drei の Html のため。blob: は three の読み込み（画像・glTF）のため。
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

function cspOnBuild(): Plugin {
  return {
    name: 'csp-on-build',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="no-referrer" />`),
  }
}

// https://vite.dev/config/
export default defineConfig({
  // 静的ホストのルートとサブディレクトリの両方で配信する。
  base: './',
  plugins: [react(), cspOnBuild()],
  // 動的 import に沿って分割し、タイトルの読み込みから 3D を分離する。
  server: {
    port: 5199,
    // Claude Code の sandbox の中ではファイルの変更通知が届かず、画面が自動で更新されないため、
    // 一定間隔でファイルを見に行く方式にする。間隔は5分（負荷を抑えるため。2026-12-20 に0.5秒から変更）。
    // すぐ反映したいときは、開発サーバーを起動し直すか、CLINIC_POLL_MS=500 のように指定して起動する
    watch: { usePolling: true, interval: Number(process.env.CLINIC_POLL_MS) || 5 * 60 * 1000 },
  },
})
