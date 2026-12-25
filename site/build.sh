#!/bin/bash
set -eu
export PATH="$HOME/.cache/guli-node/bin:$PATH"
cd "$(dirname "$0")/.."
Q="$HOME/.cache/guli-quartz-d25a6ea"
rev=d25a6eabf96751ffca56f8a8139272def7a65041
if [ ! -d "$Q/.git" ]; then
  mkdir -p "$Q"
  git -C "$Q" init
  git -C "$Q" fetch --depth=1 https://github.com/jackyzha0/quartz.git "$rev"
  git -C "$Q" checkout --detach FETCH_HEAD
fi
test "$(git -C "$Q" rev-parse HEAD)" = "$rev"
if [ ! -f "$Q/node_modules/.package-lock.json" ]; then (cd "$Q"; npm ci --no-audit); fi
export Q
if [ "${GITHUB_ACTIONS:-}" = true ] || [ "${ARCHIVE_PUBLIC:-}" = 1 ]; then export ARCHIVE_LOCAL=0; else export ARCHIVE_LOCAL=1; fi
exec node site/build.mjs
