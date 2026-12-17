import { workHistory } from './workHistory.js';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type ProxyOptions } from 'vite';

const edge = 'http://127.0.0.1:31800';
const relay = 'http://127.0.0.1:31910';
const relayRoute = /^\/api\/engineer\/relay\/v1\/routes\/[a-zA-Z0-9_-]{1,128}\/nodes\/[a-zA-Z0-9_-]{1,128}\/runtimes\/[a-zA-Z0-9_-]{1,128}$/;
const zcodeUiSource = path.resolve(import.meta.dirname, '../../vendor/zcode/packages/ui/src');

function loopbackProxy(target: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    bypass(request) {
      const host = request.headers.host;
      const origin = request.headers.origin;
      if (host !== '127.0.0.1:4173' && host !== 'localhost:4173') return false;
      if (request.headers['sec-fetch-site'] !== 'same-origin' ||
          (origin && origin !== `http://${host}`)) return false;
      if (target === edge) {
        request.headers.origin = edge;
        delete request.headers.referer;
      } else {
        // The web gateway accepts only local same-origin, proof-bound encrypted frames.
        const headers = request.headers;
        if (request.method !== 'POST' || origin !== `http://${host}` ||
            !relayRoute.test(request.url ?? '') || headers.cookie ||
            headers['content-type'] !== 'application/octet-stream' ||
            !headers.authorization?.startsWith('Bearer ') || !headers.dpop) return false;
        request.url = request.url!.slice('/api/engineer/relay'.length);
        request.headers = {
          authorization: headers.authorization,
          dpop: headers.dpop,
          'content-type': 'application/octet-stream',
          accept: 'application/x-ndjson',
          'content-length': headers['content-length'],
        };
      }
    },
    configure(proxy) {
      proxy.on('proxyRes', (response) => {
        const location = response.headers.location;
        if (target === edge && location && (
          location.startsWith(edge + '/api/code/v1/auth/callback?') ||
          location.startsWith(edge + '/api/plugins/v1/auth/callback?')
        )) {
          response.headers.location = location.slice(edge.length);
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    workHistory(path.join(zcodeUiSource, 'v4/ConversationTurnGroup.tsx')),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      { find: '@streamdown/mermaid', replacement: path.resolve(import.meta.dirname, 'src/PraxisMermaid.ts') },
      { find: /^@\/(SettingsPage|SidePaneTerminalPane|settings\/(AutomationEditView|PluginStorePage))\.js$/, replacement: path.resolve(import.meta.dirname, 'src/PraxisLazyPanels.tsx') },
      { find: '@/settings/SettingsPageParts.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisSettingsParts.tsx') },
      { find: '@/settings/usage-stats/AppUsagePanel.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisUsagePanel.tsx') },
      { find: '@/v4/SessionPane.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisSessionPane.tsx') },
      { find: '@/v4/ConversationTimeline.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisTimeline.tsx') },
      { find: '@/ModelTrajectoryPane.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisRunTimings.tsx') },
      { find: '@/Terminal.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisWorkspaceCapabilities.tsx') },
      { find: '@/settings/ModelProviderSection.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisWorkspaceCapabilities.tsx') },
      { find: '@/components/ai-elements/chat-loading.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisChatLoading.tsx') },
      { find: '@/v4/ConversationDraftEmptyState.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisWelcome.tsx') },
      { find: '@/hooks/useGlobalTaskList.js', replacement: path.resolve(import.meta.dirname, 'src/zcode/usePraxisTaskList.ts') },
      { find: '@/components/ui/ZCodeAboutLogo.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisLogo.tsx') },
      { find: '@/components/mobile-ui/ZCodeAppLogo.js', replacement: path.resolve(import.meta.dirname, 'src/PraxisLogo.tsx') },
      { find: '@/lib/productDocs.js', replacement: path.resolve(import.meta.dirname, 'src/productDocs.ts') },
      { find: '@', replacement: zcodeUiSource },
    ],
  },
  server: {
    strictPort: true,
    proxy: {
      '^/api/(auth/|code/v1/|console/|plugins/v1/auth/|plugins-management/v1/(catalog|packages/))': loopbackProxy(edge),
      '^/api/engineer/relay/': loopbackProxy(relay),
    },
  },
});
