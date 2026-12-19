#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PRAXIS_DECK_WIRE_TEST="$PWD/deck-relay-wire.mjs"
exec sh ../../../../praxis-sdk/scripts/test-member-relay.sh
