/**
 * BrowserEditorPane - Embedded browser viewer component with multi-tab support.
 * Each tab owns its own embedded view (electron `<webview>` / web `<iframe>`)
 * so switching tabs does not reload pages.
 *
 * Per-mode capabilities (back/forward, devtools, element selector, navigation
 * events) are gated by `browserCapabilities`. See `./browser/` for impls.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import {
  BrowserAddressBar,
  BrowserContentFrame,
  BrowserToolbar,
  BrowserViewportSwitcher,
  BrowserToolbarIconButton as SharedBrowserToolbarIconButton,
} from '@verdent/app-shared-ui';
import { Tooltip } from '@verdent/design';
import {
  AheadIcon,
  BackIcon,
  ClosureIcon,
  Website3Icon,
  IncreaseIcon,
  JumpIcon,
  MoreIcon,
  RefreshIcon,
  SelectModeIcon,
  TerminalIcon,
} from '@verdent/design/icons';
import { Button, IconButton, Modal, Popover, PopoverTrigger } from '@verdent/design/v2';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { BrowserEditorInput } from '../../../services/editor/BrowserEditorInput';
import {
  type BrowserAddressBarMode,
  type BrowserHistoryEntry,
  clearBrowserHistory,
  getBrowserHistory,
  getBrowserState,
  getBrowserViewport,
  getLastExternalNonce,
  makeBrowserScopeKey,
  recordBrowserHistory,
  removeBrowserHistoryEntry,
  setBrowserState,
  setBrowserViewport,
  setLastExternalNonce,
} from '../../../services/editor/BrowserEditorStore';
import { recordBrowserPreviewIntent } from '../../../services/editor/BrowserPreviewIntentStore';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { ipcService } from '../../../services/IPCService';

import { useAddToChatOptional } from '../../AddToChat';
import { logBrowserPanelClick } from '../../HomePage/logBrowser';
import { HorizontalScroll } from '../../HorizontalScroll';
import { toastController } from '../../Toast';
import { MenuItem, MenuPopoverContent } from '../../common/PopoverMenu';
import { SplitPanel, SplitPanelView } from '../../SplitPanel';
import { BrowserFavicon } from './BrowserFavicon';
import { BrowserDataImportModal } from './BrowserDataImportModal';
import { BrowserHistoryView } from './BrowserHistoryView';
import {
  type BrowserPreviewTarget,
  BrowserPreviewTargetMenu,
} from './BrowserPreviewTargetMenu';
import {
  type AddToChatHandle,
  BrowserTabView,
  type BrowserTabViewHandle,
  browserCapabilities,
  DEFAULT_BROWSER_TAB_TITLE,
  DEVICE_VIEWPORTS,
  type DeviceViewport,
  ensureProtocol,
  type TabState,
} from './browser/desktop';
import { getRouteDetectorScript, ROUTE_DETECT_MSG_TYPE, type RouteDetectMessage } from './routeDetector';
import { useBrowserPreviewTargets } from './useBrowserPreviewTargets';

/**
 * If the user types or pastes a `file:///abs/path` URL while the active project
 * is an SSH remote project, rewrite it to the remote tRPC `/static-proxy-page`
 * route so the embedded webview can fetch the file through the existing tunnel.
 * Local desktop / web modes fall through with the original URL.
 */

/** Route entry for multi-page preview navigation dropdown. */
export interface PreviewRoute {
  path: string;
  label: string;
}

export interface BrowserEditorPaneProps {
  input: BrowserEditorInput;
  tabState?: IEditorTabState;
  editorGroup?: EditorGroup;
  /** Close the host browser surface after its final tab is closed. */
  onClose?: () => void;
  /** When set, opens this URL in a new browser tab. */
  externalUrl?: string;
  /** Reuse a source document tab without reloading the same page. */
  externalResourceKey?: string;
  /** Monotonic nonce to force re-opening the same URL. */
  externalNonce?: number;
  /** Agent-provided routes for multi-page preview navigation. */
  externalRoutes?: PreviewRoute[];
  /** Optional surface-owned replacement for the URL bar. Web/Cloud uses this for route navigation. */
  routeUrlBar?: (props: {
    routes: PreviewRoute[];
    currentPathname: string;
    onSelect: (path: string) => void;
    refreshAction: ReactNode;
  }) => ReactNode;
  /** Hide the tab strip for hosts that only support one iframe preview. */
  hideTabBar?: boolean;
  /** Show manager-scoped preview intents when hovering the add-tab button. */
  showPreviewTargetMenu?: boolean;
  /** Keep the URL-input address bar even when preview routes are available. */
  hideRouteSelector?: boolean;
  /** Hide the external browser action. */
  hideOpenExternalButton?: boolean;
  /** Hide the raw data upload action. */
  hideUploadRawDataButton?: boolean;
  /** Optional host surface class override. */
  surfaceClassName?: string;
  /** Optional embedded page container class override. */
  contentClassName?: string;
  /** Optional refresh icon class override. */
  refreshIconClassName?: string;
  /** Optional loading overlay rendered over the active embedded preview. */
  loadingOverlay?: ReactNode;
  /** Keep the loading overlay visible independently of embedded page load events. */
  forceLoadingOverlay?: boolean;
  /** Optional overlay rendered while this browser scope has no usable preview URL. */
  emptyPreviewOverlay?: ReactNode;
  /** Start externally opened tabs in loading state so overlays can cover iframe bootstrap. */
  externalUrlStartsLoading?: boolean;
}

interface Tab {
  id: string;
  resourceKey?: string;
  initialUrl: string;
  state: TabState;
  urlInput: string;
  addressBarMode: BrowserAddressBarMode;
  kind: 'page' | 'history';
}

function createTab(
  initialUrl = 'about:blank',
  isLoading = false,
  addressBarMode: BrowserAddressBarMode = 'url-input',
): Tab {
  return {
    id: crypto.randomUUID(),
    initialUrl,
    urlInput: initialUrl === 'about:blank' ? '' : initialUrl,
    addressBarMode,
    kind: 'page',
    state: {
      title: DEFAULT_BROWSER_TAB_TITLE,
      favicon: null,
      currentUrl: initialUrl,
      canGoBack: false,
      canGoForward: false,
      isLoading,
    },
  };
}

function normalizeBrowserUrlForComparison(url: string): string {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
}

const COMMON_WEBSITE_SHORTCUTS = [
  { label: 'google.com', url: 'https://www.google.com' },
  { label: 'youtube.com', url: 'https://www.youtube.com' },
  { label: 'facebook.com', url: 'https://www.facebook.com' },
  { label: 'instagram.com', url: 'https://www.instagram.com' },
] as const;

// Remembers the browsing-history panel open state per browser scope so that
// switching the editor away (Files / My App tabs) and back keeps the panel
// as the user left it. In-memory only: resets on app restart.
const historyPanelOpenScopes = new Set<string>();

