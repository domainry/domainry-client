import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import React, { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <span data-testid='shiny-text'>{children}</span>
  ),
}));

import { ProcessDurationLabel } from './ProcessDurationLabel';
import { ProcessSummary } from './ProcessSummary';

describe('ProcessSummary interaction', () => {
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

  it('rotates the chevron from collapsed to expanded', async () => {
    const Harness = () => {
      const [isCollapsed, setIsCollapsed] = useState(true);
      return (
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            endTimestamp={null}
            status='success'
            isCollapsed={isCollapsed}
            canToggle
            onToggle={() => setIsCollapsed(value => !value)}
          />
        </I18nProvider>
      );
    };

    await act(async () => {
      root.render(<Harness />);
    });

    const button = container.querySelector('button');
    const chevron = button?.querySelector('svg');
    expect(button?.classList.contains('rounded-md')).toBe(false);
    expect(button?.classList.contains('border-b-[0.5px]')).toBe(true);
    expect(button?.classList.contains('border-border-clear-10-6-v2')).toBe(true);
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(chevron?.getAttribute('width')).toBe('14');
    expect(chevron?.classList.contains('rotate-90')).toBe(false);

    await act(async () => {
      button?.click();
    });

    expect(button?.getAttribute('aria-expanded')).toBe('true');
    expect(button?.querySelector('svg')?.classList.contains('rotate-90')).toBe(true);
  });

  it('removes the disclosure affordance when toggling is disabled', async () => {
    const onToggle = vi.fn();

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            endTimestamp={null}
            status='success'
            isCollapsed
            canToggle={false}
            onToggle={onToggle}
          />
        </I18nProvider>,
      );
    });

    const button = container.querySelector('button');
    expect(button?.disabled).toBe(true);
    expect(button?.hasAttribute('aria-expanded')).toBe(false);
    expect(button?.querySelector('svg')).toBeNull();

    await act(async () => {
      button?.click();
    });
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('keeps the shine effect on a collapsed running summary only', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            startTimestamp={Date.now() - 1000}
            endTimestamp={null}
            status='running'
            isCollapsed
            canToggle
            onToggle={() => {}}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="shiny-text"]')?.textContent).toContain(
      'Working for',
    );

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            startTimestamp={Date.now() - 1000}
            endTimestamp={null}
            status='running'
            isCollapsed={false}
            canToggle
            onToggle={() => {}}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="shiny-text"]')).toBeNull();
  });

  it('freezes the completed duration with the standard worked-for format', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            startTimestamp={1_000}
            endTimestamp={536_000}
            status='success'
            isCollapsed
            canToggle
            onToggle={() => {}}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('button')?.textContent).toContain(
      'Worked for 8min 55s',
    );
    expect(container.querySelector('[data-testid="shiny-text"]')).toBeNull();
  });

  it('resets the displayed duration when a new run starts', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            startTimestamp={1_000}
            endTimestamp={536_000}
            status='success'
            isCollapsed
            canToggle
            onToggle={() => {}}
          />
        </I18nProvider>,
      );
    });

    const newStartTimestamp = Date.now() - 1_000;
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessSummary
            startTimestamp={newStartTimestamp}
            endTimestamp={null}
            status='running'
            isCollapsed
            canToggle
            onToggle={() => {}}
          />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('button')?.textContent).toContain('Working for 1s');
    expect(container.querySelector('button')?.textContent).not.toContain('8min 55s');
  });

  it('uses review-specific copy for reviewer timing', async () => {
    const startTimestamp = Date.now() - 10_000;
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={null}
            status='running'
            animateWhileRunning
            subject='review'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Reviewing for 10s');

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={startTimestamp + 10_000}
            status='success'
            subject='review'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Reviewed for 10s');
  });

  it('maps task-update review running and success states', async () => {
    const startTimestamp = Date.now() - 10_000;
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={null}
            status='running'
            subject='task-updates'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Reviewing task updates for 10s');

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={startTimestamp + 10_000}
            status='success'
            subject='task-updates'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Reviewed task updates in 10s');

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={startTimestamp + 10_000}
            status='error'
            subject='task-updates'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Review failed');
  });

  it('uses complete copy when timing is unavailable', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            endTimestamp={null}
            status='running'
            subject='review'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Reviewing');
  });

  it('uses review-specific copy when the Reviewer fails', async () => {
    const startTimestamp = Date.now() - 10_000;
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ProcessDurationLabel
            startTimestamp={startTimestamp}
            endTimestamp={startTimestamp + 10_000}
            status='error'
            subject='review'
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toBe('Review failed');
  });
});
