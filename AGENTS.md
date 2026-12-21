# 実装者への決まり（clinic-simulation2）

このリポジトリは、ブラウザで動く 3D の学習用ゲーム。仕様は `docs/spec.md`、工程は `docs/plan.md`、その回の指示は `docs/tasks/` にある。まず、この3つを読む。

## 役割

- あなたは実装者。画面（UI）と 3D を、仕様書に沿ってゼロから作る
- 見た目の判断（配色・書体・余白・3D の形・光・カメラ）は、あなたに任されている。質の高いものを目指す
- PM が、あとでテスト・ビルド・通しのプレイで確かめる

## 触ってよい場所

- `src/main.tsx`、`src/presentation/`、CSS、`index.html`、`scripts/`、`docs/design.md`
- `src/application/` に新しいファイルを足すのはよい

## 触らない場所

- `src/domain/`、`src/infrastructure/`、`src/application/` の今あるファイル、`src/safety.test.ts` と各 `*.test.ts`
- `vite.config.ts`、`tsconfig*.json`、`.oxlintrc.json`、`package.json`、`package-lock.json`、`public/`
- `docs/spec.md`、`docs/plan.md`、`docs/tasks/`、この `AGENTS.md`
- 変えたくなったら、変えずに、最後の報告に「変えたい所と理由」を書く

## してはいけないこと

- 医学的な内容（症状・所見・解説・選択肢）を足す・変える。画面に出す医療の文は、症例データにあるものだけ
- 外のサーバーとの通信、外部の URL、新しいパッケージの追加（`npm install`）、素材のダウンロード
- `git commit`・`git push` など、git の状態を変える操作（コミットは PM がする）
- このフォルダの外のファイルを読む・変える
- デプロイ

## 確かめ方

```sh
npm run check   # 型・テスト・oxlint・npm audit
npm run build   # 本番ビルド
```

- 終える前に、`npm run check` と `npm run build` を通す。通らないまま終えるときは、何が落ちているかを報告に書く
- 開発サーバーは `npm run dev`（`http://localhost:5199`）。起動したら、終える前に止める
- ブラウザで確かめられなかったことは、「未確認」と報告に書く。確かめていないことを、できたと書かない

## 書き方

- TypeScript。`any` を使わない。`noUnusedLocals`・`erasableSyntaxOnly` が有効（`enum`・パラメータープロパティは使えない）
- コメントと画面の文は日本語。画面の文は、やさしい言葉で短く
- 注意書きと札は、`src/application/notices.ts` の `DISCLAIMER`・`DEV_BADGE` を import して出す（文字を直書きしない）
- 3D のジオメトリ・マテリアルは使い回す。フレームごとに新しいオブジェクトを作らない
- 1ファイルは 300 行くらいまで。大きくなったら分ける

## 最後の報告

次の順で、短く書く。

1. 作ったもの・変えたファイル
2. 確かめたこと（コマンドと結果）
3. 確かめていないこと（理由）
4. 仕様書から外した所・自分で決めたこと
5. 触らない場所で、変えたい所