export const BrowserEditorPane: React.FC<BrowserEditorPaneProps> = observer(
  ({
    input,
    onClose,
    externalUrl,
    externalResourceKey,
    externalNonce,
    externalRoutes,
    routeUrlBar,
    hideTabBar,
    showPreviewTargetMenu,
    hideRouteSelector,
    hideOpenExternalButton,
    hideUploadRawDataButton,
    surfaceClassName,
    contentClassName,
    refreshIconClassName = 'text-black-clear-65-v2',
    loadingOverlay,
    forceLoadingOverlay = false,
    emptyPreviewOverlay,
    externalUrlStartsLoading,
  }) => {
    useLingui();
    const projectId = input.projectId;
    const projectSource = input.projectSource;
    const managerSessionId = input.managerSessionId;
    // Isolation key for persisted browser state: project + (optional) manager
    // session. Stable for the mounted instance because the pane is remounted
    // (via React key) whenever project / manager session changes.
    const scopeKey = makeBrowserScopeKey(projectId, managerSessionId, projectSource);
    const [tabs, setTabs] = useState<Tab[]>(() => {
      if (hideTabBar) return [];
      const persisted = getBrowserState(scopeKey);
      if (!persisted || persisted.tabs.length === 0) {
        if (externalUrl && ensureProtocol(externalUrl) !== 'about:blank') return [];
        return [createTab()];
      }
      // History is now a side panel, not a tab — drop any persisted history tabs.
      const persistedTabs = persisted.tabs.filter(p => p.kind !== 'history');
      if (persistedTabs.length === 0) {
        if (externalUrl && ensureProtocol(externalUrl) !== 'about:blank') return [];
        return [createTab()];
      }
      return persistedTabs.map(p => ({
        id: p.id,
        resourceKey: p.resourceKey,
        initialUrl: p.url,
        urlInput: p.url === 'about:blank' ? '' : p.url,
        addressBarMode: p.addressBarMode ?? 'url-input',
        kind: 'page' as const,
        state: {
          title: p.title || DEFAULT_BROWSER_TAB_TITLE,
          favicon: p.favicon,
          currentUrl: p.url,
          canGoBack: false,
          canGoForward: false,
          isLoading: false,
        },
      }));
    });
    const [activeTabId, setActiveTabId] = useState<string>(() => {
      if (hideTabBar) return '';
      const persisted = getBrowserState(scopeKey);
      if (!persisted || persisted.tabs.length === 0) return tabs[0]?.id ?? '';
      // The restored activeTabId may reference a dropped history tab; fall back to the first tab.
      const active = persisted.activeTabId;
      return active && tabs.some(t => t.id === active) ? active : tabs[0]?.id ?? '';
    });
    // Pending tab: URL bar is visible for input and a selected placeholder pill is shown,
    // but no webview is created until the user submits a URL.
    const [isPending, setIsPending] = useState(
      () =>
        hideTabBar &&
        tabs.length === 0 &&
        (!externalUrl || ensureProtocol(externalUrl) === 'about:blank'),
    );
    const pendingPreviousActiveTabIdRef = useRef<string | null>(null);
    const [pendingUrlInput, setPendingUrlInput] = useState('');
    const [isSelecting, setIsSelecting] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isHistoryPanelOpen, setIsHistoryPanelOpenState] = useState(() =>
      historyPanelOpenScopes.has(scopeKey),
    );
    const setIsHistoryPanelOpen = useCallback(
      (open: boolean) => {
        if (open) {
          historyPanelOpenScopes.add(scopeKey);
        } else {
          historyPanelOpenScopes.delete(scopeKey);
        }
        setIsHistoryPanelOpenState(open);
      },
      [scopeKey],
    );
    const handleCloseHistory = useCallback(
      () => setIsHistoryPanelOpen(false),
      [setIsHistoryPanelOpen],
    );
    // Same sizing rules as the workbench file-tree pane: resizable, px-based with min/max.
    const historySplitPanel = useMemo(
      () =>
        new SplitPanel<'content' | 'history'>({
          panes: [
            { key: 'content', unit: 'ratio', size: 1, min: 200 },
            { key: 'history', unit: 'px', size: 240, min: 180, max: 480 },
          ],
        }),
      [],
    );
    historySplitPanel.setVisible('history', isHistoryPanelOpen);
    const [isClearCookiesModalOpen, setIsClearCookiesModalOpen] = useState(false);
    const [isClearingCookies, setIsClearingCookies] = useState(false);
    const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
    // Clicks inside the preview webview never bubble to this document, so the
    // popover's outside-click dismiss cannot see them. When the embedded
    // content steals focus the host window fires `blur` — use it to close.
    useEffect(() => {
      if (!isImportMenuOpen) return;
      const handleWindowBlur = () => setIsImportMenuOpen(false);
      window.addEventListener('blur', handleWindowBlur);
      return () => window.removeEventListener('blur', handleWindowBlur);
    }, [isImportMenuOpen]);
    const [history, setHistory] = useState<BrowserHistoryEntry[]>(() =>
      getBrowserHistory(),
    );
    const { targets: previewTargets, isLoading: isPreviewTargetsLoading } =
      useBrowserPreviewTargets(
        managerSessionId,
        Boolean(hideTabBar) || !showPreviewTargetMenu,
      );
    // Tracks whether the user explicitly asked to leave selection mode
    // (re-clicking the Select button, switching tab, submitting URL, etc.).
    // Used by the selection loop to distinguish a real user cancel from a
    // transient picker null (blur race / timeout / iframe re-load).
    const userCancelledSelectionRef = useRef(false);
    const [viewport, setViewport] = useState<DeviceViewport>(() => getBrowserViewport(scopeKey));
    // Track whether the user is actively editing the URL bar to prevent sync overwrites.
    const isEditingUrlRef = useRef(false);
    // Ref to the URL input; used to focus it only when entering pending mode,
    // not on every render (which would steal focus and block URL sync).
    const urlInputRef = useRef<HTMLInputElement | null>(null);

    // Persist tabs/activeTabId back to the store whenever they change.
    // Skip the very first run when state is empty: this prevents wiping the
    // persisted state when the initial restore happened to miss (e.g. the
    // component remounted with a transient projectId=0 because
    // `appController.activeProject` hadn't settled yet). The next real state
    // change (user opens a tab / navigates) will save normally.
    const didFirstPersistRef = useRef(false);
    useEffect(() => {
      if (hideTabBar) return;
      if (!didFirstPersistRef.current) {
        didFirstPersistRef.current = true;
        if (tabs.length === 0 && !activeTabId) return;
      }
      setBrowserState(scopeKey, {
        tabs: tabs.map(t => ({
          id: t.id,
          resourceKey: t.resourceKey,
          url: t.state.currentUrl,
          title: t.state.title,
          favicon: t.state.favicon,
          addressBarMode: t.addressBarMode,
          kind: t.kind,
        })),
        activeTabId,
      });
    }, [tabs, activeTabId, scopeKey, hideTabBar]);

    // Persist the selected device viewport per scope.
    useEffect(() => {
      setBrowserViewport(scopeKey, viewport);
    }, [scopeKey, viewport]);

    const handleViewportChange = useCallback((next: DeviceViewport) => {
      logBrowserPanelClick(`viewport_${next}`);
      setViewport(next);
    }, []);

    const browserViewport = viewport === 'mobile' ? 'mobile' : 'desktop';
    const viewportSpec = DEVICE_VIEWPORTS[browserViewport];
    const tabRefs = useRef(new Map<string, BrowserTabViewHandle>());
    const addToChat = useAddToChatOptional();
    const addToChatRef = useRef<AddToChatHandle | null>(addToChat ?? null);
    addToChatRef.current = addToChat ?? null;

    // Track the last nonce we handled so we don't re-open on re-render.
    // Seeded from the per-project store so switching panels (which unmounts
    // this component) does not cause a previously-handled externalUrl to be
    // re-opened after the user closed that tab.
    const lastExternalNonceRef = useRef<number | undefined>(
      hideTabBar ? undefined : getLastExternalNonce(scopeKey),
    );
    const externalPreviewUrl = externalUrl ? ensureProtocol(externalUrl) : null;
    const hasUnprocessedExternalPreview =
      externalPreviewUrl !== null &&
      externalPreviewUrl !== 'about:blank' &&
      externalNonce !== lastExternalNonceRef.current;
    const [hasPendingExternalPreview, setHasPendingExternalPreview] = useState(
      hasUnprocessedExternalPreview,
    );

    // Keep latest tabs/activeTabId in refs so the external-URL effect can
    // read them without adding them as dependencies (which would cancel the
    // in-flight async navigation whenever any tab state changes).
    const tabsRef = useRef(tabs);
    tabsRef.current = tabs;
    const activeTabIdRef = useRef(activeTabId);
    activeTabIdRef.current = activeTabId;

    // Open externally requested URL — reuse active tab for same-origin navigation.
    useEffect(() => {
      if (!externalUrl || externalNonce === lastExternalNonceRef.current) {
        setHasPendingExternalPreview(false);
        return;
      }
      console.info(
        `[browser-new-tab] phase=pane.external-request scope=${scopeKey} project=${projectSource}:${projectId} url=${externalUrl} nonce=${externalNonce ?? '-'} routes=${externalRoutes?.map(route => route.path).join(',') ?? '-'} tabs=${hideTabBar ? 'single' : 'multi'}`,
      );
      lastExternalNonceRef.current = externalNonce;
      if (!hideTabBar) setLastExternalNonce(scopeKey, externalNonce);
      setHasPendingExternalPreview(ensureProtocol(externalUrl) !== 'about:blank');
      let cancelled = false;
      void (async () => {
        const finalUrl = ensureProtocol(externalUrl);
        console.info(
          `[browser-new-tab] phase=pane.final-url scope=${scopeKey} project=${projectSource}:${projectId} sourceUrl=${externalUrl} finalUrl=${finalUrl}`,
        );
        if (cancelled) return;
        if (finalUrl === 'about:blank') {
          setHasPendingExternalPreview(false);
          return;
        }
        // Read latest tabs/activeTabId from refs to avoid stale closures.
        const currentTabs = tabsRef.current;
        const currentActiveTabId = activeTabIdRef.current;
        if (hideTabBar) {
          const currentTab = currentTabs.find(t => t.id === currentActiveTabId) ?? currentTabs[0];
          if (currentTab) {
            for (const tab of currentTabs) {
              if (tab.id !== currentTab.id) tabRefs.current.delete(tab.id);
            }
            const replacement = createTab(
              finalUrl,
              externalUrlStartsLoading,
              'route-switcher',
            );
            setTabs([{ ...replacement, id: currentTab.id }]);
            setActiveTabId(currentTab.id);
            setIsPending(false);
            setPendingUrlInput('');
            setHasPendingExternalPreview(false);
            tabRefs.current.get(currentTab.id)?.loadUrl(finalUrl);
            return;
          }
          const tab = createTab(finalUrl, externalUrlStartsLoading, 'route-switcher');
          setTabs([tab]);
          setActiveTabId(tab.id);
          setIsPending(false);
          setPendingUrlInput('');
          setHasPendingExternalPreview(false);
          return;
        }
        // If a tab with the same URL already exists, activate it instead of opening a new one.
        const existing = currentTabs.find(
          t => externalResourceKey ? t.resourceKey === externalResourceKey
            : t.state.currentUrl === finalUrl || t.initialUrl === finalUrl,
        );
        if (existing) {
          setTabs(prev =>
            prev.map(tab =>
              tab.id === existing.id ? { ...tab, addressBarMode: 'route-switcher' } : tab,
            ),
          );
          setActiveTabId(existing.id);
          if (externalResourceKey) {
            const currentURL = new URL(existing.state.currentUrl);
            const targetURL = new URL(finalUrl);
            // A fresh signed URL does not make this a different document.
            // Only an explicit page change or navigation away needs loading.
            if (existing.state.currentUrl.split('#')[0] !== existing.initialUrl.split('#')[0] ||
              currentURL.hash !== targetURL.hash) {
              setTabs(prev => prev.map(tab => tab.id === existing.id ? { ...tab, initialUrl: finalUrl } : tab));
              setTabUrlInput(existing.id, finalUrl);
              tabRefs.current.get(existing.id)?.loadUrl(finalUrl);
            }
            setIsPending(false);
            setPendingUrlInput('');
            setHasPendingExternalPreview(false);
            return;
          }
          setTabUrlInput(existing.id, finalUrl);
          const existingTab = tabRefs.current.get(existing.id);
          if (existing.state.currentUrl === finalUrl) {
            existingTab?.reload();
          } else {
            existingTab?.loadUrl(finalUrl);
          }
          setIsPending(false);
          setPendingUrlInput('');
          setHasPendingExternalPreview(false);
          return;
        }
        // Same origin as active tab → navigate in-place (路由切换场景)
        const currentActive = currentTabs.find(t => t.id === currentActiveTabId);
        if (currentActive && !externalResourceKey) {
          try {
            const activeOrigin = new URL(currentActive.state.currentUrl).origin;
            const newOrigin = new URL(finalUrl).origin;
            if (activeOrigin === newOrigin) {
              setTabs(prev =>
                prev.map(tab =>
                  tab.id === currentActive.id
                    ? { ...tab, addressBarMode: 'route-switcher' }
                    : tab,
                ),
              );
              tabRefs.current.get(currentActive.id)?.loadUrl(finalUrl);
              setIsPending(false);
              setPendingUrlInput('');
              setHasPendingExternalPreview(false);
              return;
            }
          } catch {
            // fall through to create new tab
          }
        }
        const tab = createTab(finalUrl, externalUrlStartsLoading, 'route-switcher');
        tab.resourceKey = externalResourceKey;
        setTabs(prev => [...prev, tab]);
        setActiveTabId(tab.id);
        setIsPending(false);
        setPendingUrlInput('');
        setHasPendingExternalPreview(false);
      })();
      return () => {
        cancelled = true;
      };
    }, [
      externalUrl,
      externalResourceKey,
      externalNonce,
      hideTabBar,
      projectId,
      projectSource,
      scopeKey,
      externalRoutes,
      externalUrlStartsLoading,
    ]);

    const activeTab = tabs.find(t => t.id === activeTabId);

    useEffect(() => {
      if (!hideTabBar || tabs.length <= 1) return;
      const currentTab = activeTab ?? tabs[0];
      for (const tab of tabs) {
        if (tab.id !== currentTab.id) tabRefs.current.delete(tab.id);
      }
      setTabs([currentTab]);
      setActiveTabId(currentTab.id);
      setIsPending(false);
      setPendingUrlInput('');
    }, [hideTabBar, tabs, activeTab]);

    // Route navigation state: merge agent-provided routes with auto-detected routes.
    // Priority (high→low): externalRoutes (agent) > auto-detected > verdent-pages.json > none
    const [detectedRoutes, setDetectedRoutes] = useState<PreviewRoute[]>([]);
    const [agentRoutes, setAgentRoutes] = useState<PreviewRoute[]>(
      hideRouteSelector ? [] : (externalRoutes?.map(route => ({ ...route })) ?? []),
    );
    const [fallbackRoutes, setFallbackRoutes] = useState<PreviewRoute[]>([]);
    const fallbackFetchedRef = useRef(false);
    const routeDetectionRef = useRef<{ tabId: string; url: string; detectId: string } | null>(null);

    // Consolidated route list: pick the highest-priority non-empty source.
    const previewRoutes = agentRoutes.length > 0
      ? agentRoutes
      : detectedRoutes.length > 0
        ? detectedRoutes
        : fallbackRoutes;
    const shouldShowRouteUrlBar =
      !isPending &&
      activeTab?.addressBarMode === 'route-switcher' &&
      !hideRouteSelector &&
      (typeof routeUrlBar === 'function' || previewRoutes.length > 0);

    useEffect(() => {
      console.info(
        `[browser-new-tab] phase=pane.mode scope=${scopeKey} tabs=${hideTabBar ? 'single' : 'multi'} routes=${previewRoutes.length} address=${shouldShowRouteUrlBar ? 'route-list' : 'url'}`,
      );
    }, [hideTabBar, previewRoutes.length, scopeKey, shouldShowRouteUrlBar]);

    // Update routes when agent provides new ones via externalRoutes prop.
    useEffect(() => {
      if (hideRouteSelector) {
        setAgentRoutes([]);
        return;
      }
      setAgentRoutes(externalRoutes?.map(route => ({ ...route })) ?? []);
      if (externalRoutes && externalRoutes.length > 0) {
        fallbackFetchedRef.current = true;
      }
    }, [externalRoutes, externalNonce, hideRouteSelector]);

    // Listen for route detection results from injected script (postMessage from iframe).
    useEffect(() => {
      const onMessage = (ev: MessageEvent) => {
        if (hideRouteSelector) return;
        if (!ev.data || ev.data.type !== ROUTE_DETECT_MSG_TYPE) return;
        const msg = ev.data as RouteDetectMessage;
        const activeDetection = routeDetectionRef.current;
        if (!activeDetection || msg.detectId !== activeDetection.detectId) return;
        if (Array.isArray(msg.routes) && msg.routes.length > 0) {
          const valid = msg.routes.filter(
            r => typeof r.path === 'string' && typeof r.label === 'string',
          );
          if (valid.length > 0) {
            setDetectedRoutes(valid);
          }
        }
      };
      window.addEventListener('message', onMessage);
      return () => window.removeEventListener('message', onMessage);
    }, [hideRouteSelector]);

    // Inject route detection script after active tab finishes loading (dom-ready / load).
    // Timer is ref-managed so isLoading transitions don't kill the 500ms wait.
    const lastDetectUrlRef = useRef<string | null>(null);
    const detectionTimerRef = useRef<number | null>(null);

    // Cleanup detection timer on unmount
    useEffect(() => {
      return () => {
        if (detectionTimerRef.current) {
          window.clearTimeout(detectionTimerRef.current);
          detectionTimerRef.current = null;
        }
      };
    }, []);

    useEffect(() => {
      if (!activeTab) return;
      if (activeTab.addressBarMode !== 'route-switcher') return;
      if (hideRouteSelector) return;
      if (activeTab.state.isLoading) {
        // Page is loading — cancel any pending detection from the previous load
        if (detectionTimerRef.current) {
          window.clearTimeout(detectionTimerRef.current);
          detectionTimerRef.current = null;
        }
        return;
      }
      const url = activeTab.state.currentUrl;
      if (!url || url === 'about:blank') return;
      // Avoid re-detecting for the same URL
      if (lastDetectUrlRef.current === url) return;
      lastDetectUrlRef.current = url;
      const handle = tabRefs.current.get(activeTab.id);
      if (!handle) return;
      // Small delay to let the page's JS frameworks initialize
      const detectionHandle = window.setTimeout(() => {
        detectionTimerRef.current = null;
        void (async () => {
          try {
            const detectId = `${activeTab.id}:${url}:${crypto.randomUUID()}`;
            routeDetectionRef.current = { tabId: activeTab.id, url, detectId };
            const script = getRouteDetectorScript(detectId);
            const result = await handle.executeScript?.(script);
            const activeDetection = routeDetectionRef.current;
            if (
              !activeDetection ||
              activeDetection.tabId !== activeTab.id ||
              activeDetection.url !== url ||
              activeDetection.detectId !== detectId
            ) {
              return;
            }
            // Electron webview returns the IIFE result directly; iframe sends via postMessage
            if (Array.isArray(result) && result.length > 0) {
              const valid = (result as Array<{ path: string; label: string }>).filter(
                r => typeof r.path === 'string' && typeof r.label === 'string',
              );
              if (valid.length > 0) setDetectedRoutes(valid);
            }
          } catch {
            // detection failed silently — fallbacks remain
          }
        })();
      }, 500);
      detectionTimerRef.current = detectionHandle;
      return () => {
        if (detectionTimerRef.current === detectionHandle) {
          window.clearTimeout(detectionHandle);
          detectionTimerRef.current = null;
        }
      };
    }, [
      activeTab?.state.isLoading,
      activeTab?.state.currentUrl,
      activeTab?.addressBarMode,
      activeTab?.id,
      hideRouteSelector,
    ]);

    // Fallback: fetch verdent-pages.json from preview origin if no routes from other sources.
    useEffect(() => {
      if (fallbackFetchedRef.current) return;
      if (hideRouteSelector) return;
      if (activeTab?.addressBarMode !== 'route-switcher') return;
      if (detectedRoutes.length > 0 || agentRoutes.length > 0) return;
      const currentUrl = activeTab?.state.currentUrl;
      if (!currentUrl || currentUrl === 'about:blank') return;
      let cancelled = false;
      fallbackFetchedRef.current = true;
      void (async () => {
        try {
          const origin = new URL(currentUrl).origin;
          const resp = await fetch(`${origin}/verdent-pages.json`);
          if (!resp.ok || cancelled) return;
          const data = await resp.json();
          if (cancelled) return;
          if (Array.isArray(data)) {
            const valid = data.filter(
              (r: unknown) =>
                r != null &&
                typeof r === 'object' &&
                typeof (r as Record<string, unknown>).path === 'string' &&
                typeof (r as Record<string, unknown>).label === 'string',
            ) as PreviewRoute[];
            if (valid.length > 0) setFallbackRoutes(valid);
          }
        } catch {
          // silently ignore fetch errors
        }
      })();
      return () => { cancelled = true; };
    }, [
      activeTab?.state.currentUrl,
      activeTab?.addressBarMode,
      detectedRoutes.length,
      agentRoutes.length,
      hideRouteSelector,
    ]);

    // Derive current pathname from active tab URL to highlight selected route.
    const currentPathname = useMemo(() => {
      const url = activeTab?.state.currentUrl ?? externalUrl;
      if (!url || url === 'about:blank') return '/';
      try {
        return new URL(url).pathname;
      } catch {
        return '/';
      }
    }, [activeTab?.state.currentUrl, externalUrl]);

    // Navigate to a specific route path by replacing the current URL's pathname.
    const handleRouteSelect = useCallback(
      (routePath: string) => {
        if (!activeTab) return;
        const currentUrl = activeTab.state.currentUrl;
        if (!currentUrl || currentUrl === 'about:blank') return;
        try {
          const baseUrl = new URL(currentUrl);
          const targetUrl = new URL(routePath, baseUrl.origin);
          if (targetUrl.origin !== baseUrl.origin) return;
          const finalUrl = targetUrl.toString();
          tabRefs.current.get(activeTab.id)?.loadUrl(finalUrl);
        } catch {
          // ignore invalid URL
        }
      },
      [activeTab],
    );

    // Keep a real blank tab mounted in the visible multi-tab browser. Single-page hosts may still use
    // pending mode because they intentionally hide the tab strip and defer webview creation until submit.
    useEffect(() => {
      if (tabs.length === 0) {
        if (isPending) return;
        // When an externalUrl is supplied, the externalUrl effect owns tab creation.
        // Don't race it into pending mode — the externalUrl effect runs first and
        // synchronously updates lastExternalNonceRef, so a nonce-based guard would
        // always appear "already handled" to this effect on the same render.
        if (externalUrl && ensureProtocol(externalUrl) !== 'about:blank') return;
        if (!hideTabBar) {
          const tab = createTab();
          setTabs([tab]);
          setActiveTabId(tab.id);
          setIsPending(false);
          setPendingUrlInput('');
          return;
        }
        if (!isPending) setIsPending(true);
        return;
      }
      if (isPending) return;
      if (activeTab) return;
      setActiveTabId(tabs[0].id);
    }, [tabs, activeTab, isPending, externalUrl, hideTabBar]);

    // Sync active tab's page title back to the editor input's display name.
    useEffect(() => {
      if (activeTab?.state.title && activeTab.state.title !== DEFAULT_BROWSER_TAB_TITLE) {
        input.setDisplayName(activeTab.state.title);
      }
    }, [activeTab, input]);

    const patchTabState = useCallback(
      (id: string, patch: Partial<TabState>) => {
        const currentTab = tabsRef.current.find(tab => tab.id === id);
        if (currentTab?.kind === 'page' && ('currentUrl' in patch || 'title' in patch)) {
          const nextState = { ...currentTab.state, ...patch };
          if (/^https?:\/\//.test(nextState.currentUrl)) {
            setHistory(
              recordBrowserHistory({
                url: nextState.currentUrl,
                title:
                  nextState.title === DEFAULT_BROWSER_TAB_TITLE ? nextState.currentUrl : nextState.title,
                favicon: nextState.favicon,
                visitId: id,
              }),
            );
          }
        }
        setTabs(prev =>
          prev.map(t => {
            if (t.id !== id) return t;
            const nextState = { ...t.state, ...patch };
            if ('isLoading' in patch || 'currentUrl' in patch || 'inspectorReady' in patch) {
              console.debug('[extension-browser] tab state patch', {
                tabId: id,
                patch,
                previous: t.state,
                next: nextState,
              });
            }
            return { ...t, state: nextState };
          }),
        );
      },
      [],
    );

    const setTabUrlInput = useCallback((id: string, value: string) => {
      setTabs(prev => prev.map(t => (t.id === id ? { ...t, urlInput: value } : t)));
    }, []);

    const cancelSelectingIfActive = useCallback(() => {
      if (isSelecting && activeTabId) {
        userCancelledSelectionRef.current = true;
        tabRefs.current.get(activeTabId)?.cancelSelector();
        setIsSelecting(false);
      }
    }, [isSelecting, activeTabId]);

    const openPendingUrl = useCallback(
      (url: string) => {
        cancelSelectingIfActive();
        const rawUrl = ensureProtocol(url);
        if (rawUrl === 'about:blank') return;
        void (async () => {
          const finalUrl = rawUrl;
          const tab = createTab(finalUrl);
          setTabs(hideTabBar ? [tab] : prev => [...prev, tab]);
          setActiveTabId(tab.id);
          setIsPending(false);
          setPendingUrlInput('');
        })();
      },
      [cancelSelectingIfActive, hideTabBar, projectId],
    );

    const handleNewTab = useCallback(() => {
      logBrowserPanelClick('new_tab');
      if (isSelecting && activeTabId) {
        userCancelledSelectionRef.current = true;
        tabRefs.current.get(activeTabId)?.cancelSelector();
        setIsSelecting(false);
      }
      pendingPreviousActiveTabIdRef.current = activeTabId || null;
      setActiveTabId('');
      setIsPending(true);
      setPendingUrlInput('');
    }, [isSelecting, activeTabId]);

    const handleOpenPreviewTarget = useCallback(async (target: BrowserPreviewTarget) => {
      logBrowserPanelClick('new_tab', target.url);
      cancelSelectingIfActive();
      const resolvedUrl = target.url;

      console.info(
        `[browser-new-tab] phase=target.open project=${target.projectSource}:${target.projectId} sourceUrl=${target.url} resolvedUrl=${resolvedUrl}`,
      );
      recordBrowserPreviewIntent({
        managerSessionId,
        projectId: target.projectId,
        projectSource: target.projectSource,
        title: target.title ?? undefined,
        url: resolvedUrl,
        routes: target.routes,
      });
      const tab = createTab(resolvedUrl, false, 'route-switcher');
      tab.state.title = target.title?.trim() || tab.state.title;
      setAgentRoutes(target.routes?.map(route => ({ ...route })) ?? []);
      setTabs(prev => [...prev, tab]);
      setActiveTabId(tab.id);
      setIsPending(false);
      setPendingUrlInput('');
    }, [cancelSelectingIfActive, managerSessionId]);

    const handleCloseBrowser = useCallback(() => {
      setBrowserState(scopeKey, { tabs: [], activeTabId: '' });
      setTabs([]);
      setActiveTabId('');
      setIsPending(false);
      setPendingUrlInput('');
      tabRefs.current.clear();
      onClose?.();
    }, [onClose, scopeKey]);

    const handleClosePendingTab = useCallback(() => {
      if (tabs.length === 0) {
        handleCloseBrowser();
        return;
      }
      const previousActiveTabId = pendingPreviousActiveTabIdRef.current;
      const fallbackTab =
        tabs.find(tab => tab.id === previousActiveTabId) ?? tabs[tabs.length - 1] ?? tabs[0];
      pendingPreviousActiveTabIdRef.current = null;
      setIsPending(false);
      setPendingUrlInput('');
      setActiveTabId(fallbackTab?.id ?? '');
    }, [handleCloseBrowser, tabs]);

    const handleCloseTab = useCallback(
      (id: string) => {
        if (!tabs.some(tab => tab.id === id)) return;
        if (tabs.length === 1 && !isPending) {
          handleCloseBrowser();
          return;
        }
        setTabs(prev => {
          const idx = prev.findIndex(t => t.id === id);
          if (idx === -1) return prev;
          const next = prev.filter(t => t.id !== id);
          if (id === activeTabId) {
            const fallback = next[idx] ?? next[idx - 1] ?? next[0];
            setActiveTabId(fallback?.id ?? '');
            if (!fallback) {
              setIsPending(false);
              setPendingUrlInput('');
            }
          }
          return next;
        });
        tabRefs.current.delete(id);
      },
      [activeTabId, handleCloseBrowser, isPending, tabs],
    );

    const handleCloseOtherTabs = useCallback((keepId: string) => {
      setTabs(prev => {
        const kept = prev.filter(t => t.id === keepId);
        for (const t of prev) {
          if (t.id !== keepId) tabRefs.current.delete(t.id);
        }
        return kept;
      });
      setActiveTabId(keepId);
      setIsPending(false);
      setPendingUrlInput('');
    }, []);

    const handleCloseAllTabs = useCallback(() => {
      handleCloseBrowser();
    }, [handleCloseBrowser]);

    const handleTabContextMenu = useCallback(
      async (e: React.MouseEvent, tabId: string) => {
        e.preventDefault();
        const tab = tabs.find(t => t.id === tabId);
        try {
          const action = await ipcService.fileExplorer.showBrowserTabContextMenu();
          if (!action) return;
          switch (action) {
            case 'copy-path': {
              const url = tab?.state.currentUrl ?? '';
              if (url && url !== 'about:blank') {
                await navigator.clipboard.writeText(url);
              }
              break;
            }
            case 'close-other-tabs':
              handleCloseOtherTabs(tabId);
              break;
            case 'close-all':
              handleCloseAllTabs();
              break;
          }
        } catch (error) {
          console.error('Browser tab context menu action failed:', error);
        }
      },
      [tabs, handleCloseOtherTabs, handleCloseAllTabs],
    );

    const handleUrlSubmit = useCallback(
      (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter') return;
        cancelSelectingIfActive();
        isEditingUrlRef.current = false;
        (e.target as HTMLInputElement).blur();
        if (isPending || !activeTab) {
          openPendingUrl(pendingUrlInput);
          return;
        }
        const rawUrl = ensureProtocol(activeTab.urlInput);
        if (rawUrl === 'about:blank') return;
        const tabId = activeTab.id;
        void (async () => {
          const finalUrl = rawUrl;
          setTabUrlInput(tabId, finalUrl);
          tabRefs.current.get(tabId)?.loadUrl(finalUrl);
        })();
      },
      [activeTab, isPending, pendingUrlInput, projectId, setTabUrlInput, cancelSelectingIfActive, openPendingUrl],
    );

    const activeState = activeTab?.state;
    const _activeUrl = activeState?.currentUrl ?? 'about:blank';
    const handleRefresh = useCallback(() => {
      logBrowserPanelClick('refresh', activeState?.currentUrl ?? '');
      cancelSelectingIfActive();
      activeTab && tabRefs.current.get(activeTab.id)?.reload();
    }, [activeState?.currentUrl, activeTab, cancelSelectingIfActive]);

    const handleOpenExternal = useCallback(() => {
      logBrowserPanelClick('open_in_browser', activeState?.currentUrl ?? '');
      if (!activeState || activeState.currentUrl === 'about:blank') return;
      ipcService.file.openExternal(activeState.currentUrl).catch(() => {});
    }, [activeState]);

    const handleOpenHistory = useCallback(() => {
      logBrowserPanelClick('history', activeState?.currentUrl ?? '');
      setIsHistoryPanelOpen(true);
      setIsImportMenuOpen(false);
    }, [activeState?.currentUrl, setIsHistoryPanelOpen]);

    const handleImportCookies = useCallback(() => {
      logBrowserPanelClick('import_cookie', activeState?.currentUrl ?? '');
      setIsImportMenuOpen(false);
      setIsImportModalOpen(true);
    }, [activeState?.currentUrl]);

    const handleOpenHistoryEntry = useCallback(
      (url: string) => {
        const normalizedUrl = normalizeBrowserUrlForComparison(ensureProtocol(url));
        const existing = tabs.find(
          tab =>
            tab.kind === 'page' &&
            [tab.state.currentUrl, tab.initialUrl].some(
              candidate => normalizeBrowserUrlForComparison(candidate) === normalizedUrl,
            ),
        );
        if (existing) {
          cancelSelectingIfActive();
          setActiveTabId(existing.id);
          setIsPending(false);
          setPendingUrlInput('');
          return;
        }
        openPendingUrl(url);
      },
      [cancelSelectingIfActive, openPendingUrl, tabs],
    );

    const handleRemoveHistory = useCallback(
      (url: string) => setHistory(removeBrowserHistoryEntry(url)),
      [],
    );

    const handleClearHistory = useCallback(() => {
      clearBrowserHistory();
      setHistory([]);
    }, []);

    const handleClearCookies = useCallback(() => {
      logBrowserPanelClick('clear_cookie', activeState?.currentUrl ?? '');
      setIsImportMenuOpen(false);
      setIsClearCookiesModalOpen(true);
    }, [activeState?.currentUrl]);

    const handleConfirmClearCookies = useCallback(async () => {
      if (isClearingCookies) return;
      setIsClearingCookies(true);
      try {
        const webContentsId = activeTab
          ? tabRefs.current.get(activeTab.id)?.getWebContentsId()
          : undefined;
        await ipcService.browser.clearCookies(webContentsId);
        setIsClearCookiesModalOpen(false);
        toastController.success({ title: t`Cookies cleared` });
      } catch (error) {
        toastController.error({ title: t`Failed to clear cookies`, error });
      } finally {
        setIsClearingCookies(false);
      }
    }, [activeTab, isClearingCookies]);

    const refreshAction = (
      <SharedBrowserToolbarIconButton
        label={t`Refresh`}
        testId={`browser-preview-refresh-${scopeKey}`}
        placement='top'
        isDisabled={
          isPending ||
          !activeState ||
          activeState.currentUrl === 'about:blank' ||
          activeState.isLoading
        }
        onClick={handleRefresh}
        icon={<RefreshIcon size={16} className={refreshIconClassName} />}
      />
    );
    useEffect(() => {
      console.debug('[extension-browser] active state changed', {
        activeTabId,
        currentUrl: activeState?.currentUrl,
        isLoading: activeState?.isLoading,
        hasLoadingOverlay: !!loadingOverlay,
        overlayVisible: (!!activeState?.isLoading || forceLoadingOverlay) && !!loadingOverlay,
      });
    }, [
      activeTabId,
      activeState?.currentUrl,
      activeState?.isLoading,
      forceLoadingOverlay,
      loadingOverlay,
    ]);
    const activeLoadingOverlay =
      (activeState?.isLoading || forceLoadingOverlay) && loadingOverlay ? (
        <div
          className='absolute inset-0 z-10 flex items-center justify-center bg-background-manager-background-v2'
          data-preview-loading-overlay='true'
        >
          <div className='-translate-y-1/2'>{loadingOverlay}</div>
        </div>
      ) : null;
    const hasUsablePreview = tabs.some(tab => {
      const url = tab.state.currentUrl;
      return typeof url === 'string' && url.length > 0 && url !== 'about:blank';
    });
    const activeEmptyPreviewOverlay =
      !hasUsablePreview &&
      !hasPendingExternalPreview &&
      !hasUnprocessedExternalPreview &&
      emptyPreviewOverlay ? (
      <div
        className='absolute inset-0 z-10 flex items-center justify-center bg-background-manager-background-v2'
        data-preview-empty-overlay='true'
      >
        {emptyPreviewOverlay}
      </div>
      ) : null;
    const activeBlankPageOverlay =
      !activeEmptyPreviewOverlay &&
      !hasPendingExternalPreview &&
      !hasUnprocessedExternalPreview &&
      activeState?.currentUrl === 'about:blank' ? (
        <div className='absolute inset-0 z-10 flex items-center justify-center bg-background-manager-background-v2'>
          <div className='flex max-w-[360px] flex-col items-center px-6 text-center'>
            <Website3Icon size={32} className='mb-2 text-black-clear-25-v2' />
            <p className='text-[14px] font-medium leading-[22px] text-black-clear-65-v2'>
              <Trans>Nothing to preview yet</Trans>
            </p>
            <p className='mt-1 text-[14px] font-normal leading-[22px] text-black-clear-45-v2'>
              <Trans>Ask Verdent to build or run an app, and the preview will open here.</Trans>
            </p>
            <p className='mt-1 text-[14px] font-normal leading-[22px] text-black-clear-45-v2'>
              <Trans>Or enter a URL above to browse the web.</Trans>
            </p>
          </div>
        </div>
      ) : null;
    const pendingNewTabOverlay =
      !hideTabBar &&
      isPending &&
      !hasPendingExternalPreview &&
      !hasUnprocessedExternalPreview ? (
        <div className='absolute inset-0 z-10 flex items-center justify-center bg-background-manager-background-v2'>
          <div className='flex max-w-[360px] flex-col items-center px-6 text-center'>
            <Website3Icon size={32} className='mb-2 text-black-clear-25-v2' />
            <p className='text-[14px] font-medium leading-[22px] text-black-clear-65-v2'>
              <Trans>Browse the web</Trans>
            </p>
            <p className='mt-1 text-[14px] font-normal leading-[22px] text-black-clear-45-v2'>
              <Trans>Enter a URL above to open a page.</Trans>
            </p>
            <div className='mt-3 flex flex-wrap items-center justify-center gap-2'>
              {COMMON_WEBSITE_SHORTCUTS.map(website => (
                <button
                  key={website.url}
                  type='button'
                  onClick={() => {
                    logBrowserPanelClick('new_tab', website.url);
                    openPendingUrl(website.url);
                  }}
                  className='rounded-full border border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-3 py-1.5 text-[12px] font-normal leading-[18px] text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
                >
                  {website.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null;
    /**
     * Whether the element-selector button should be live for the active tab.
     * - Electron: capabilities.elementSelector covers it (always true).
     * - Web: additionally require the in-iframe inspector SDK to have handshaked
     *   (TabState.inspectorReady). Until the gateway injects the SDK script and
     *   it announces itself, the button stays disabled.
     */
    const inspectorAvailable =
      browserCapabilities.elementSelector &&
      !!activeTab &&
      (browserCapabilities.navEvents || activeState?.inspectorReady === true);

    // Keep active tab's urlInput in sync with the currentUrl reported by its webview,
    // but only when the user is not actively editing the URL bar.
    useEffect(() => {
      if (!activeTab || isEditingUrlRef.current) return;
      const reported = activeTab.state.currentUrl;
      const expected = reported === 'about:blank' ? '' : reported;
      if (activeTab.urlInput !== expected && reported !== 'about:blank') {
        setTabUrlInput(activeTab.id, expected);
      }
    }, [activeTab, setTabUrlInput]);

    // Focus the URL bar only when entering pending mode (new tab draft),
    // not on every render — otherwise focus gets stolen and the URL sync
    // effect above is permanently blocked by isEditingUrlRef.
    useEffect(() => {
      if (isPending) {
        urlInputRef.current?.focus();
      }
    }, [isPending]);

    // Auto-scroll active tab into view.
    const tabScrollRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
      const container = tabScrollRef.current;
      if (!container) return;
      const el = isPending
        ? container.querySelector<HTMLElement>('[data-browser-pending-tab="true"]')
        : activeTabId
          ? container.querySelector<HTMLElement>(`[data-browser-tab-id="${activeTabId}"]`)
          : null;
      if (!el) return;
      const { left: cLeft, right: cRight } = container.getBoundingClientRect();
      const { left: tLeft, right: tRight } = el.getBoundingClientRect();
      if (tLeft < cLeft || tRight > cRight) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    }, [activeTabId, isPending, tabs.length]);

    const tabRenderNodes = useMemo(
      () =>
        tabs.filter(tab => tab.kind === 'page').map(tab => (
          <BrowserTabView
            key={tab.id}
            initialUrl={tab.initialUrl}
            isActive={!isPending && tab.id === activeTabId}
            addToChatRef={addToChatRef}
            projectId={projectId}
            managerSessionId={managerSessionId}
            ref={handle => {
              if (handle) tabRefs.current.set(tab.id, handle);
              else tabRefs.current.delete(tab.id);
            }}
            onStateChange={patch => patchTabState(tab.id, patch)}
          />
        )),
      [tabs, activeTabId, isPending, patchTabState, projectId, managerSessionId],
    );

    return (
      <div
        className={clsx(
          'flex flex-col h-full w-full min-w-0 min-h-0 overflow-hidden',
          surfaceClassName ?? 'bg-transparent',
        )}
      >
        {/* Tab bar — hidden in single-page mode. Route navigation lives in the URL bar below. */}
        {hideTabBar ? (
          null
        ) : (
        <div className='flex h-12 min-w-0 w-full items-center gap-[6px] border-b-[0.5px] border-black-clear-10-v2 bg-transparent px-2 py-2'>
          {(tabs.length > 0 || isPending) && (
            <HorizontalScroll
              ref={tabScrollRef}
              className='min-w-0 flex items-center !overflow-y-visible'
              showScrollShadow
              verticalToHorizontalFactor={1.2}
            >
              <div className='flex h-8 min-w-fit items-center gap-[6px] whitespace-nowrap'>
                {tabs.map(tab => {
                  const isActive = tab.id === activeTabId && !isPending;
                  return (
                    <div
                      key={tab.id}
                      data-browser-tab-id={tab.id}
                      onClick={() => {
                        if (isSelecting && activeTabId) {
                          userCancelledSelectionRef.current = true;
                          tabRefs.current.get(activeTabId)?.cancelSelector();
                          setIsSelecting(false);
                        }
                        setActiveTabId(tab.id);
                        setIsPending(false);
                        setPendingUrlInput('');
                      }}
                      onContextMenu={e => handleTabContextMenu(e, tab.id)}
                      className={clsx(
                        'group relative flex h-8 flex-none cursor-pointer select-none items-center rounded-[8px] transition-colors',
                        isActive
                          ? 'bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
                          : 'text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2',
                      )}
                      title={tab.state.currentUrl}
                    >
                      <div className='flex h-8 min-w-0 items-center gap-[4px] px-2 py-[3px]'>
                        <span className='flex size-4 shrink-0 items-center justify-center transition-opacity group-hover:opacity-0'>
                          <BrowserFavicon
                            src={tab.state.favicon}
                            fallbackClassName='shrink-0 text-current'
                          />
                        </span>
                        <span className='max-w-[160px] truncate text-[14px] font-normal leading-[22px]'>
                          {tab.state.title === DEFAULT_BROWSER_TAB_TITLE
                            ? t`New tab`
                            : tab.state.title}
                        </span>
                      </div>
                      <button
                        type='button'
                        aria-label={t`Close tab`}
                        data-browser-tab-close={tab.id}
                        onClick={e => {
                          e.stopPropagation();
                          handleCloseTab(tab.id);
                        }}
                        className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center rounded text-black-clear-45-v2 opacity-0 transition-opacity hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2 group-hover:pointer-events-auto group-hover:opacity-100'
                      >
                        <ClosureIcon size={12} />
                      </button>
                    </div>
                  );
                })}
                {isPending && (
                  <div
                    data-browser-pending-tab='true'
                    className='group relative flex h-8 flex-none items-center rounded-[8px] bg-background-deck-leftbutton-v2 text-black-clear-85-v2'
                  >
                    <div className='flex h-8 items-center gap-[4px] px-2 py-[3px]'>
                      <span className='flex size-4 shrink-0 items-center justify-center transition-opacity group-hover:opacity-0'>
                        <Website3Icon size={16} className='text-current' />
                      </span>
                      <span className='text-[14px] font-normal leading-[22px]'>{t`New tab`}</span>
                    </div>
                    <button
                      type='button'
                      aria-label={t`Close tab`}
                      onClick={event => {
                        event.stopPropagation();
                        handleClosePendingTab();
                      }}
                      className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center rounded text-black-clear-45-v2 opacity-0 transition-opacity hover:bg-black-clear-6-v2 hover:text-black-clear-65-v2 group-hover:pointer-events-auto group-hover:opacity-100'
                    >
                      <ClosureIcon size={12} />
                    </button>
                  </div>
                )}
              </div>
            </HorizontalScroll>
          )}
          {showPreviewTargetMenu ? (
            <BrowserPreviewTargetMenu
              testIdPrefix={`browser-preview-${scopeKey}`}
              targets={previewTargets}
              activeUrl={activeState?.currentUrl}
              isLoading={isPreviewTargetsLoading}
              onOpenBlankTab={handleNewTab}
              onOpenTarget={handleOpenPreviewTarget}
            />
          ) : (
            <button
              type='button'
              onClick={handleNewTab}
              aria-label={t`New tab`}
              title={t`New tab`}
              className='flex size-8 flex-none items-center justify-center rounded-[8px] text-black-clear-85-v2 transition-colors hover:bg-background-deck-leftbutton-v2'
            >
              <IncreaseIcon size={16} />
            </button>
          )}
        </div>
        )}

        {/* Toolbar */}
        {(activeTab || isPending || tabs?.length === 0) && (
          <BrowserToolbar isLoading={!!activeState?.isLoading}>
            <div className='flex shrink-0 items-center'>
              <BrowserViewportSwitcher
                value={browserViewport}
                options={['desktop', 'mobile']}
                onChange={handleViewportChange}
                tooltipPlacement='top'
              />
            </div>

            {shouldShowRouteUrlBar ? (
              <div className='flex min-w-0 flex-1'>
                <div className='min-w-0 flex-1'>
                  {routeUrlBar ? (
                    routeUrlBar({
                      routes: previewRoutes,
                      currentPathname,
                      onSelect: handleRouteSelect,
                      refreshAction,
                    })
                  ) : (
                    <BrowserAddressBar
                      variant='route-switcher'
                      routes={previewRoutes}
                      currentPathname={currentPathname}
                      onSelectRoute={handleRouteSelect}
                      previewUrl={activeTab?.state.currentUrl ?? externalUrl}
                      refreshAction={refreshAction}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className='flex min-w-0 flex-1'>
                <div className='min-w-0 flex-1'>
                  <BrowserAddressBar
                    variant='url-input'
                    value={isPending || !activeTab ? pendingUrlInput : activeTab.urlInput}
                    onFocus={() => {
                      isEditingUrlRef.current = true;
                    }}
                    onBlur={() => {
                      isEditingUrlRef.current = false;
                    }}
                    onChange={value => {
                      if (isPending || !activeTab) setPendingUrlInput(value);
                      else setTabUrlInput(activeTab.id, value);
                    }}
                    onKeyDown={handleUrlSubmit}
                    placeholder={t`Enter a URL…`}
                    inputRef={urlInputRef}
                    navigationActions={
                      browserCapabilities.history ? (
                        <>
                          <SharedBrowserToolbarIconButton
                            label={t`Back`}
                            placement='top'
                            isDisabled={isPending || !activeState?.canGoBack}
                            onClick={() => {
                              logBrowserPanelClick('backward', activeState?.currentUrl ?? '');
                              cancelSelectingIfActive();
                              activeTab && tabRefs.current.get(activeTab.id)?.goBack();
                            }}
                            icon={<BackIcon size={16} className='text-black-clear-65-v2' />}
                          />
                          <SharedBrowserToolbarIconButton
                            label={t`Forward`}
                            placement='top'
                            isDisabled={isPending || !activeState?.canGoForward}
                            onClick={() => {
                              logBrowserPanelClick('forward', activeState?.currentUrl ?? '');
                              cancelSelectingIfActive();
                              activeTab && tabRefs.current.get(activeTab.id)?.goForward();
                            }}
                            icon={<AheadIcon size={16} className='text-black-clear-65-v2' />}
                          />
                        </>
                      ) : undefined
                    }
                    openExternalAction={
                      !hideOpenExternalButton ? (
                        <SharedBrowserToolbarIconButton
                          label={t`Open in browser`}
                          placement='top'
                          isDisabled={isPending || !activeState || activeState.currentUrl === 'about:blank'}
                          onClick={handleOpenExternal}
                          icon={<JumpIcon size={16} className='text-black-clear-65-v2' />}
                        />
                      ) : undefined
                    }
                    refreshAction={refreshAction}
                  />
                </div>
              </div>
            )}

            <div className='flex shrink-0 items-center justify-end gap-2'>
              {browserCapabilities.elementSelector &&
                (() => {
                const isDisabled = isPending || !inspectorAvailable;
                const tooltip =
                  !inspectorAvailable && !isPending
                    ? t`Element selector not available on this page`
                    : t`Visual edits`;
                const handleClick = async () => {
                  if (isDisabled) return;
                  if (isSelecting) {
                    if (activeTab) {
                      userCancelledSelectionRef.current = true;
                      tabRefs.current.get(activeTab.id)?.cancelSelector();
                    }
                    return;
                  }
                  if (!activeTab) return;
                  const tabId = activeTab.id;
                  const handle = tabRefs.current.get(tabId);
                  if (!handle) return;
                  logBrowserPanelClick('enable_element_select_mode', activeState?.currentUrl ?? '');
                  userCancelledSelectionRef.current = false;
                  setIsSelecting(true);
                  try {
                    // Stay in selection mode across multiple picks. Only an
                    // explicit user cancel (re-clicking Select, switching tab,
                    // submitting URL, etc.) sets userCancelledSelectionRef.
                    // A null result here is transient (iframe blur race after
                    // editor.focus, picker timeout, iframe re-load) — restart
                    // the picker instead of leaving selection mode.
                    let consecutiveImmediateNulls = 0;
                    while (!userCancelledSelectionRef.current) {
                      const handleNow = tabRefs.current.get(tabId);
                      if (!handleNow) break;
                      const ctx = await handleNow.startSelector();
                      if (userCancelledSelectionRef.current) break;
                      if (ctx) {
                        consecutiveImmediateNulls = 0;
                        continue;
                      }
                      // Yield one frame so any pending focus/blur settles
                      // before re-arming the picker.
                      await new Promise<void>(resolve => {
                        requestAnimationFrame(() => resolve());
                      });
                      if (!tabRefs.current.has(tabId)) break;
                      // Guard against busy loop if the iframe is genuinely
                      // unavailable and startSelector returns null synchronously.
                      consecutiveImmediateNulls += 1;
                      if (consecutiveImmediateNulls >= 5) break;
                    }
                  } finally {
                    setIsSelecting(false);
                    userCancelledSelectionRef.current = false;
                  }
                };
                const stateClass = isSelecting
                  ? 'bg-status-success-success-transparent-v2 text-black-clear-65-v2'
                  : isDisabled
                    ? 'bg-background-deck-leftbutton-v2 text-black-clear-35-v2 cursor-not-allowed'
                    : 'bg-background-deck-leftbutton-v2 text-black-clear-65-v2 hover:bg-background-deck-leftbutton-v2';
                  return (
                    <Tooltip content={tooltip} closeDelay={0} placement='top'>
                      <button
                        type='button'
                        disabled={isDisabled}
                        onClick={handleClick}
                        className={clsx(
                          'flex h-8 items-center justify-center gap-[4px] rounded-[8px] px-[10px] py-[5px] text-[14px] font-normal leading-[22px] transition-colors',
                          stateClass,
                        )}
                      >
                        <SelectModeIcon size={16} className='shrink-0' />
                        <span>
                          <Trans>Select</Trans>
                        </span>
                      </button>
                    </Tooltip>
                  );
                })()}
              {browserCapabilities.devTools && (
                <IconButton
                  icon={<TerminalIcon size={16} className='text-black-clear-65-v2' />}
                  size='md'
                  className='size-8 rounded-[8px] bg-background-deck-leftbutton-v2 p-2 data-[hover=true]:bg-background-deck-leftbutton-v2'
                  tooltip={t`Open DevTools`}
                  placement='top'
                  isDisabled={isPending}
                  onPress={() => {
                    logBrowserPanelClick('open_devtools', activeState?.currentUrl ?? '');
                    activeTab && tabRefs.current.get(activeTab.id)?.openDevTools();
                  }}
                />
              )}

              {browserCapabilities.devTools && (
                <Popover
                  isOpen={isImportMenuOpen}
                  onOpenChange={setIsImportMenuOpen}
                  placement='bottom-end'
                  triggerScaleOnOpen={false}
                >
                  <PopoverTrigger>
                    <IconButton
                      icon={<MoreIcon size={16} className='text-black-clear-65-v2' />}
                      size='md'
                      className='size-8 rounded-[8px] bg-background-deck-leftbutton-v2 p-2 data-[hover=true]:bg-background-deck-leftbutton-v2'
                      tooltip={t`More browser actions`}
                      placement='top-end'
                      onPress={() =>
                        logBrowserPanelClick('more', activeState?.currentUrl ?? '')
                      }
                    />
                  </PopoverTrigger>
                  <MenuPopoverContent
                    contentClassName='!min-w-0'
                    className='min-w-0 px-1'
                  >
                    <MenuItem
                      label={t`History`}
                      labelClassName='text-[14px] leading-[22px]'
                      className='px-[10px]'
                      tooltip={t`Browsing history of the browser`}
                      onClick={handleOpenHistory}
                    />
                    <MenuItem
                      label={t`Import cookies`}
                      labelClassName='text-[14px] leading-[22px]'
                      className='px-[10px]'
                      tooltip={t`Sync Chrome login state to the built-in browser`}
                      onClick={handleImportCookies}
                    />
                    <MenuItem
                      label={t`Clear cookies`}
                      labelClassName='text-[14px] leading-[22px]'
                      className='px-[10px]'
                      tooltip={t`Clear cookies and login state of the built-in browser`}
                      onClick={handleClearCookies}
                    />
                  </MenuPopoverContent>
                </Popover>
              )}
            </div>
          </BrowserToolbar>
        )}
        {/* Content row: webview stack + resizable history side panel (docked right,
            below the toolbar, mirroring the workbench file-tree sizing rules). */}
        <div className='min-h-0 min-w-0 flex-1'>
          <SplitPanelView panel={historySplitPanel}>
            {key =>
              key === 'content' ? (
                /* Webview stack — keep one stable parent chain so viewport and history changes do not remount tabs. */
                <div className='flex h-full min-h-0 min-w-0'>
                  <BrowserContentFrame
                    viewportSpec={viewportSpec}
                    contentClassName={contentClassName ?? 'bg-background-manager-background-v2'}
                    framedBackgroundClassName='bg-background-manager-background-v2'
                    loadingOverlay={
                      activeLoadingOverlay ??
                      activeEmptyPreviewOverlay ??
                      pendingNewTabOverlay ??
                      activeBlankPageOverlay
                    }
                  >
                    {tabRenderNodes}
                  </BrowserContentFrame>
                </div>
              ) : (
                <div className='h-full border-l-[0.5px] border-black-clear-10-v2'>
                  <BrowserHistoryView
                    entries={history}
                    onOpen={handleOpenHistoryEntry}
                    onRemove={handleRemoveHistory}
                    onClear={handleClearHistory}
                    onClose={handleCloseHistory}
                  />
                </div>
              )
            }
          </SplitPanelView>
        </div>
        <BrowserDataImportModal
          isOpen={isImportModalOpen}
          webContentsId={activeTab ? tabRefs.current.get(activeTab.id)?.getWebContentsId() : undefined}
          onClose={() => setIsImportModalOpen(false)}
        />
        <Modal
          isOpen={isClearCookiesModalOpen}
          onClose={() => {
            if (!isClearingCookies) setIsClearCookiesModalOpen(false);
          }}
          isDismissable={!isClearingCookies}
          isKeyboardDismissDisabled={isClearingCookies}
          showCloseButton
          header={<Trans>Clear cookies?</Trans>}
          footerContent={
            <div className='flex w-full items-center justify-end gap-2'>
              <Button
                variant='secondary'
                size={32}
                isDisabled={isClearingCookies}
                onPress={() => setIsClearCookiesModalOpen(false)}
              >
                <Trans>Cancel</Trans>
              </Button>
              <Button
                variant='danger'
                size={32}
                isLoading={isClearingCookies}
                isDisabled={isClearingCookies}
                onPress={() => void handleConfirmClearCookies()}
              >
                <Trans>Clear cookies</Trans>
              </Button>
            </div>
          }
          className='w-[480px] max-w-[calc(100vw-32px)]'
          classNames={{
            base: 'border-[0.5px] border-black-clear-10-v2',
            body: 'min-h-0 max-h-none overflow-visible pt-3',
            wrapper: 'items-center justify-center',
          }}
        >
          <p className='text-[13px] leading-5 text-black-clear-65-v2'>
            <Trans>You will be signed out of websites in the built-in browser.</Trans>
          </p>
        </Modal>
      </div>
    );
  },
);

BrowserEditorPane.displayName = 'BrowserEditorPane';
