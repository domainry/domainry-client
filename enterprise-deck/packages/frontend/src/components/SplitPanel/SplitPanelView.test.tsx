import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SplitPanel } from './SplitPanel';
import { SplitPanelView } from './SplitPanelView';

class ResizeObserverMock {
  observe = vi.fn();
  disconnect = vi.fn();
}

describe('SplitPanelView pane lifecycle', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('keeps pane children mounted when switching between split and stack modes', () => {
    const panel = new SplitPanel({
      panes: [
        { key: 'sidebar', unit: 'px', size: 200, min: 200, stackOverlay: true },
        { key: 'main', unit: 'ratio', size: 1, min: 320 },
      ],
    });
    panel.layout(800);
    let mainMountCount = 0;

    function MainPane() {
      useEffect(() => {
        mainMountCount += 1;
      }, []);
      return <div data-testid='main-pane'>Main</div>;
    }

    act(() => {
      root.render(
        <SplitPanelView
          panel={panel}
          paneGroup={{
            keys: ['main'],
            render: panes => <div data-testid='main-pane-group'>{panes}</div>,
          }}
        >
          {key => (key === 'main' ? <MainPane /> : <div>Sidebar</div>)}
        </SplitPanelView>,
      );
    });

    expect(mainMountCount).toBe(1);
    expect(container.querySelector('[data-testid="main-pane-group"] [data-pane-key="main"]'))
      .not.toBeNull();
    expect(container.querySelector('[data-mode="split"]')).not.toBeNull();

    act(() => panel.setMode('stack'));
    expect(mainMountCount).toBe(1);
    expect(container.querySelector('[data-mode="stack"]')).not.toBeNull();

    act(() => panel.setMode('split'));
    expect(mainMountCount).toBe(1);
    expect(container.querySelector('[data-mode="split"]')).not.toBeNull();
  });
});
