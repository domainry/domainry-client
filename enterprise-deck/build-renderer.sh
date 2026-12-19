#!/bin/sh
# Verdent Enterprise renderer only. Keep the upstream components intact.
set -eu
cd "$(dirname "$0")"
pnpm install --ignore-scripts --frozen-lockfile
pnpm --filter frontend generate:icons
pnpm --filter @verdent/design build
pnpm --filter @verdent/markdown build
# Shared only imports the agent application for types. The renderer does not ship it.
pnpm --filter @verdent/shared exec tsc --noCheck -p tsconfig.json
NODE_OPTIONS=--max-old-space-size=8192 pnpm --filter frontend exec vite build --outDir ../../out --emptyOutDir
