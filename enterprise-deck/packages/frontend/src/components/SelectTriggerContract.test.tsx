import { SelectWithTestId as Select, SelectItem } from '@verdent/design';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('Select trigger test id contract', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    if (!globalThis.CSS?.escape) {
      Object.defineProperty(globalThis, 'CSS', {
        configurable: true,
        value: { ...globalThis.CSS, escape: (value: string) => value },
      });
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('places triggerTestId on the interactive trigger and removes it when unset', async () => {
    await act(async () => {
      root.render(
        <Select aria-label='Contract select' triggerTestId='contract-select-trigger'>
          <SelectItem key='first'>First</SelectItem>
        </Select>,
      );
    });

    const trigger = document.querySelector<HTMLElement>('[data-testid="contract-select-trigger"]');
    expect(trigger).not.toBeNull();
    expect(trigger?.matches('button,[role="combobox"]')).toBe(true);

    await act(async () => {
      trigger?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();

    await act(async () => {
      root.render(
        <Select aria-label='Contract select'>
          <SelectItem key='first'>First</SelectItem>
        </Select>,
      );
    });
    expect(document.querySelector('[data-testid="contract-select-trigger"]')).toBeNull();
  });
});
