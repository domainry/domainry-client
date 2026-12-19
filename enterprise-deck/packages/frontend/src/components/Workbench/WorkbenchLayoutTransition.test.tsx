import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useWorkbenchLayoutTransition,
  useWorkbenchSidebarTransition,
  WorkbenchLayoutTransition,
  WorkbenchLayoutTransitionScope,
  WorkbenchSidebarTransitionScope,
} from './WorkbenchLayoutTransition';

describe('WorkbenchLayoutTransition lifecycle', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('keeps business children mounted when transitions are enabled or disabled', () => {
    let mountCount = 0;

    function BusinessSurface() {
      useEffect(() => {
        mountCount += 1;
      }, []);
      return <div>Business surface</div>;
    }

    const render = (enabled: boolean) => {
      root.render(
        <WorkbenchLayoutTransition enabled={enabled} controls={null} canTransition={true}>
          <WorkbenchSidebarTransitionScope>
            <BusinessSurface />
          </WorkbenchSidebarTransitionScope>
        </WorkbenchLayoutTransition>,
      );
    };

    act(() => render(true));
    act(() => render(false));
    act(() => render(true));

    expect(mountCount).toBe(1);
  });

  it('still commits the business update when the transition API is unavailable', () => {
    const update = vi.fn();

    function Trigger() {
      const runTransition = useWorkbenchSidebarTransition();
      return (
        <button type='button' onClick={() => runTransition(update)}>
          Toggle
        </button>
      );
    }

    act(() => {
      root.render(
        <WorkbenchLayoutTransition enabled={true} controls={null} canTransition={true}>
          <WorkbenchSidebarTransitionScope>
            <Trigger />
          </WorkbenchSidebarTransitionScope>
        </WorkbenchLayoutTransition>,
      );
    });

    act(() => {
      container.querySelector('button')?.click();
    });

    expect(update).toHaveBeenCalledOnce();
  });

  it('cancels an active transition when switching to stack mode', () => {
    const skipTransition = vi.fn();

    function Trigger() {
      const runTransition = useWorkbenchSidebarTransition();
      return (
        <button type='button' onClick={() => runTransition(() => undefined)}>
          Toggle
        </button>
      );
    }

    const render = (enabled: boolean) => {
      root.render(
        <WorkbenchLayoutTransition enabled={enabled} controls={null} canTransition={true}>
          <WorkbenchSidebarTransitionScope>
            <Trigger />
          </WorkbenchSidebarTransitionScope>
        </WorkbenchLayoutTransition>,
      );
    };

    act(() => render(true));
    const scope = container.querySelector('.workbench-sidebar-transition') as HTMLDivElement & {
      startViewTransition: (update: ViewTransitionUpdateCallback) => ViewTransition;
    };
    scope.startViewTransition = update => {
      update();
      return {
        ready: Promise.resolve(),
        finished: new Promise(() => undefined),
        skipTransition,
      } as ViewTransition;
    };

    act(() => {
      container.querySelector('button')?.click();
    });
    act(() => render(false));

    expect(skipTransition).toHaveBeenCalledOnce();
    expect(scope.hasAttribute('data-sidebar-layout-transition-active')).toBe(false);
  });

  it('releases prepared main layout state when the detail transition finishes', async () => {
    let resolveReady: (() => void) | undefined;
    let resolveFinished: (() => void) | undefined;
    const ready = new Promise<void>(resolve => {
      resolveReady = resolve;
    });
    const finished = new Promise<void>(resolve => {
      resolveFinished = resolve;
    });

    function Trigger() {
      const runTransition = useWorkbenchLayoutTransition();
      return (
        <button type='button' onClick={() => runTransition(() => undefined)}>
          Toggle
        </button>
      );
    }

    act(() => {
      root.render(
        <WorkbenchLayoutTransition enabled={true} controls={null} canTransition={true}>
          <WorkbenchLayoutTransitionScope>
            <div data-pane-key='main' style={{ left: 24, width: 480 }}>
              <Trigger />
            </div>
          </WorkbenchLayoutTransitionScope>
        </WorkbenchLayoutTransition>,
      );
    });

    const scope = container.querySelector('.workbench-layout-transition') as HTMLDivElement & {
      startViewTransition: (update: ViewTransitionUpdateCallback) => ViewTransition;
    };
    scope.startViewTransition = update => {
      update();
      return {
        ready,
        finished,
        skipTransition: vi.fn(),
      } as ViewTransition;
    };

    act(() => {
      container.querySelector('button')?.click();
    });

    expect(scope.hasAttribute('data-layout-transition-active')).toBe(true);
    expect(scope.hasAttribute('data-layout-transition-ready')).toBe(false);
    expect(scope.style.getPropertyValue('--workbench-main-pane-left-before-transition')).toBe(
      '24px',
    );
    expect(scope.style.getPropertyValue('--workbench-main-pane-width-before-transition')).toBe(
      '480px',
    );

    await act(async () => {
      resolveReady?.();
      await ready;
    });
    expect(scope.hasAttribute('data-layout-transition-ready')).toBe(true);

    await act(async () => {
      resolveFinished?.();
      await finished;
    });
    expect(scope.hasAttribute('data-layout-transition-active')).toBe(false);
    expect(scope.hasAttribute('data-layout-transition-ready')).toBe(false);
    expect(scope.style.getPropertyValue('--workbench-main-pane-left-before-transition')).toBe('');
    expect(scope.style.getPropertyValue('--workbench-main-pane-width-before-transition')).toBe('');
  });
});
