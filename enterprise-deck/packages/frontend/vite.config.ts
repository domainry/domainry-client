import { lingui } from '@lingui/vite-plugin';
import react from '@vitejs/plugin-react-swc';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT_FILE = path.resolve(__dirname, '../../.vite-port');

function getGitBranch() {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

const isCdnBuild = process.env.BUILD_TARGET === 'cdn';

export default defineConfig(({ command }) => ({
  // Drop debugger (and, for CDN builds, console.*) statements. CDN builds
  // are the production end-user web bundle — console noise is dead weight
  // and Sentry already captures real errors. Desktop / dev-server builds
  // keep `console.*` so local troubleshooting still works.
  esbuild: {
    drop:
      command === 'build' ? (isCdnBuild ? ['debugger', 'console'] : ['debugger']) : [],
    legalComments: 'none',
  },
  define: {
    __DEV_BRANCH__:
      process.env.NODE_ENV === 'development' ? JSON.stringify(getGitBranch()) : JSON.stringify('main'),
    __WEB_MODE__: JSON.stringify(false),
  },
  plugins: [
    react({
      tsDecorators: true,
      plugins: [
        [
          '@lingui/swc-plugin',
          {
            // Keep message field in production builds to enable fallback to original text
            // when translations are missing. Without this, users see hash IDs like "dVXI6k".
            // See: https://lingui.dev/ref/swc-plugin#strip-non-essential-fields
            stripNonEssentialFields: false,
          },
        ],
      ],
    }),
    lingui({
      configPath: '../../lingui.config.js',
    }),
    process.env.ANALYZE === '1' && visualizer({
      open: false,
      filename: 'dist/stats.html',
      gzipSize: true,
      brotliSize: true,
      template: 'treemap',
    }),
    {
      name: 'write-port-file',
      configureServer(server) {
        server.httpServer?.once('listening', () => {
          const address = server.httpServer?.address();
          if (address && typeof address === 'object') {
            fs.writeFileSync(PORT_FILE, String(address.port), 'utf-8');
            console.log(`[vite] Dev server port ${address.port} written to ${PORT_FILE}`);
          }
        });
      },
    },
  ],
  resolve: {
    alias: [
      {find: '@verdent/core', replacement: path.resolve(__dirname, '../core/src')},
      {
        find: /^@univerjs\/core\/lib\/facade$/,
        replacement: path.resolve(
          __dirname,
          './node_modules/@univerjs/core/lib/es/facade.js',
        ),
      },
      {
        find: /^@univerjs\/core$/,
        replacement: path.resolve(
          __dirname,
          './node_modules/@univerjs/core/lib/es/index.js',
        ),
      },
      {
        find: /^@univerjs\/themes$/,
        replacement: path.resolve(
          __dirname,
          '../app-shared-ui/node_modules/@univerjs/themes/lib/es/index.js',
        ),
      },
      { find: '@', replacement: path.resolve(__dirname, './src') },
      { find: 'jszip', replacement: 'jszip/dist/jszip.min.js' },
    ],
  },
  server: {
    allowedHosts: true,
    port: 4521,
  },
  base: './',
  build: {
    outDir: '../main/dist/frontend',
    // Ensure assets are copied and paths are relative
    assetsDir: 'assets',
    // Copy public files to dist
    copyPublicDir: true,
    sourcemap: process.env.ANALYZE === '1' ? 'hidden' : false,
    // Skip gzip-size reporting in CI; it can add 30~60s on large bundles
    // and has no effect on the produced artifacts.
    reportCompressedSize: false,
    // Chunk size warnings
    chunkSizeWarningLimit: 1000,
    target: 'chrome106',
    // CDN production bundles are downloaded by every end user — pay terser's
    // 2~3x build cost for ~5~10% smaller payload. Desktop / dev-server builds
    // stick with esbuild for fast iteration.
    minify: isCdnBuild ? 'terser' : 'esbuild',
    cssMinify: 'esbuild',
    ...(isCdnBuild
      ? {
          terserOptions: {
            compress: {
              passes: 2,
              ecma: 2020,
            },
            format: {
              comments: false,
            },
          },
        }
      : {}),
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
      output: {
        // Split large third-party vendors into separate chunks so the first-
        // paint bundle stays small. Only heavy, *self-contained* libraries
        // are split — libraries that synchronously touch `React.*` at module
        // top level (react-dnd, @dnd-kit, @emotion, framer-motion, mobx-react,
        // etc.) are intentionally left in the main chunk, because Rollup's
        // CJS→ESM interop can produce a namespace binding where
        // `React.createContext` ends up undefined when the consumer chunk
        // executes before React's namespace is materialized. This manifests
        // only in production builds (Vite dev uses native ESM and skips
        // manualChunks), which is why local dev looks fine but dev/prod
        // deploys white-screen with:
        //   "Cannot read properties of undefined (reading 'createContext')".
        //
        // Constraints:
        // - Workspace packages (`@verdent/*`) stay in app chunks.
        // - Split targets are well-isolated libs whose module-init does NOT
        //   call `React.createContext` / `useContext` / `forwardRef` at the
        //   top level.
        // - Keep chunks coarse to avoid many tiny HTTP roundtrips.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/@verdent/')) return undefined;
          if (id.includes('/@univerjs/') || id.includes('/rxjs/')) return 'vendor-univer';
          if (
            id.includes('/exceljs/') ||
            id.includes('/xlsx/') ||
            id.includes('/jszip/') ||
            id.includes('/fflate/')
          ) {
            return 'vendor-xlsx';
          }

          // Monaco + syntax highlighting stack. Self-contained, lazy-loaded
          // when the code editor mounts.
          if (
            id.includes('/monaco-editor/') ||
            id.includes('/@monaco-editor/') ||
            id.includes('/@shikijs/') ||
            id.includes('/shiki/') ||
            id.includes('/refractor/') ||
            id.includes('/lowlight/')
          ) {
            return 'vendor-monaco';
          }

          // Terminal stack. Self-contained.
          if (id.includes('/@xterm/')) return 'vendor-xterm';

          // Tiptap editor core + its markdown bridge. @tiptap/react touches
          // React via hooks at render time (safe — not at module top level).
          if (id.includes('/@tiptap/') || id.includes('/tiptap-markdown/')) {
            return 'vendor-tiptap';
          }

          // Markdown / mermaid pipeline. Pure data transforms, no top-level
          // React usage.
          if (
            id.includes('/react-markdown/') ||
            id.includes('/remark-') ||
            id.includes('/hast-util-to-jsx-runtime/') ||
            id.includes('/mermaid/')
          ) {
            return 'vendor-markdown';
          }

          // Flow-diagram stack. @xyflow/react uses React via hooks, safe.
          if (id.includes('/@xyflow/') || id.includes('/dagre/') || id.includes('/svg-pan-zoom/')) {
            return 'vendor-flow';
          }

          // File-preview libs. No React usage.
          if (
            id.includes('/docx-preview/') ||
            id.includes('/@aiden0z/pptx-renderer/') ||
            id.includes('/read-excel-file/') ||
            id.includes('/browser-image-compression/')
          ) {
            return 'vendor-file';
          }

          // Everything else (react, react-dom, mobx, @dnd-kit, react-dnd,
          // @emotion, framer-motion, lucide-react, @heroicons, allotment,
          // overlayscrollbars, tippy, scheduler, ...) stays in the main app
          // chunk on purpose — see comment block above.
          return undefined;
        },
      },
    },
  },
}));
