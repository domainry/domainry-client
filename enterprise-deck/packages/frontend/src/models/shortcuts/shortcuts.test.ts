import { describe, expect, it, vi } from 'vitest';

import { isMac } from '../../utils/platform';
import { ShortcutController } from './ShortcutController';
import { defaultShortcuts, getExtensionShortcutDefinitions } from './shortcuts';

describe('extension shortcut definitions', () => {
  it.each([
    {
      isMacPlatform: true,
      expected: [
        {
          command: 'workbench.detailPanel.newFiles',
          key: 'cmd+alt+f',
          compactHint: '⌥⌘F',
        },
        {
          command: 'workbench.detailPanel.newBrowser',
          key: 'cmd+alt+b',
          compactHint: '⌥⌘B',
        },
        {
          command: 'workbench.detailPanel.newPublished',
          key: 'cmd+alt+p',
          compactHint: '⌥⌘P',
        },
      ],
    },
    {
      isMacPlatform: false,
      expected: [
        {
          command: 'workbench.detailPanel.newFiles',
          key: 'ctrl+alt+f',
          compactHint: 'Ctrl+Alt+F',
        },
        {
          command: 'workbench.detailPanel.newBrowser',
          key: 'ctrl+alt+b',
          compactHint: 'Ctrl+Alt+B',
        },
        {
          command: 'workbench.detailPanel.newPublished',
          key: 'ctrl+alt+p',
          compactHint: 'Ctrl+Alt+P',
        },
      ],
    },
  ])('builds canonical bindings and hints for mac=$isMacPlatform', ({
    isMacPlatform,
    expected,
  }) => {
    expect(getExtensionShortcutDefinitions(isMacPlatform)).toEqual(expected);
  });

  it('registers the current-platform canonical definitions', () => {
    for (const { command, key } of getExtensionShortcutDefinitions(isMac())) {
      expect(defaultShortcuts.find(binding => binding.command === command)).toEqual({ command, key });
    }
  });

  it('registers the global search shortcut', () => {
    expect(
      defaultShortcuts.find(binding => binding.command === 'workbench.action.globalSearch'),
    ).toEqual({
      command: 'workbench.action.globalSearch',
      key: isMac() ? 'cmd+k' : 'ctrl+k',
    });
  });
});

describe('ShortcutController', () => {
  const createSidebarEvent = () => {
    const mac = isMac();
    const event = new KeyboardEvent('keydown', {
      key: 'b',
      metaKey: mac,
      ctrlKey: !mac,
      cancelable: true,
    });
    Object.defineProperty(event, 'which', { value: 'B'.charCodeAt(0) });
    return event;
  };

  it('does not consume a binding without an active command handler', () => {
    const controller = new ShortcutController();
    const event = createSidebarEvent();

    controller.handleDocumentKeyDown(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('dispatches and consumes a binding with an active command handler', () => {
    const controller = new ShortcutController();
    const handler = vi.fn();
    const dispose = controller.listenCommand('workbench.sidebar.toggle', handler);
    const event = createSidebarEvent();

    try {
      controller.handleDocumentKeyDown(event);

      expect(event.defaultPrevented).toBe(true);
      expect(handler).toHaveBeenCalledOnce();
    } finally {
      dispose();
    }
  });
});
