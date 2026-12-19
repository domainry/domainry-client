import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const dir = dirname(createRequire(import.meta.url).resolve('typescript'));
const libs = {};
function include(name) {
  if (Object.hasOwn(libs, name)) return;
  const content = readFileSync(join(dir, name), 'utf8');
  libs[name] = content;
  for (const [, ref] of content.matchAll(/<reference lib="([\w.]+)"/g))
    include('lib.' + ref.toLowerCase() + '.d.ts');
}
include('lib.es2024.full.d.ts');
await build({
  entryPoints: ['src/enterprise/languageWorker.ts'],
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'safari17',
  outfile: join(process.argv[2], 'deck-language.js'),
  banner: { js: 'const standardLibraries = ' + JSON.stringify(libs) + ';' },
});
