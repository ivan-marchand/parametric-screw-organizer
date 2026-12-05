#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for f in tests/*.test.mjs; do
  echo "=== $f ==="
  node "$f"
done
