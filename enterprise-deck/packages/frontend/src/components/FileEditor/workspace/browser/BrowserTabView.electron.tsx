import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { BROWSER_SESSION_PARTITION } from '@verdent/shared';

import { ipcService } from '../../../../services/IPCService';
import { logBrowserPanelClick, logBrowserPanelDisplay } from '../../../HomePage/logBrowser';
import {
  type BrowserTabViewHandle,
  type BrowserTabViewProps,
  type ElementContext,
  ensureProtocol,
  formatContextForChat,
} from './types';

const WEBVIEW_WEBPREFERENCES = 'contextIsolation=yes, nodeIntegration=no, nativeWindowOpen=yes';

export const BrowserTabView = forwardRef<BrowserTabViewHandle, BrowserTabViewProps>(
  ({ initialUrl, isActive, addToChatRef, onStateChange, projectId, managerSessionId }, ref) => {
    const webviewRef = useRef<Electron.WebviewTag | null>(null);
    const [isReady, setIsReady] = useState(false);
    const stateRef = useRef(onStateChange);
    stateRef.current = onStateChange;
    // Track whether the current URL is already registered with BrowserBridge,
    // so we don't double-register on transient dom-ready events (e.g. SPA
    // re-mounts triggering dom-ready without an actual webContents swap).
    const registeredKeyRef = useRef<string | null>(null);

    const updateNavState = useCallback(() => {
      const wv = webviewRef.current;
      if (!wv) return;
      try {
        stateRef.current({
          canGoBack: wv.canGoBack(),
          canGoForward: wv.canGoForward(),
        });
      } catch {
        // webview not ready
      }
    }, []);

    const setWebviewNode = useCallback(
      (node: Electron.WebviewTag | null) => {
        webviewRef.current = node;
        if (!node) return;

        node.allowpopups = true;
        node.setAttribute('allowpopups', '');
        node.webpreferences = WEBVIEW_WEBPREFERENCES;
        node.setAttribute('webpreferences', WEBVIEW_WEBPREFERENCES);
      },
      [],
    );

    useEffect(() => {
      const wv = webviewRef.current;
      if (!wv) return;

      const onDomReady = () => {
        setIsReady(true);
        stateRef.current({ isLoading: false });
        // Force light color-scheme on the embedded page so plain documents
        // (e.g. raw JSON / text responses without a stylesheet) stay readable
        // on the white webview background regardless of the host OS theme.
        wv.insertCSS(':root { color-scheme: light !important; }').catch(() => {});
        // Register tab with BrowserBridge so agent tools can find it.
        if (typeof projectId === 'number') {
          try {
            const wcId = wv.getWebContentsId();
            const url = wv.getURL?.() || initialUrl;
            const key = `${wcId}:${url}`;
            if (registeredKeyRef.current !== key) {
              registeredKeyRef.current = key;
              ipcService.browser
                .registerTab({ projectId, managerSessionId, url, webContentsId: wcId })
                .catch(() => {});
            }
          } catch {
            // webview not ready / ipc unavailable
          }
        }
      };

      const onNavigate = (e: Electron.DidNavigateEvent) => {
        stateRef.current({ currentUrl: e.url });
        updateNavState();
      };

      const onNavigateInPage = (e: Electron.DidNavigateInPageEvent) => {
        stateRef.current({ currentUrl: e.url });
        updateNavState();
      };

      const onTitleUpdate = (e: Electron.PageTitleUpdatedEvent) => {
        if (e.title && e.title !== 'about:blank') {
          stateRef.current({ title: e.title });
        }
      };

      const onFaviconUpdate = (e: Electron.PageFaviconUpdatedEvent) => {
        stateRef.current({ favicon: e.favicons?.[0] ?? null });
      };

      const onStartLoading = () => stateRef.current({ isLoading: true });
      const onStopLoading = () => {
        stateRef.current({ isLoading: false });
        updateNavState();
      };

      const onConsoleMessage = (e: Electron.ConsoleMessageEvent) => {
        if (e.message === '__verdent_inspect_panel_shown') {
          logBrowserPanelDisplay('pop_up');
        }
      };

      wv.addEventListener('dom-ready', onDomReady);
      wv.addEventListener('did-navigate', onNavigate);
      wv.addEventListener('did-navigate-in-page', onNavigateInPage);
      wv.addEventListener('page-title-updated', onTitleUpdate);
      wv.addEventListener('page-favicon-updated', onFaviconUpdate);
      wv.addEventListener('did-start-loading', onStartLoading);
      wv.addEventListener('did-stop-loading', onStopLoading);
      wv.addEventListener('console-message', onConsoleMessage);

      if (!wv.getAttribute('src')) {
        const url = ensureProtocol(initialUrl);
        wv.src = url;
        stateRef.current({ currentUrl: url, isLoading: url !== 'about:blank' });
      }

      return () => {
        wv.removeEventListener('dom-ready', onDomReady);
        wv.removeEventListener('did-navigate', onNavigate);
        wv.removeEventListener('did-navigate-in-page', onNavigateInPage);
        wv.removeEventListener('page-title-updated', onTitleUpdate);
        wv.removeEventListener('page-favicon-updated', onFaviconUpdate);
        wv.removeEventListener('did-start-loading', onStartLoading);
        wv.removeEventListener('did-stop-loading', onStopLoading);
        wv.removeEventListener('console-message', onConsoleMessage);
        // Unregister from BrowserBridge so stale tab ids don't linger.
        if (typeof projectId === 'number' && registeredKeyRef.current) {
          try {
            const wcId = wv.getWebContentsId();
            ipcService.browser
              .unregisterTab({ projectId, managerSessionId, webContentsId: wcId })
              .catch(() => {});
          } catch {
            // ignore
          }
          registeredKeyRef.current = null;
        }
      };
    }, [updateNavState, projectId, managerSessionId, initialUrl]);

    useImperativeHandle(
      ref,
      () => ({
        getWebContentsId: () => {
          try {
            return webviewRef.current?.getWebContentsId();
          } catch {
            return undefined;
          }
        },
        goBack: () => {
          if (isReady) webviewRef.current?.goBack();
        },
        goForward: () => {
          if (isReady) webviewRef.current?.goForward();
        },
        reload: () => {
          if (isReady) webviewRef.current?.reload();
        },
        openDevTools: () => {
          if (isReady) webviewRef.current?.openDevTools();
        },
        clearForPendingNavigation: () => {},
        loadUrl: (url: string) => {
          const wv = webviewRef.current;
          if (wv) {
            wv.src = url;
            stateRef.current({ currentUrl: url });
          }
        },
        startSelector: async (): Promise<ElementContext | null> => {
          const wv = webviewRef.current;
          if (!wv) return null;
          const wcId = wv.getWebContentsId();
          try {
            const ctx: ElementContext = await ipcService.browser.startElementInspect(wcId);
            if (ctx) {
              logBrowserPanelClick('add_to_chat');
            }
            if (ctx && addToChatRef.current) {
              const formatted = formatContextForChat(ctx);
              const userInput = ctx.userInput?.trim();
              const title = `<${ctx.tagName}>`;
              addToChatRef.current.insertElementMention({
                title,
                markdown: formatted,
                prefixText: userInput,
                screenshot: ctx.screenshot,
              });
            }
            return ctx ?? null;
          } catch {
            return null;
          }
        },
        cancelSelector: () => {
          const wv = webviewRef.current;
          if (!wv) return;
          ipcService.browser.cancelElementInspect(wv.getWebContentsId()).catch(() => {});
        },
      }),
      [isReady, addToChatRef],
    );

    return (
      <webview
        ref={setWebviewNode}
        allowpopups
        partition={BROWSER_SESSION_PARTITION}
        webpreferences={WEBVIEW_WEBPREFERENCES}
        className='absolute inset-0 w-full h-full'
        style={{
          display: isActive ? 'flex' : 'none',
          width: '100%',
          height: '100%',
          background: '#fff',
        }}
      />
    );
  },
);

BrowserTabView.displayName = 'BrowserTabView';
