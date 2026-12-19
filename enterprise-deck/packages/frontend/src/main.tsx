import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import '@xyflow/react/dist/style.css';
import 'allotment/dist/style.css';
import { configure } from 'mobx';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import ReactDOM from 'react-dom/client';

import { Button, Modal } from '@verdent/design/v2';
import '@verdent/design/styles.css';
import '@verdent/design/v2/styles.css';
import { ServiceProvider, setGlobalStoreFactory } from '@verdent/service-store-sdk';
import { mobxAdapter } from './adapters/mobx-adapter';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { startManagerStartupPaintTelemetry } from './components/HomePage/managerStartupTelemetry';
import { ThemeProvider } from './components/ThemeContext';
import { installToastTelemetryReporter } from './components/Toast/installToastTelemetryReporter';
import { GPUProvider } from './contexts/gpu';
import { ProductCapabilitiesProvider } from './contexts/ProductCapabilitiesContext';
import './index.css';
import { initializeDesktopSentry } from './services/desktopSentry';
import { ipcService } from './services/IPCService';
import { resolveProductCapabilities } from '@verdent/core/types/productCapabilities';

import { initLocale } from './services/i18n/locales';
import { startRendererEventLoopMonitor } from './services/performanceProfiles/rendererEventLoopMonitor';
import './styles/allotment.css';
import './styles/code-theme.less';
import { initConsoleInterceptor } from './utils/consoleInterceptor';
// Side-effect import: ViewportStore constructor stamps `data-viewport` / `data-touch`
// on <html> and starts the resize listener before App renders.
import './utils/viewport';
import './variables.css';

// Use the enterprise renderer's existing confirmation dialog for desktop IPC.
Object.assign(window, {
  async verdentDialog({ title, message, detail, buttons, cancelId }: {
    title?: string;
    message: string;
    detail?: string;
    buttons: string[];
    cancelId: number;
  }) {
    // A backdrop click, Escape, or application teardown must always cancel.
    let response = cancelId;
    const choices = buttons.map((label, index) => ({ label, index })).reverse();
    const dialog = Modal.confirm({
      title: title || message,
      description: (
        <span className='whitespace-pre-wrap break-all'>
          {[title && title !== message ? message : '', detail].filter(Boolean).join('\n')}
        </span>
      ),
      footerContent: (
        <div className='flex w-full flex-wrap justify-end gap-2'>
          {choices.map(({ label, index }) => (
            <Button
              key={index}
              size={32}
              variant={index === 0 ? 'primary' : 'secondary'}
              autoFocus={index === cancelId}
              onPress={() => {
                response = index;
                dialog.destroy();
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      ),
    });
    await dialog;
    return { response };
  },
  verdentConfirm: (options: { title: string; description: string; confirmText: string; cancelText: string }) =>
    Modal.confirm({
      ...options,
      description: (
        <span style={{ display: 'block', maxHeight: '40vh', overflowY: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {options.description}
        </span>
      ),
    }),
});

// 初始化 console.error 拦截器，自动将所有 console.error 落盘到本地日志
initConsoleInterceptor();
installToastTelemetryReporter();
startManagerStartupPaintTelemetry();
startRendererEventLoopMonitor();

// 配置全局 MobX store adapter
setGlobalStoreFactory(mobxAdapter);

// 配置 MobX
configure({ enforceActions: 'never' });

// 初始化 i18n 并渲染应用
(async () => {
  const productCapabilities = await ipcService.client
    .getProductCapabilities()
    .catch(error => {
      console.error('[ProductCapabilities] Failed to load capabilities:', error);
      return resolveProductCapabilities('enterprise');
    });
  await initializeDesktopSentry(productCapabilities.remoteErrorReporting);
  await initLocale();

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <I18nProvider i18n={i18n}>
      <ErrorBoundary scope='root'>
        <DndProvider backend={HTML5Backend}>
          <ThemeProvider>
            <GPUProvider>
              <ProductCapabilitiesProvider capabilities={productCapabilities}>
                <ServiceProvider>
                  <App />
                </ServiceProvider>
              </ProductCapabilitiesProvider>
            </GPUProvider>
          </ThemeProvider>
        </DndProvider>
      </ErrorBoundary>
    </I18nProvider>,
  );
})();
