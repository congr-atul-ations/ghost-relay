#!/bin/sh
set -eu

image=${1:?Usage: push-tested-image.sh IMAGE}
log=$(mktemp)
trap 'rm -f "$log"' EXIT

if ! docker push "$image" > "$log"; then
  cat "$log" >&2
  exit 1
fi
cat "$log" >&2
digest=$(sed -nE 's/^.*digest: (sha256:[0-9a-f]{64}) size: .*$/\1/p' "$log" | tail -n 1)
if [ -z "$digest" ]; then
  printf '%s\n' 'The registry did not return a manifest digest.' >&2
  exit 1
fi
printf '%s@%s\n' "${image%:*}" "$digest"
