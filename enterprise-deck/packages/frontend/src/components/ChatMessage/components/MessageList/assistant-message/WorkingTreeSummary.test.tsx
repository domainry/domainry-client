import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkingTreeSummary } from './WorkingTreeSummary';

describe('WorkingTreeSummary', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('uses the project process-summary row while keeping the manager duration label', async () => {
    const onToggle = vi.fn();

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <WorkingTreeSummary durationMs={44_000} isCollapsed onToggle={onToggle} />
        </I18nProvider>,
      );
    });

    const button = container.querySelector('button');
    const chevron = button?.querySelector('svg');

    expect(button?.textContent).toBe('Worked for 44s');
    expect(button?.classList.contains('border-b-[0.5px]')).toBe(true);
    expect(button?.classList.contains('border-border-clear-10-6-v2')).toBe(true);
    expect(button?.classList.contains('text-sm')).toBe(true);
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(chevron?.getAttribute('width')).toBe('14');

    await act(async () => {
      button?.click();
    });

    expect(onToggle).toHaveBeenCalledOnce();
  });
});
