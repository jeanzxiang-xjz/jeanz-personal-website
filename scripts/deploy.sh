#!/usr/bin/env bash
# 构建并把 dist/ 同步到服务器。
#
# 用法：
#   DEPLOY_HOST=root@1.2.3.4 ./scripts/deploy.sh
#   SITE_URL=https://me.jeanzcfo.cn INDEXNOW_KEY=你的密钥 DEPLOY_HOST=root@1.2.3.4 ./scripts/deploy.sh
#
# 可选：SITE_URL（默认 https://me.jeanzcfo.cn）、DEPLOY_PATH（默认 /var/www/jeanz-site）、INDEXNOW_KEY
set -euo pipefail

SITE_URL="${SITE_URL:-https://me.jeanzcfo.cn}"
: "${DEPLOY_HOST:?请设置 DEPLOY_HOST，例如 root@1.2.3.4}"
DEPLOY_PATH="${DEPLOY_PATH:-/var/www/jeanz-site}"

# rsync 带 --delete，会删掉目标目录里多余的文件，所以目标目录不能是根目录或过短的路径
case "$DEPLOY_PATH" in
  /|/var|/var/www|/home|/root|/etc|/usr) echo "DEPLOY_PATH 不能是 $DEPLOY_PATH" >&2; exit 1 ;;
esac

cd "$(dirname "$0")/.."

RSYNC_EXTRA_ARGS=()
echo "==> 同步最新 Token Activity 快照"
if ! pnpm sync:tokens; then
  echo "    (在线同步跳过，若远端已有新快照则保留远端 token-activity.json)"
  if ssh "$DEPLOY_HOST" "test -s '$DEPLOY_PATH/token-activity.json'"; then
    RSYNC_EXTRA_ARGS+=(--exclude='/token-activity.json')
  fi
fi

echo "==> 构建（SITE_URL=$SITE_URL）"
SITE_URL="$SITE_URL" pnpm build
SITE_URL="$SITE_URL" node scripts/ping-indexnow.mjs --prepare

echo "==> 同步到 $DEPLOY_HOST:$DEPLOY_PATH"
ssh "$DEPLOY_HOST" "mkdir -p '$DEPLOY_PATH'"
rsync -az --delete --human-readable ${RSYNC_EXTRA_ARGS[@]+"${RSYNC_EXTRA_ARGS[@]}"} dist/ "$DEPLOY_HOST:$DEPLOY_PATH/"

if [[ -n "${INDEXNOW_KEY:-}" ]]; then
  echo "==> 向 IndexNow (Bing / ChatGPT Search) 推送最新 URL"
  SITE_URL="$SITE_URL" INDEXNOW_KEY="$INDEXNOW_KEY" node scripts/ping-indexnow.mjs --submit
fi

echo "==> 完成：$SITE_URL"
