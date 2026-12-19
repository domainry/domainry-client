import { describe, expect, it } from 'vitest';

import { KeyboardShortcutExtension } from './KeyboardShortcutExtension';

function getShortcuts(options: {
  restoreLastRemovedImageAttachment?: () => boolean;
  onSteer?: () => void;
}) {
  const extension = KeyboardShortcutExtension.configure({
    onSend: () => {},
    enterMode: 'send',
    ...options,
  });
  return extension.config.addKeyboardShortcuts?.bind(extension)();
}

describe('KeyboardShortcutExtension', () => {
  it('does not intercept Mod-z when editor has text content', () => {
    let restoreCalled = false;
    const shortcuts = getShortcuts({
      restoreLastRemovedImageAttachment: () => {
        restoreCalled = true;
        return true;
      },
    });

    const handled = shortcuts?.['Mod-z']?.({
      editor: {
        isEmpty: false,
        state: { selection: { empty: true, from: 1 } },
      },
    } as never);

    expect(handled).toBe(false);
    expect(restoreCalled).toBe(false);
  });

  it('restores image attachment on Mod-z only when editor is empty at start', () => {
    const shortcuts = getShortcuts({
      restoreLastRemovedImageAttachment: () => true,
    });

    const handled = shortcuts?.['Mod-z']?.({
      editor: {
        isEmpty: true,
        state: { selection: { empty: true, from: 1 } },
      },
    } as never);

    expect(handled).toBe(true);
  });

  it('uses Mod-Shift-Enter for a one-off steer send', () => {
    let steerCalled = false;
    const shortcuts = getShortcuts({
      onSteer: () => {
        steerCalled = true;
      },
    });

    const handled = shortcuts?.['Mod-Shift-Enter']?.({} as never);

    expect(handled).toBe(true);
    expect(steerCalled).toBe(true);
  });
});
