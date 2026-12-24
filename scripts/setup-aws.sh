#!/bin/sh
# 自動公開のための、最初の1回だけの準備。Mac のターミナルで動かす（何度動かしてもよい）。
#   1. AWS にログインする（切れているときだけ。ブラウザが開く）
#   2. いまの内容をビルドして、Amplify のアプリ clinic-simulation2 を作り、公開する
#   3. GitHub 用の OIDC プロバイダーが無ければ作る（アカウントに1つ。ほかのリポジトリと共用）
#   4. 公開用の IAM ロールを作る（infra/github-deploy-role.yaml）
#   5. ロールの ARN を、GitHub のリポジトリ変数 AWS_ROLE_ARN に入れる
# 使い方: sh scripts/setup-aws.sh
set -eu
export AWS_PROFILE="${AWS_PROFILE:-clinic-simulation}"
export AWS_PAGER=""
REPO=dai10512/clinic-simulation2
REGION=ap-northeast-1
STACK=clinic-simulation2-github-deploy
OIDC=token.actions.githubusercontent.com

cd "$(dirname "$0")/.."

# 途中で止まって半端に残らないよう、要るものを先に確かめる。
for tool in aws gh npm; do
  command -v "$tool" >/dev/null || { echo "$tool が見つかりません。" >&2; exit 1; }
done
aws amplifygen3 help >/dev/null 2>&1 || {
  echo "この AWS CLI には amplifygen3 がありません。AWS CLI v2 を最新にしてください。" >&2
  exit 1
}
gh auth status >/dev/null 2>&1 || { echo "先に gh auth login で GitHub にログインしてください。" >&2; exit 1; }

echo "== 1/5 AWS のログイン（プロファイル: ${AWS_PROFILE}）"
aws sts get-caller-identity >/dev/null 2>&1 || aws sso login
account=$(aws sts get-caller-identity --query Account --output text)
echo "アカウント: $account"

echo "== 2/5 ビルドして公開"
npm ci
npm run build
sh scripts/deploy-amplify.sh

echo "== 3/5 GitHub 用の OIDC プロバイダー"
provider=$(aws iam list-open-id-connect-providers \
  --query "OpenIDConnectProviderList[?ends_with(Arn, '/$OIDC')].Arn" --output text)
if [ -n "$provider" ]; then
  echo "もうあるので、それを使います。"
else
  aws iam create-open-id-connect-provider --url "https://$OIDC" --client-id-list sts.amazonaws.com
fi

echo "== 4/5 公開用の IAM ロール"
aws cloudformation deploy --region "$REGION" --stack-name "$STACK" \
  --template-file infra/github-deploy-role.yaml \
  --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset
role=$(aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='RoleArn'].OutputValue" --output text)

echo "== 5/5 GitHub のリポジトリ変数"
gh variable set AWS_ROLE_ARN --repo "$REPO" --body "$role"

echo "準備ができました。これからは main にマージするたびに公開されます。"
