#!/usr/bin/env bash
set -euo pipefail

# B02: Stage a compatible compiled Praxis Code (`goose`) binary into Tauri's bundled
# resources directory so Desktop installers ship a ready-to-run local Code runtime.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
RES_DIR="$SCRIPT_DIR/../src-tauri/resources"
SRC_BIN="${1:-/Users/tiger/Projects/praxis-code/target/release/goose}"
if [ ! -f "$SRC_BIN" ] && [ -f "/Users/tiger/Projects/praxis-code/target/debug/goose" ]; then
  SRC_BIN="/Users/tiger/Projects/praxis-code/target/debug/goose"
fi
if [ ! -f "$SRC_BIN" ]; then
  echo "error: compiled praxis-code/goose binary not found at $SRC_BIN" >&2
  exit 1
fi

mkdir -p "$RES_DIR"
DEST="$RES_DIR/praxis-code"
cp "$SRC_BIN" "$DEST"
chmod 0755 "$DEST"
shasum -a 256 "$DEST" | awk '{print $1}' > "$RES_DIR/praxis-code.sha256"
echo "Bundled $DEST ($(wc -c < "$DEST" | tr -d ' ') bytes, sha256=$(cat "$RES_DIR/praxis-code.sha256"))"
