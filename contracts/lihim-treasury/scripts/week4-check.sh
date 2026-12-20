#!/usr/bin/env bash
# Week 4 Testnet check (LIH-20, LIH-22): one complete cycle and one cancelled
# proposal, using only the lihim-treasury CLI. Not run by CI; run it by hand.
# Takes about seven minutes, most of it waiting for windows and the delay.
#
#   npm ci && npm run build -w @lihim/treasury      # repo root, once
#   ./contracts/lihim-treasury/scripts/week4-check.sh
#
# Makes funded Testnet identities d4-alice, d4-bob, d4-carol (the members) and
# d4-payee if they are missing. Test XLM only. Prints every command and its
# output. Results are written up in ../WEEK4-CHECK.md.
set -euo pipefail

cd "$(dirname "$0")/../../.."
lihim() {
    echo "\$ lihim-treasury $*"
    node packages/treasury/dist/cli.js "$@"
    echo
}
# The CLI must refuse the call, with this text in its message.
refused() {
    local text="$1" out
    shift
    echo "\$ lihim-treasury $*"
    if out="$(node packages/treasury/dist/cli.js "$@" 2>&1)"; then fail "accepted: $*"; fi
    echo "$out"
    [[ "$out" == *"$text"* ]] || fail "expected a refusal with: $text"
    echo "PASS  refused"
    echo
}
fail() {
    echo "FAIL  $1" >&2
    exit 1
}
expect() {
    [ "$2" = "$3" ] || fail "$1: expected $3, got $2"
    echo "PASS  $1: $2"
}
phase() { node packages/treasury/dist/cli.js status --proposal "$1" | sed -n 's/^Status: *//p'; }
treasury_balance() { node packages/treasury/dist/cli.js status | sed -n 's/^Balance: *//p'; }
payee_balance() {
    curl -fsS "https://horizon-testnet.stellar.org/accounts/$PAYEE" |
        python3 -I -c 'import json, sys; print(next(b["balance"] for b in json.load(sys.stdin)["balances"] if b["asset_type"] == "native"))'
}
wait_for() {
    echo "... waiting for proposal $1 to be $2"
    for _ in $(seq 120); do
        [ "$(phase "$1")" != "$2" ] || { echo; return; }
        sleep 5
    done
    fail "proposal $1 is $(phase "$1"), not $2"
}

for name in alice bob carol payee; do
    stellar keys address "d4-$name" >/dev/null 2>&1 || stellar keys generate "d4-$name" --network testnet --fund
done
MEMBERS="$(stellar keys address d4-alice),$(stellar keys address d4-bob),$(stellar keys address d4-carol)"
PAYEE="$(stellar keys address d4-payee)"
PAYEE_BEFORE="$(payee_balance)"
echo "members: $MEMBERS"
echo "payee:   $PAYEE, holding $PAYEE_BEFORE XLM"
echo

CREATED="$(lihim create --members "$MEMBERS" --threshold 2 --cancel-quorum 2 --cap 10 --period 1d \
    --voting 3m --reveal 3m --delay 2m --expiry 1h --identity d4-alice)"
echo "$CREATED"
echo
LIHIM_TREASURY="$(sed -n 's/^Created treasury //p' <<<"$CREATED")"
export LIHIM_TREASURY

lihim deposit --amount 20 --identity d4-alice
lihim propose --to "$PAYEE" --amount 5 --memo "Venue deposit" --identity d4-alice
lihim propose --to "$PAYEE" --amount 3 --memo "Unplanned purchase" --identity d4-alice

lihim commit --proposal 1 --approve --identity d4-alice
lihim commit --proposal 1 --approve --identity d4-bob
lihim commit --proposal 1 --reject --identity d4-carol
lihim commit --proposal 2 --approve --identity d4-alice
lihim commit --proposal 2 --approve --identity d4-bob
refused "cannot be revealed yet" reveal --proposal 1 --identity d4-alice
lihim status --proposal 1

wait_for 2 Revealing
lihim reveal --proposal 1 --identity d4-alice
lihim reveal --proposal 1 --identity d4-carol
lihim reveal --proposal 1 --identity d4-bob
lihim reveal --proposal 2 --identity d4-alice
lihim reveal --proposal 2 --identity d4-bob

refused "still in its execution delay" execute --proposal 1 --identity d4-carol
lihim cancel --proposal 2 --identity d4-bob
lihim cancel --proposal 2 --identity d4-carol
expect "proposal 2" "$(phase 2)" Cancelled

wait_for 1 Executable
lihim execute --proposal 1 --identity d4-carol
refused "can never be executed" execute --proposal 2 --identity d4-carol

lihim status
lihim status --proposal 2
expect "proposal 1" "$(phase 1)" Executed
expect "proposal 2" "$(phase 2)" Cancelled
expect "treasury balance, 20 deposited and 5 paid" "$(treasury_balance)" "15 XLM"
expect "payee received exactly 5 XLM" \
    "$(python3 -I -c 'import sys; from decimal import Decimal as D; print(D(sys.argv[1]) - D(sys.argv[2]))' "$(payee_balance)" "$PAYEE_BEFORE")" 5.0000000
echo "All checks passed."
