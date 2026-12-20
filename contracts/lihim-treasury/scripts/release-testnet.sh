#!/usr/bin/env bash
# Publish the LihimTreasury release wasm to the Stellar Registry on Testnet and
# deploy an instance from it, checking both against the local build. Not run by
# CI; run it by hand. Running it again skips whatever is already done.
#
#   DRY_RUN=yes MEMBERS=G...,G... ./scripts/release-testnet.sh   # sends nothing
#   MEMBERS=G...,G...,C... ./scripts/release-testnet.sh
#
# SOURCE is a funded `stellar keys` identity. It pays the fees and becomes the
# author of the Registry name, so later versions must come from it too.
# MEMBERS is 2 to 20 comma-separated addresses; without it nothing is deployed,
# and an instance that already exists is only checked. Anyone can run that check.
# Needs: cargo install --locked stellar-registry-cli --version 0.3.3
# The wasm records the compiler and CLI that built it, so its hash is only
# reproducible with the same ones: Rust 1.96.0 and Stellar CLI 27.0.0.
set -euo pipefail

cd "$(dirname "$0")/.."
NETWORK=testnet
SOURCE="${SOURCE:-lihim-deployer}"
MEMBERS="${MEMBERS:-}"
DRY_RUN="${DRY_RUN:-no}"
# The Registry's main list needs its manager's signature; "unverified/" is open.
NAME=unverified/lihim-treasury
VERSION=0.1.0
WASM=target/wasm32v1-none/release/lihim_treasury.wasm

fail() {
    echo "FAIL: $1" >&2
    exit 1
}
sha() { shasum -a 256 "$1" | cut -d' ' -f1; }
published_hash() { stellar registry fetch-hash "$NAME" --version "$VERSION" --network "$NETWORK"; }
deployed_id() { stellar registry fetch-contract-id "$NAME" --network "$NETWORK"; }

command -v stellar-registry >/dev/null || fail "stellar-registry is not on PATH (see the top of this script)"
[ -z "$MEMBERS" ] || [[ "$MEMBERS" == *,* ]] || fail "MEMBERS needs at least 2 comma-separated addresses"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

stellar contract build --package lihim-treasury --locked
./scripts/check-spec.sh "$WASM"
HASH="$(sha "$WASM")"
echo "sha256: $HASH"

if [ -n "$MEMBERS" ]; then
    # 2 approvals pay, 2 cancel votes stop. 100 test XLM (in stroops) per day.
    # Short windows, in seconds, so a reviewer can run a full cycle in about 15 minutes.
    CONFIG='{
        "token": "'"$(stellar contract id asset --asset native --network "$NETWORK")"'",
        "threshold": 2, "cancel_quorum": 2,
        "spend_cap": "1000000000", "spend_period": 86400,
        "voting_window": 300, "reveal_window": 300,
        "execution_delay": 300, "expiry": 3600
    }'
    CONSTRUCTOR=(--members "[\"${MEMBERS//,/\",\"}\"]" --config "$CONFIG")

    # Try the constructor before anything is sent: a version cannot be unpublished.
    stellar contract deploy --wasm "$WASM" --source-account "$SOURCE" --network "$NETWORK" \
        --build-only -- "${CONSTRUCTOR[@]}" >"$TMP/deploy.xdr"
    if stellar contract fetch --wasm-hash "$HASH" --network "$NETWORK" -o "$TMP/uploaded.wasm" 2>/dev/null; then
        stellar tx simulate --source-account "$SOURCE" --network "$NETWORK" <"$TMP/deploy.xdr" >/dev/null ||
            fail "the treasury constructor refuses these members or settings"
        echo "OK: constructor arguments pass a simulated deploy"
    else
        echo "Constructor arguments parse; not simulated, because this wasm is not on Testnet yet"
    fi
fi

# A failed lookup can also be a network error. Publishing is still safe then:
# the Registry refuses a version, or a wasm, that it already has.
if ! published_hash >/dev/null 2>&1; then
    DRY=()
    [ "$DRY_RUN" != "yes" ] || DRY=(--dry-run)
    # The CLI prints the whole wasm as hex; cut keeps the output readable.
    stellar registry publish --wasm "$WASM" --wasm-name "$NAME" --binver "$VERSION" \
        --source-account "$SOURCE" --network "$NETWORK" ${DRY[@]+"${DRY[@]}"} 2>&1 | cut -c1-300
    if [ "$DRY_RUN" = "yes" ]; then
        echo "Dry run: $NAME $VERSION is not published yet; stopping here"
        exit 0
    fi
fi
PUBLISHED="$(published_hash)"
[ "$PUBLISHED" = "$HASH" ] || fail "the Registry has $PUBLISHED for $NAME $VERSION, the local build is $HASH; build with Rust 1.96.0 and Stellar CLI 27.0.0"
echo "OK: the Registry's hash for $NAME $VERSION equals the local build"

if ! deployed_id >/dev/null 2>&1; then
    if [ -z "$MEMBERS" ]; then
        echo "MEMBERS is not set; nothing deployed"
        exit 0
    fi
    if [ "$DRY_RUN" = "yes" ]; then
        echo "Dry run: $NAME has no instance yet; stopping here"
        exit 0
    fi
    stellar registry deploy --contract-name "$NAME" --wasm-name "$NAME" --version "$VERSION" \
        --source-account "$SOURCE" --network "$NETWORK" -- "${CONSTRUCTOR[@]}"
fi
ID="$(deployed_id)"

# Anyone can take a free name in "unverified/", so check that this one is ours.
OWNER="$(stellar contract invoke --id "$(stellar registry fetch-contract-id unverified --network "$NETWORK")" \
    --source-account "$SOURCE" --network "$NETWORK" --send=no \
    -- fetch_contract_owner --contract_name "${NAME#*/}" | tr -d '"')"
[ -z "$MEMBERS" ] || [ "$OWNER" = "$(stellar keys address "$SOURCE")" ] ||
    fail "$NAME ($ID) belongs to $OWNER, not to $SOURCE"

stellar contract fetch --id "$ID" --network "$NETWORK" -o "$TMP/deployed.wasm"
DEPLOYED="$(sha "$TMP/deployed.wasm")"
[ "$DEPLOYED" = "$PUBLISHED" ] || fail "$ID runs $DEPLOYED, the Registry has $PUBLISHED"
./scripts/check-spec.sh "$TMP/deployed.wasm"

cat <<RELEASE

Name:     $NAME
Version:  $VERSION
Hash:     $HASH
Contract: $ID
Owner:    $OWNER
Registry: https://testnet.rgstry.xyz/wasms/$NAME
          https://testnet.rgstry.xyz/contracts/$NAME
RELEASE
