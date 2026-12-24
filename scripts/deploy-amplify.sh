#!/bin/sh
# dist/ を AWS Amplify（aws amplifygen3）で公開する。ログインなしで、だれでも開ける。
# 先に npm run build を済ませておく。最初の1回はアプリを作り、2回目からは新しい版を上げるだけ。
# 使い方: AWS_PROFILE=<プロファイル> sh scripts/deploy-amplify.sh
set -efu
APP_NAME=clinic-simulation2
ENVIRONMENT=production
REGION=ap-northeast-1

if ! aws amplifygen3 help >/dev/null 2>&1; then
  echo "この AWS CLI には amplifygen3 がありません。AWS CLI v2 を最新にしてください。" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
if [ ! -f dist/index.html ]; then
  echo "dist/index.html がありません。先に npm run build を動かしてください。" >&2
  exit 1
fi

# .gitignore が dist を外しているので、リポジトリの外に写してから上げる。
work=$(mktemp -d "${TMPDIR:-/tmp}/clinic-simulation2.XXXXXX")
trap 'rm -rf "$work"' EXIT
cp -R dist "$work/site"

# 終わるまで待ち、URL（Visit:）を出す。失敗したら 0 以外で終わる。
aws amplifygen3 deploy --prebuilt "$work/site" --app "$APP_NAME" -e "$ENVIRONMENT" --region "$REGION"
