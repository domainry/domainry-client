import { act, forwardRef, type ReactNode, useImperativeHandle } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@lingui/react', () => ({
  useLingui: vi.fn(),
  Trans: ({ children, id }: { children?: ReactNode; id?: string }) => children ?? id ?? null,
}));
vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children?: ReactNode }) => children,
}));

vi.mock('@verdent/app-shared-ui', () => ({
  BrowserAddressBar: ({ refreshAction }: { refreshAction?: ReactNode }) => <>{refreshAction}</>,
  BrowserContentFrame: ({
    children,
    loadingOverlay,
  }: {
    children?: ReactNode;
    loadingOverlay?: ReactNode;
  }) => (
    <div data-browser-content-frame>
      {children}
      {loadingOverlay}
    </div>
  ),
  BrowserToolbar: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  BrowserViewportSwitcher: () => null,
  BrowserToolbarIconButton: ({ testId }: { testId?: string }) => <button data-testid={testId} />,
}));

vi.mock('@verdent/design', () => ({
  Button: ({ children }: { children?: ReactNode }) => <button>{children}</button>,
  Modal: ({ children }: { children?: ReactNode }) => <>{children}</>,
  ModalContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Switch: () => null,
  cn: (...values: Array<string | undefined>) => values.filter(Boolean).join(' '),
  Tooltip: ({ children }: { children?: ReactNode }) => children,
}));

vi.mock('@verdent/design/icons', () => {
  const Icon = () => null;
  return {
    AheadIcon: Icon,
    BackIcon: Icon,
    ClosureIcon: Icon,
    CookieIcon: Icon,
    DeleteIcon: Icon,
    EarthIcon: Icon,
    Website3Icon: Icon,
    GoogleColorIcon: Icon,
    IncreaseIcon: Icon,
    HistoryIcon: Icon,
    JumpIcon: Icon,
    MoreIcon: Icon,
    RefreshIcon: Icon,
    SearchIcon: Icon,
    SelectModeIcon: Icon,
    TerminalIcon: Icon,
  };
});

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children }: { children?: ReactNode }) => <button>{children}</button>,
  IconButton: () => null,
  Input: () => null,
  Modal: () => null,
  Popover: ({ children }: { children?: ReactNode }) => children,
  PopoverContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children?: ReactNode }) => children,
  Tooltip: ({ children }: { children?: ReactNode }) => children,
  cn: (...values: Array<string | undefined>) => values.filter(Boolean).join(' '),
}));
vi.mock('../../AddToChat', () => ({ useAddToChatOptional: () => null }));
vi.mock('../../HomePage/logBrowser', () => ({ logBrowserPanelClick: vi.fn() }));
vi.mock('../../HorizontalScroll', () => ({
  HorizontalScroll: forwardRef<HTMLDivElement, { children?: ReactNode }>(({ children }, ref) => (
    <div ref={ref}>{children}</div>
  )),
}));
vi.mock('../../UploadRawData/UploadRawDataButton', () => ({ UploadRawDataButton: () => null }));

vi.mock('./BrowserPreviewTargetMenu', () => ({ BrowserPreviewTargetMenu: () => null }));
vi.mock('./BrowserFavicon', () => ({ BrowserFavicon: () => null }));
vi.mock('./useBrowserPreviewTargets', () => ({
  useBrowserPreviewTargets: () => ({ targets: [], isLoading: false }),
}));

const documentBrowserActions = vi.hoisted(() => ({ loadUrl: vi.fn(), reload: vi.fn() }));

