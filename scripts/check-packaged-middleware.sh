#!/bin/bash
# Start the packaged middleware and check that it answers.
#
# Run it on each Linux version Pearl supports: a program built on a newer one may
# not start there at all. Needs curl and openssl.
#
# Usage: ./check-packaged-middleware.sh <middleware_binary>

set -euo pipefail

BINARY="$1"
PORT=8765
TOKEN="release-check"
TIMEOUT_SECONDS=120

WORK_DIR=$(mktemp -d)
LOG="$WORK_DIR/middleware.log"
CURL_LOG="$WORK_DIR/curl.log"
PID=""

cleanup() {
  # It may still write to the folder until it has stopped, and may not stop when asked.
  if [ -n "$PID" ]; then
    kill "$PID" 2>/dev/null || true
    for _ in {1..10}; do
      kill -0 "$PID" 2>/dev/null || break
      sleep 1
    done
    kill -9 "$PID" 2>/dev/null || true
    wait "$PID" 2>/dev/null || true
  fi
  rm -rf "$WORK_DIR" || true
}
trap cleanup EXIT

fail() {
  echo "ERROR: $1" >&2
  cat "$LOG" >&2
  exit 1
}

openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost" \
  -keyout "$WORK_DIR/key.pem" -out "$WORK_DIR/cert.pem" 2> "$LOG" \
  || fail "Could not create the certificate"

"$BINARY" daemon "--port=$PORT" "--home=$WORK_DIR/.operate" \
  "--ssl-keyfile=$WORK_DIR/key.pem" "--ssl-certfile=$WORK_DIR/cert.pem" \
  <<< "{\"token\": \"$TOKEN\", \"allowed_origin\": \"http://localhost:3000\"}" \
  > "$LOG" 2>&1 &
PID=$!

SECONDS=0
while ((SECONDS < TIMEOUT_SECONDS)); do
  if curl --silent --show-error --fail --max-time 5 --cacert "$WORK_DIR/cert.pem" --output /dev/null \
    --header "Authorization: Bearer $TOKEN" "https://localhost:$PORT/api" \
    2> "$CURL_LOG"; then
    echo "The middleware answers"
    exit 0
  fi
  kill -0 "$PID" 2>/dev/null || fail "The middleware stopped"
  sleep 1
done
fail "The middleware did not answer within $TIMEOUT_SECONDS seconds: $(cat "$CURL_LOG")"
