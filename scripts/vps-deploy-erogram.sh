#!/usr/bin/env bash
# Simple VPS deploy — same folder as 3 days ago, ~few minutes.
# git pull → build into .next-new → start it on a spare port and health check it
# there (live keeps serving, untouched) → only if it passes: swap → restart
# `erogram` on port 3941. A failed check never touches live. See DEPLOY.md.
# Run on the VPS: bash scripts/vps-deploy-erogram.sh

set -euo pipefail

LIVE_DIR="${APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
PM2_APP="${EROGRAM_PM2_APP:-erogram}"
HEALTH_HOST="${EROGRAM_HEALTH_HOST:-erogramx.com}"
HEALTH_PORT="${EROGRAM_HEALTH_PORT:-3941}"
# Spare port: the new build is started and checked here before live is touched.
PREFLIGHT_PORT="${EROGRAM_PREFLIGHT_PORT:-3947}"

cd "$LIVE_DIR"

echo "==> Erogram deploy in $LIVE_DIR"

if [[ ! -f .env ]]; then
  echo "ERROR: missing .env in $LIVE_DIR"
  exit 1
fi

if command -v nvm >/dev/null 2>&1; then
  # shellcheck disable=SC1090
  source "$NVM_DIR/nvm.sh" 2>/dev/null || true
  nvm use 20 2>/dev/null || nvm install 20
fi

restart_live() {
  if ! pm2 describe "$PM2_APP" >/dev/null 2>&1; then
    echo "ERROR: pm2 app '$PM2_APP' not found (nginx uses :$HEALTH_PORT)"
    pm2 list
    exit 1
  fi
  # NEXT_DIST_DIR is only for the side build. If it leaks into pm2, the
  # live process looks for .next-new and crash-loops (502).
  unset NEXT_DIST_DIR
  pm2 restart "$PM2_APP" --update-env
}

health_ok() {
  local port="${1:-$HEALTH_PORT}"
  local html chunk chunk_code
  html="$(curl -sS --max-time 20 \
    -H "Host: $HEALTH_HOST" -H "X-Forwarded-Proto: https" \
    "http://127.0.0.1:${port}/" 2>/dev/null || true)"
  # Here-strings, not `printf | grep -q`: with `set -o pipefail`, grep -q quits at the
  # first match and printf dies with SIGPIPE on a big page, which read as "unhealthy"
  # and rolled back a perfectly good build (Dec 7 2026).
  grep -q "Best Porn Telegram" <<<"$html" || return 1
  grep -q 'id="__next_error__"' <<<"$html" && return 1
  chunk="$(grep -oE '/_next/static/chunks/[^"[:space:]]+\.js' <<<"$html" | head -1 || true)"
  [[ -n "$chunk" ]] || return 1
  chunk_code="$(curl -sS -o /tmp/erogram-chunk-check --max-time 15 -w '%{http_code}' \
    -H "Host: $HEALTH_HOST" "http://127.0.0.1:${port}${chunk}" || echo 000)"
  [[ "$chunk_code" == "200" ]] || return 1
  grep -q "Internal Server Error" /tmp/erogram-chunk-check 2>/dev/null && return 1
  echo "    health (:${port}): homepage + ${chunk} OK"
  return 0
}

echo "==> git fetch/reset origin/main"
OLD_LOCK="$(md5sum package-lock.json | awk '{print $1}')"
PREV_SHA="$(git rev-parse HEAD)"
git fetch origin main
git reset --hard origin/main
NEW_LOCK="$(md5sum package-lock.json | awk '{print $1}')"

if [[ "$OLD_LOCK" != "$NEW_LOCK" ]]; then
  echo "==> npm ci (lockfile changed)"
  npm ci
else
  echo "==> npm ci skipped (lockfile unchanged)"
fi

echo "==> build into .next-new (live .next stays until this succeeds)"
rm -rf .next-new
# Prefix only this command. Do not export NEXT_DIST_DIR into the shell that restarts pm2.
EROGRAM_SKIP_TYPECHECK=1 \
NEXT_DIST_DIR=.next-new \
NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" \
npm run build

if [[ ! -f .next-new/BUILD_ID ]]; then
  echo "ERROR: build produced no .next-new — live site not swapped"
  exit 1
fi

# ── Pre-flight: run the NEW build on a spare port. Live is not touched yet. ──
free_preflight_port() {
  local pids
  pids="$( (lsof -ti "tcp:$PREFLIGHT_PORT" 2>/dev/null || fuser "$PREFLIGHT_PORT/tcp" 2>/dev/null) | tr -s ' \n' ' ' || true)"
  if [[ -n "${pids// /}" ]]; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
    sleep 1
  fi
}
echo "==> pre-flight: start new build on :$PREFLIGHT_PORT and health check it (live untouched)"
free_preflight_port
NEXT_DIST_DIR=.next-new node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$PREFLIGHT_PORT" \
  >/tmp/erogram-preflight.log 2>&1 &
PRE_PID=$!
pre_ok=0
for i in $(seq 1 20); do
  sleep 2
  if health_ok "$PREFLIGHT_PORT"; then
    pre_ok=1
    break
  fi
done
kill "$PRE_PID" 2>/dev/null || true
wait "$PRE_PID" 2>/dev/null || true
free_preflight_port

if [[ "$pre_ok" != "1" ]]; then
  echo "ERROR: new build failed its pre-flight health check — live site NOT touched"
  echo "---- pre-flight server log ----"
  tail -40 /tmp/erogram-preflight.log || true
  rm -rf .next-new
  git reset --hard "$PREV_SHA"
  exit 1
fi

echo "==> swap .next and restart $PM2_APP"
rm -rf .next.bak
if [[ -d .next ]]; then
  mv .next .next.bak
fi
mv .next-new .next
restart_live

echo "==> health check"
ok=0
# The build already passed pre-flight, so give the restart a full minute
# (a busy machine can be slow to come up) before deciding to roll back.
for i in $(seq 1 30); do
  sleep 2
  if health_ok; then
    ok=1
    break
  fi
  echo "    retry $i/30"
done

if [[ "$ok" != "1" ]]; then
  echo "ERROR: new version failed health check after the flip — rolling back"
  pm2 logs "$PM2_APP" --lines 40 --nostream || true
  rm -rf .next
  if [[ -d .next.bak ]]; then
    mv .next.bak .next
  fi
  git reset --hard "$PREV_SHA"
  restart_live
  exit 1
fi

rm -rf .next.bak
echo "==> live SHA $(git rev-parse --short HEAD) — done"
