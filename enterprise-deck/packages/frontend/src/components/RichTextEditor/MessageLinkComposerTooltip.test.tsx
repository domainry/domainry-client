import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EditorController } from './EditorController';
import { MessageLinkComposerTooltip } from './MessageLinkComposerTooltip';

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { locale: 'en' } }),
}));

vi.mock('@verdent/design/v2', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
}));

describe('MessageLinkComposerTooltip', () => {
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
  });

  it('binds only while the editor view is mounted and rebinds after remount', () => {
    const editorElement = document.createElement('div');
    const addEventListener = vi.spyOn(editorElement, 'addEventListener');
    const removeEventListener = vi.spyOn(editorElement, 'removeEventListener');
    const listeners = new Map<string, Set<() => void>>();
    let mounted = false;
    const emit = (event: string) => {
      for (const listener of listeners.get(event) ?? []) listener();
    };
    const editor = {
      get isDestroyed() {
        return !mounted;
      },
      get view() {
        if (!mounted) {
          throw new Error(
            "[tiptap error]: The editor view is not available. Cannot access view['dom']. The editor may not be mounted yet.",
          );
        }
        return { dom: editorElement, composing: false };
      },
      on: vi.fn((event: string, listener: () => void) => {
        const eventListeners = listeners.get(event) ?? new Set();
        eventListeners.add(listener);
        listeners.set(event, eventListeners);
      }),
      off: vi.fn((event: string, listener: () => void) => {
        listeners.get(event)?.delete(listener);
      }),
    };
    const controller = { editor } as unknown as EditorController;

    expect(() => {
      act(() => root.render(<MessageLinkComposerTooltip controller={controller} />));
    }).not.toThrow();
    expect(addEventListener).not.toHaveBeenCalled();

    mounted = true;
    act(() => emit('mount'));
    expect(addEventListener).toHaveBeenCalledWith('mousemove', expect.any(Function));

    mounted = false;
    act(() => emit('unmount'));
    expect(removeEventListener).toHaveBeenCalledWith('mousemove', expect.any(Function));

    mounted = true;
    act(() => emit('mount'));
    expect(addEventListener.mock.calls.filter(([event]) => event === 'mousemove')).toHaveLength(2);
  });
});
