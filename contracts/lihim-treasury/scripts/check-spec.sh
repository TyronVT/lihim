#!/usr/bin/env bash
# Check that the release LihimTreasury wasm exposes exactly the functions
# below: no admin, upgrade, withdraw, sweep or test-only entrypoint (LIH-6,
# LIH-9). A new entrypoint must be added here on purpose.
#
#   ./scripts/check-spec.sh            # builds, then checks the release wasm
#   ./scripts/check-spec.sh path.wasm  # checks a given wasm (e.g. the Registry one)
set -euo pipefail

cd "$(dirname "$0")/.."
EXPECTED="__constructor balance cancel cancel_vote commit config deposit execute members proposal propose propose_config reveal spending vote"

if [ $# -ge 1 ]; then
    WASM="$1"
else
    stellar contract build --package lihim-treasury >/dev/null
    WASM=target/wasm32v1-none/release/lihim_treasury.wasm
fi

ACTUAL="$(stellar contract info interface --wasm "$WASM" --output json |
    python3 -I -c 'import json, sys
print(" ".join(sorted(e["function_v0"]["name"] for e in json.load(sys.stdin) if "function_v0" in e)))')"

if [ "$ACTUAL" != "$EXPECTED" ]; then
    echo "FAIL: contract spec functions differ from the allow-list" >&2
    echo "  expected: $EXPECTED" >&2
    echo "  actual:   $ACTUAL" >&2
    exit 1
fi
echo "OK: $WASM exposes only: $ACTUAL"
