#!/usr/bin/env node
import { readFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');

const files = execSync(`find "${root}" -type f \\( -name "*.ts" -o -name "*.tsx" \\) -not -name "*.d.ts"`, { encoding: 'utf-8' })
  .split('\n')
  .filter((l) => l && !l.includes('.bak.'));

const SPEC_RE = /(from\s+|import\s*\(\s*)(['"])((?:\.\.?\/)[^'"]+)(['"])/g;

let touched = 0;
let edited = 0;

function resolveSpec(fromFile, spec) {
  const dir = dirname(fromFile);
  const abs = resolve(dir, spec);
  for (const ext of ['.ts', '.tsx']) {
    if (existsSync(abs + ext)) return { kind: 'file', append: '.js' };
  }
  if (existsSync(abs) && statSync(abs).isDirectory()) {
    for (const ext of ['.ts', '.tsx']) {
      if (existsSync(resolve(abs, 'index' + ext))) return { kind: 'dir', append: '/index.js' };
    }
  }
  // Could be a .json or already-handled file
  if (existsSync(abs)) return null;
  return null;
}

for (const file of files) {
  const original = readFileSync(file, 'utf-8');
  let changed = false;
  const next = original.replace(SPEC_RE, (m, prefix, q1, spec, q2) => {
    if (/\.(js|mjs|cjs|json|css|svg|png|jpg|jpeg|gif)$/.test(spec)) return m;
    const r = resolveSpec(file, spec);
    if (!r) return m;
    changed = true;
    edited++;
    return `${prefix}${q1}${spec}${r.append}${q2}`;
  });
  if (changed) {
    writeFileSync(file, next);
    touched++;
  }
}

console.log(`[add-js-extensions] touched ${touched} files, rewrote ${edited} specifiers`);
