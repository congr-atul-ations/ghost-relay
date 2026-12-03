#!/bin/sh
set -eu

image=${1:?Usage: smoke-image.sh IMAGE}
scratch=$(mktemp -d)
container=''
volume=''

cleanup() {
  status=$?
  if [ -n "$container" ]; then
    if [ "$status" -ne 0 ]; then
      docker logs "$container" >&2 || true
    fi
    docker rm -f "$container" >/dev/null 2>&1 || true
  fi
  if [ -n "$volume" ]; then
    docker volume rm "$volume" >/dev/null 2>&1 || true
  fi
  rm -rf "$scratch"
}
trap cleanup EXIT

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
volume=$(docker volume create)
container=$(docker run -d --read-only --mount "type=volume,src=$volume,dst=/data" -p 127.0.0.1::8080 "$image")
address=$(docker port "$container" 8080/tcp)

curl --fail --silent --show-error --retry 10 --retry-all-errors --retry-delay 1 \
  --max-time 5 "http://$address/" -o "$scratch/index.html"
grep -Fq '<title>Ghost Relay | Arcade</title>' "$scratch/index.html"

for extension in js css; do
  asset=$(grep -Eo "/assets/[a-zA-Z0-9._-]+\.$extension" "$scratch/index.html" | head -n 1)
  test -n "$asset"
  curl --fail --silent --show-error --max-time 5 "http://$address$asset" -o "$scratch/app.$extension"
  test -s "$scratch/app.$extension"
done

docker exec -i "$container" node --input-type=module - http://127.0.0.1:8080 create < "$root/scripts/check-arcade.mjs"
docker rm -f "$container" >/dev/null
container=''
container=$(docker run -d --read-only --mount "type=volume,src=$volume,dst=/data" "$image")
docker exec -i "$container" node --input-type=module - http://127.0.0.1:8080 persisted < "$root/scripts/check-arcade.mjs"

printf 'Smoke test passed for %s (assets, API, and persisted score after restart).\n' "$image"
