import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { AgentWorkingTreeWorkingInfoMessage } from '@verdent/shared';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkingInfoItem } from './WorkingInfoItem';

vi.mock('@verdent/design/icons', () => ({
  HintiLineIcon: () => <span data-testid='hint-icon' />,
}));

vi.mock('../../error/ByokApiErrorCard', () => ({
  ByokApiErrorCard: () => <div />,
}));

vi.mock('../../error/byokErrorUtils', () => ({
  isByokApiError: () => false,
}));

describe('WorkingInfoItem compact status', () => {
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

  const renderWorkingInfo = async (message: AgentWorkingTreeWorkingInfoMessage) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <WorkingInfoItem message={message} />
        </I18nProvider>,
      );
    });
  };

  it('shows cancellation text for cancelled compact_end', async () => {
    await renderWorkingInfo({
      id: 'workingInfo-cancelled',
      type: 'workingInfo',
      info: {
        type: 'compact_end',
        text: 'Compression cancelled.',
      },
    } as AgentWorkingTreeWorkingInfoMessage);

    expect(container.textContent).toContain('Compression cancelled.');
  });

  it('renders compact cancellation as body text without hint icon', async () => {
    await renderWorkingInfo({
      id: 'workingInfo-cancelled-style',
      type: 'workingInfo',
      info: {
        type: 'compact_end',
        text: 'Compression cancelled.',
      },
    } as AgentWorkingTreeWorkingInfoMessage);

    expect(container.querySelector('[data-testid="hint-icon"]')).toBeNull();
    const textEl = container.querySelector('div.text-sm.text-black-clear-85-v2');
    expect(textEl?.textContent).toContain('Compression cancelled.');
  });

  it('keeps hint icon for regular compact_end', async () => {
    await renderWorkingInfo({
      id: 'workingInfo-complete-icon',
      type: 'workingInfo',
      info: {
        type: 'compact_end',
      },
    } as AgentWorkingTreeWorkingInfoMessage);

    expect(container.querySelector('[data-testid="hint-icon"]')).not.toBeNull();
  });

  it('keeps success text for regular compact_end', async () => {
    await renderWorkingInfo({
      id: 'workingInfo-complete',
      type: 'workingInfo',
      info: {
        type: 'compact_end',
      },
    } as AgentWorkingTreeWorkingInfoMessage);

    expect(container.textContent).toContain('Conversation compacted.');
  });
});
