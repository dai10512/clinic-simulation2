# クリニック診察シミュレーション 2

架空の脳神経内科クリニックの医師になり、診察の流れをブラウザの 3D で体験する学習用ゲーム。

> 学習用の簡略化で、医療行為の判断には使わないでください。症例は架空で、医師の監修前の内容です。

**▶ 遊ぶ：<https://k555owzp0m--clinic-simulation2.amplify.app/>**（ログインなし。パソコン・スマホ対応。main にマージすると自動で更新）

## 遊び方

1. 診察室の医師席から始まる。一覧か数字キー（1・2・3）で患者を選ぶ（「待合」を押すと、待っている患者を見て選べる）
2. 患者が診察室に来たら、必要だと思う質問と診察を選ぶ（必要のないものは減点）
3. 集めたメモを、カルテの S（話したこと）と O（診察で分かったこと）に振り分ける
4. 考えられること（A）と、次にすること（P）を選び、答え合わせをする

操作は、画面右上の「操作ガイド」で見られる。パソコンでもスマートフォンでも遊べる。

## 動かす

```sh
npm install
npm run dev     # http://localhost:5199
```

| コマンド | すること |
|---|---|
| `npm run check` | 型・テスト・lint・脆弱性の確認 |
| `npm run build` | 本番のビルド（`dist/`） |
| `npm run preview` | ビルドしたものを手元で見る |

`main` にマージすると、テストのあとに自動で公開される（[docs/deploy.md](docs/deploy.md)）。

## 中の分け方

| 場所 | 中身 |
|---|---|
| `src/domain/` | 症例の型と採点 |
| `src/application/` | ゲームの進み方・案内の文・数字キー |
| `src/infrastructure/` | 症例データ（JSON）と読み込み |
| `src/presentation/` | 画面と 3D |
| `scripts/blender/` | 人物と家具の glb を作るスクリプト |

使っている主なもの：React・TypeScript・Vite・three.js（@react-three/fiber）・zustand・zod。サーバーはなく、外との通信もしない。

## 文書

- [仕様書](docs/spec.md)
- [作業工程と決めたこと](docs/plan.md)
- [画面と 3D の設計](docs/design.md)
- [公開のしかた](docs/deploy.md)
- [3D 素材の出どころ](docs/assets-credits.md)
- [実装者への決まり](AGENTS.md)

## ライセンス

[MIT](LICENSE)
