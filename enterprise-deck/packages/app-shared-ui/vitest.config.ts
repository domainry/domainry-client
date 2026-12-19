import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: __dirname,
  plugins: [
    react({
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
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
