/**
 * Frontend Vitest configuration for jsdom-based tests.
 */
import react from '@vitejs/plugin-react-swc';
import { createRequire } from 'module';
import path from 'path';
import { defineConfig } from 'vitest/config';

const requireFromHere = createRequire(import.meta.url);
// monaco-editor only exposes a `module` field, no `main`/`exports`. vitest's
// default mainFields can't resolve it in jsdom, so resolve the ESM entry
// explicitly (the path is stable across pnpm versions via require.resolve).
const monacoEsmEntry = requireFromHere.resolve(
  'monaco-editor/esm/vs/editor/editor.api.js',
);

export default defineConfig({
  define: {
    __WEB_MODE__: 'false',
  },
  plugins: [
    react({
      // Keep in sync with vite.config.ts: source files use class decorators
      // (e.g. @Injectable in src/models/theme/index.ts), which swc rejects
      // as a syntax error unless decorator parsing is enabled.
      tsDecorators: true,
      plugins: [
        [
          '@lingui/swc-plugin',
          {
            stripNonEssentialFields: false,
          },
        ],
      ],
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    passWithNoTests: true, // Don't fail if no test files found
    setupFiles: ['./src/test/setup.ts'],
    // TODO(hotfix/plugin-auth-2): two specs still excluded:
    //   - ManagerSessionModel.test.ts: `@verdent/shared/utils` cannot be
    //     resolved by vite in this environment (needs `resolve.conditions`
    //     adjustment or aliasing `@verdent/shared/*` to its `src/`).
    //   - ManagerEmbeddedSessionPane.test.tsx: pulls in MonacoDiffViewer
    //     whose `monaco-editor/esm/.../editor.worker?worker` import cannot
    //     be resolved by vitest. Needs proper monaco mock in setup.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'src/models/ManagerSessionModel.test.ts',
      'src/components/HomePage/ManagerEmbeddedSessionPane.test.tsx',
    ],
  },
  resolve: {
    alias: {
      '@verdent/core': path.resolve(__dirname, '../core/src'),
      '@': path.resolve(__dirname, './src'),
      // monaco-editor only exposes a `module` field, no `main`/`exports`.
      // vitest's default mainFields can't resolve it in jsdom; point to the
      // ESM entry explicitly so any spec touching the editor at least loads.
      'monaco-editor': monacoEsmEntry,
      // @verdent/shared exports point to dist/ which may not exist in dev.
      // Map subpath exports to their source equivalents so vitest can resolve them.
      '@verdent/shared/functions': path.resolve(__dirname, '../../packages/shared/src/functions/index.ts'),
      '@verdent/shared/utils/logger': path.resolve(__dirname, '../shared/src/utils/logger.ts'),
      '@verdent/shared/utils': path.resolve(__dirname, '../../packages/shared/src/utils/index.ts'),
      '@verdent/shared/constants': path.resolve(__dirname, '../../packages/shared/src/constants/index.ts'),
      '@verdent/shared/config/verdentServiceConfig': path.resolve(
        __dirname,
        '../../packages/shared/src/config/verdentServiceConfig.ts',
      ),
      '@verdent/shared/agent/ts-agent-input-conversion': path.resolve(__dirname, '../../packages/shared/src/Services/Agent/tsAgentInputConversion.ts'),
      '@verdent/shared/types/git': path.resolve(__dirname, '../../packages/shared/src/types/git.ts'),
      '@verdent/shared/utils/binaryDetection': path.resolve(__dirname, '../../packages/shared/src/utils/binaryDetection.ts'),
      '@verdent/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
});
