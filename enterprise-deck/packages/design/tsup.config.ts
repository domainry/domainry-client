import { promises as fs } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'tsup';

// Inline esbuild plugin: compile .less imports to CSS so tsup emits a sibling
// CSS bundle next to the JS entry. Without this, .less imports would be
// dropped, leaving components like ShinyText / LoadingText / MermaidViewer
// without their critical positioning / animation styles at runtime.
function lessLoaderPlugin() {
  return {
    name: 'less-loader',
    setup(build: any) {
      build.onLoad({ filter: /\.less$/ }, async (args: any) => {
        const source = await fs.readFile(args.path, 'utf8');
        const less = (await import('less')).default;
        const result = await less.render(source, {
          filename: args.path,
          paths: [path.dirname(args.path)],
        });
        return {
          contents: result.css,
          loader: 'css',
          resolveDir: path.dirname(args.path),
        };
      });
    },
  };
}

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'icons/index': 'src/icons/index.ts',
    'v2/index': 'src/v2/index.ts',
  },
  format: ['esm'],
  dts: true,
  splitting: true,
  sourcemap: true,
  clean: true,
  target: 'es2020',
  external: [
    'mermaid',
    'svg-pan-zoom',
  ],
  loader: {
    '.webp': 'dataurl',
  },
  esbuildPlugins: [lessLoaderPlugin()],
});
