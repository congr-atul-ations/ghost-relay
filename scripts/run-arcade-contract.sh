#!/bin/sh
set -eu
scratch=$(mktemp -d)
pid=''
cleanup() {
  status=$?
  if [ -n "$pid" ]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  if [ "$status" -ne 0 ]; then
    cat "$scratch/server.log" >&2
  fi
  rm -r "$scratch"
}
trap cleanup EXIT
HOST=127.0.0.1 PORT=18080 DB_PATH="$scratch/arcade.db" node server/index.js > "$scratch/server.log" 2>&1 &
pid=$!
node scripts/check-arcade.mjs http://127.0.0.1:18080 create
