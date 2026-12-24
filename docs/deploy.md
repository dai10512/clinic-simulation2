# 公開（AWS Amplify）

`main` にマージすると、GitHub Actions がテストとビルドのあとに、`dist/` を AWS Amplify（`aws amplifygen3`）で公開する。

- だれでも開ける形で公開する（ログインなし。URL を知っていれば見られる）
- サーバー側に保存するものはない
- 無料の Basic プランで足りる見込み。上限（月 100GB の転送、100 万リクエスト）を超えると、課金ではなく配信が止まる（[料金と上限](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)）
- GitHub に AWS の鍵は置かない。公開のときだけ、OIDC で短いあいだの権限をもらう

| 場面 | 動くもの |
|---|---|
| プルリクエスト | テスト・lint・ビルド |
| `main` へのマージ・push | 上と同じもののあとに、公開 |
| Actions の Run workflow（`main`） | 同じ内容で、もう一度公開 |

リポジトリ変数 `AWS_ROLE_ARN` が無いあいだは、公開の段だけが飛ばされる。

## 最初の1回だけ

Mac のターミナル（Claude Code の外）で動かす。`aws`・`gh`・`npm` を使う。

```sh
sh scripts/setup-aws.sh
```

AWS のログイン、アプリの作成と最初の公開、GitHub 用のロールの作成、`AWS_ROLE_ARN` の登録までを続けて行う。途中で止まったら、直してからもう一度動かせばよい。AWS のプロファイルは、v1 と同じ `clinic-simulation` を使う。変えるときは `AWS_PROFILE=<名前>` を前に付ける。

AWS にできるもの：

| もの | 中身 |
|---|---|
| Amplify のアプリ `clinic-simulation2` | 東京（`ap-northeast-1`）の `production` 環境。Amplify がアプリ用の IAM ロールも作る |
| IAM ロール `clinic-simulation2-github-deploy` | このリポジトリの `main` だけが使える。できるのは、このアプリの `production` への公開と、そのためのファイルのアップロード・アプリの一覧 |
| GitHub 用の OIDC プロバイダー | アカウントに1つだけ。もうあれば、それを使う |

## 手元から公開する

```sh
npm run build
AWS_PROFILE=clinic-simulation sh scripts/deploy-amplify.sh
```

## うまくいかないとき

- `Not authorized to perform sts:AssumeRoleWithWebIdentity`：ロールの `sub` と、GitHub が送る `sub` が違う。`gh api repos/dai10512/clinic-simulation2/actions/oidc/customization/sub` の `sub_claim_prefix` を、`infra/github-deploy-role.yaml` と見比べる。リポジトリを作り直すと ID が変わる
- 権限不足（`AccessDenied`）：ログに出た操作名を `infra/github-deploy-role.yaml` に足して、`scripts/setup-aws.sh` をもう一度動かす

## 戻す・やめる

- 前の内容に戻す：GitHub で、そのマージを Revert する。戻した内容が自動で公開される
- 自動公開だけを止める：リポジトリ変数 `AWS_ROLE_ARN` を消す
- ロールを消す：`aws cloudformation delete-stack --stack-name clinic-simulation2-github-deploy --region ap-northeast-1 --profile clinic-simulation`
- サイトごと消す：`aws amplifygen3 app delete --app clinic-simulation2 --region ap-northeast-1 --profile clinic-simulation`