vi.mock('./browser/desktop', () => {
  const BrowserTabView = forwardRef<
    {
      getWebContentsId: () => number | undefined;
      loadUrl: (url: string) => void;
      reload: () => void;
    },
    { initialUrl: string }
  >(({ initialUrl }, ref) => {
    useImperativeHandle(ref, () => ({
      getWebContentsId: () => undefined,
      loadUrl: documentBrowserActions.loadUrl,
      reload: documentBrowserActions.reload,
    }));
    return <div data-browser-tab-url={initialUrl} />;
  });
  return {
    BrowserTabView,
    browserCapabilities: {
      history: false,
      devTools: false,
      elementSelector: false,
      navEvents: false,
    },
    DEFAULT_BROWSER_TAB_TITLE: 'New tab',
    DEVICE_VIEWPORTS: {
      desktop: { width: null, height: null },
      mobile: { width: 390, height: 844 },
    },
    ensureProtocol: (url: string) =>
      url === 'about:blank' || /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`,
  };
});

import { setBrowserState } from '../../../services/editor/BrowserEditorStore';
import { BrowserEditorPane } from './BrowserEditorPane';

function createInput(projectId: number, managerSessionId?: string) {
  return {
    projectId,
    projectSource: 'local' as const,
    managerSessionId,
    setDisplayName: vi.fn(),
  };
}

function buildingOverlay() {
  return <div data-building-overlay>Building your app...</div>;
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('BrowserEditorPane empty preview overlay', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('shows the overlay when the browser scope has no usable URL', () => {
    act(() => {
      root.render(
        <BrowserEditorPane
          input={createInput(101) as never}
          emptyPreviewOverlay={buildingOverlay()}
        />,
      );
    });

    expect(container.querySelector('[data-preview-empty-overlay="true"]')).not.toBeNull();
    expect(container.textContent).toContain('Building your app...');
  });

  it('scopes browser controls by manager session when panes stay mounted together', () => {
    act(() => {
      root.render(
        <>
          <BrowserEditorPane input={createInput(106, 'manager-a') as never} />
          <BrowserEditorPane input={createInput(106, 'manager-b') as never} />
        </>,
      );
    });

    expect(
      container.querySelectorAll('[data-testid^="browser-preview-refresh-local:project:106::manager-"]'),
    ).toHaveLength(2);
    expect(container.querySelector('[data-testid="browser-preview-refresh-local:project:106::manager-a"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="browser-preview-refresh-local:project:106::manager-b"]')).not.toBeNull();
  });

  it('hides the overlay when any persisted tab has a usable URL', () => {
    setBrowserState('local:project:102', {
      tabs: [
        {
          id: 'preview-tab',
          url: 'https://preview.example.test',
          title: 'Preview',
          favicon: null,
        },
        { id: 'blank-tab', url: 'about:blank', title: 'New tab', favicon: null },
      ],
      activeTabId: 'blank-tab',
    });

    act(() => {
      root.render(
        <BrowserEditorPane
          input={createInput(102) as never}
          emptyPreviewOverlay={buildingOverlay()}
        />,
      );
    });

    expect(container.querySelector('[data-preview-empty-overlay="true"]')).toBeNull();
    expect(container.querySelector('[data-browser-tab-url="https://preview.example.test"]')).not.toBeNull();
  });

  it('keeps the preview loading overlay visible during an external recovery', () => {
    setBrowserState('local:project:108', {
      tabs: [
        {
          id: 'preview-tab',
          url: 'https://preview.example.test',
          title: 'Preview',
          favicon: null,
        },
      ],
      activeTabId: 'preview-tab',
    });

    act(() => {
      root.render(
        <BrowserEditorPane
          input={createInput(108) as never}
          loadingOverlay={buildingOverlay()}
          forceLoadingOverlay
        />,
      );
    });

    const overlay = container.querySelector('[data-preview-loading-overlay="true"]');
    expect(overlay).not.toBeNull();
    expect(overlay?.className).toContain('bg-background-manager-background-v2');
    expect(overlay?.querySelector('[data-building-overlay]')).not.toBeNull();
  });

  it('removes the overlay as soon as an external URL creates a preview tab', async () => {
    const input = createInput(103);

    act(() => {
      root.render(
        <BrowserEditorPane input={input as never} emptyPreviewOverlay={buildingOverlay()} />,
      );
    });
    expect(container.querySelector('[data-preview-empty-overlay="true"]')).not.toBeNull();

    await act(async () => {
      root.render(
        <BrowserEditorPane
          input={input as never}
          externalUrl='https://preview.example.test'
          externalNonce={1}
          emptyPreviewOverlay={buildingOverlay()}
        />,
      );
      await Promise.resolve();
    });

    expect(container.querySelector('[data-preview-empty-overlay="true"]')).toBeNull();
    expect(container.querySelector('[data-browser-tab-url="https://preview.example.test"]')).not.toBeNull();
  });

  it('reuses a source document across signed URLs and keeps different files in separate tabs', async () => {
    const input = createInput(703);
    documentBrowserActions.loadUrl.mockClear();
    documentBrowserActions.reload.mockClear();
    const render = async (resourceKey: string, url: string, nonce: number) => {
      await act(async () => {
        root.render(<BrowserEditorPane input={input as never} externalUrl={url}
          externalResourceKey={resourceKey} externalNonce={nonce} />);
        await Promise.resolve();
      });
    };
    await render('source:doc-a', 'https://filez.test/viewer?session=one#page=2', 1);
    expect(container.querySelectorAll('[data-browser-tab-url]')).toHaveLength(1);
    await render('source:doc-a', 'https://filez.test/viewer?session=two#page=2', 2);
    expect(container.querySelectorAll('[data-browser-tab-url]')).toHaveLength(1);
    expect(documentBrowserActions.loadUrl).not.toHaveBeenCalled();
    expect(documentBrowserActions.reload).not.toHaveBeenCalled();
    await render('source:doc-b', 'https://filez.test/viewer?session=other#page=1', 3);
    expect(container.querySelectorAll('[data-browser-tab-url]')).toHaveLength(2);
    await render('source:doc-a', 'https://filez.test/viewer?session=three#page=2', 4);
    expect(container.querySelectorAll('[data-browser-tab-url]')).toHaveLength(2);
    expect(documentBrowserActions.loadUrl).not.toHaveBeenCalled();
    expect(documentBrowserActions.reload).not.toHaveBeenCalled();
    await render('source:doc-a', 'https://filez.test/viewer?session=four#page=3', 5);
    expect(container.querySelectorAll('[data-browser-tab-url]')).toHaveLength(2);
    expect(documentBrowserActions.loadUrl).toHaveBeenCalledOnce();
    expect(documentBrowserActions.loadUrl).toHaveBeenCalledWith('https://filez.test/viewer?session=four#page=3');
  });

  it('opens a common website from the pending new-tab shortcuts', async () => {
    act(() => {
      root.render(<BrowserEditorPane input={createInput(105) as never} />);
    });

    const newTabButton = container.querySelector<HTMLButtonElement>('button[aria-label="New tab"]');
    expect(newTabButton).not.toBeNull();

    act(() => newTabButton?.click());
    expect(container.textContent).toContain('google.com');
    expect(container.textContent).toContain('youtube.com');
    expect(container.textContent).toContain('facebook.com');
    expect(container.textContent).toContain('instagram.com');

    const googleButton = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent === 'google.com',
    );
    await act(async () => {
      googleButton?.click();
      await Promise.resolve();
    });

    expect(container.querySelector('[data-browser-tab-url="https://www.google.com"]')).not.toBeNull();
  });

  it('drops persisted history tabs and keeps page tabs mounted', () => {
    setBrowserState('local:project:107', {
      tabs: [
        {
          id: 'page-tab',
          url: 'https://preview.example.test',
          title: 'Preview',
          favicon: null,
        },
        {
          id: 'history-tab',
          url: 'about:blank',
          title: 'History',
          favicon: null,
          kind: 'history',
        },
      ],
      activeTabId: 'page-tab',
    });

    act(() => {
      root.render(<BrowserEditorPane input={createInput(107) as never} />);
    });

    // History is a side panel now; the persisted history tab is not restored.
    expect(container.querySelector('[data-browser-tab-id="history-tab"]')).toBeNull();

    const pageTabView = container.querySelector(
      '[data-browser-tab-url="https://preview.example.test"]',
    );
    expect(pageTabView).not.toBeNull();
  });
});
