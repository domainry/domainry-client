#!/bin/sh
set -eu
cd "$(dirname "$0")"
deck=../../enterprise-deck
if [ ! -f "$deck/out/index.html" ] || [ "$deck/build-renderer.sh" -nt "$deck/out/index.html" ] || [ -n "$(find "$deck/packages" -name node_modules -prune -o -name dist -prune -o -type f -newer "$deck/out/index.html" -print -quit)" ]; then
  sh "$deck/build-renderer.sh"
fi
# Publish only after both the renderer and host have built successfully.
stage=$(mktemp -d ./deck-build.XXXXXX)
trap 'rm -rf "$stage"' EXIT
out=$stage/next
mkdir "$out"
cp -R "$deck/out/." "$out"/
node build-language-worker.mjs "$out"
./node_modules/.bin/esbuild src/enterprise/host.ts --bundle --format=iife --define:import.meta.env.DEV=false --jsx=automatic --target=safari17 --define:process.env.NODE_ENV='"production"' --outfile="$out"/host.js
node --input-type=module - "$out" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
const file=process.argv[2]+'/index.html';
writeFileSync(file,readFileSync(file,'utf8').replace('<script type="module"', '<script src="./host.js"></script>\n  <script type="module"'));
JS
if [ -e dist ]; then mv dist "$stage/previous"; fi
if ! mv "$out" dist; then
  if [ -d "$stage/previous" ]; then mv "$stage/previous" dist; fi
  exit 1
fi
