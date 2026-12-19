/** @vitest-environment jsdom */
import type { ChatTurnData } from '@verdent/shared';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ComposioDailyLimitBanner,
  ComposioDailyLimitBannerController,
  findComposioDailyLimitToolCallId,
} from './ComposioDailyLimitBanner';

const mocks = vi.hoisted(() => ({
  isFreeTrialUser: true,
  goToSubscriptionPage: vi.fn(),
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    user: {
      get isFreeTrialUser() {
        return mocks.isFreeTrialUser;
      },
    },
  },
}));

vi.mock('@/components/Subscription/subscribeHandler', () => ({
  goToSubscriptionPage: mocks.goToSubscriptionPage,
}));

type LimitTurn = Pick<ChatTurnData, 'agentWorkingTree'>;

function createTurn(options: {
  toolCallId?: string;
  toolName?: string;
  toolResult?: string;
  toolStatus?: 'streaming' | 'calling' | 'success' | 'error';
} = {}): LimitTurn {
  return {
    agentWorkingTree: {
      id: 'tree-1',
      todos: [],
      messages: [
        {
          id: options.toolCallId ?? 'tool-1',
          type: 'toolCall',
          toolName: options.toolName ?? 'composio_gmail_send_email',
          toolInput: {},
          toolStatus: options.toolStatus ?? 'error',
          toolResult:
            options.toolResult ??
            JSON.stringify({
              ok: false,
              error: {
                err_code: 101,
                err_msg: 'Daily plugin limit reached',
              },
            }),
        },
      ],
    },
  };
}

describe('findComposioDailyLimitToolCallId', () => {
  it('finds a failed Composio result with err_code 101', () => {
    expect(findComposioDailyLimitToolCallId(createTurn())).toBe('tool-1');
  });

  it.each([
    ['different tool', createTurn({ toolName: 'bash' })],
    [
      'legacy error_code field',
      createTurn({
        toolResult: JSON.stringify({ ok: false, error: { error_code: 101 } }),
      }),
    ],
    [
      'different error code',
      createTurn({
        toolResult: JSON.stringify({ ok: false, error: { err_code: 102 } }),
      }),
    ],
    ['successful tool call', createTurn({ toolStatus: 'success' })],
  ])('ignores %s', (_name, turn) => {
    expect(findComposioDailyLimitToolCallId(turn)).toBeNull();
  });
});

describe('ComposioDailyLimitBannerController', () => {
  it('dismisses only the current occurrence in the current session', () => {
    const controller = new ComposioDailyLimitBannerController();

    expect(controller.getVisibleOccurrenceId('session-1', createTurn(), true)).toBe(
      'session-1:tool-1',
    );
    controller.dismiss('session-1', 'session-1:tool-1');

    expect(controller.getVisibleOccurrenceId('session-1', createTurn(), true)).toBeNull();
    expect(controller.getVisibleOccurrenceId('session-2', createTurn(), true)).toBe(
      'session-2:tool-1',
    );
    expect(
      controller.getVisibleOccurrenceId(
        'session-1',
        createTurn({ toolCallId: 'tool-2' }),
        true,
      ),
    ).toBe('session-1:tool-2');
  });

  it('does not expose an occurrence for a paid user', () => {
    const controller = new ComposioDailyLimitBannerController();

    expect(controller.getVisibleOccurrenceId('session-1', createTurn(), false)).toBeNull();
  });
});

describe('ComposioDailyLimitBanner', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.activate('en', {});
    mocks.isFreeTrialUser = true;
    mocks.goToSubscriptionPage.mockReset();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('shows one banner for a free user and opens the upgrade page', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ComposioDailyLimitBanner sessionId='session-1' turn={createTurn()} />
        </I18nProvider>,
      );
    });

    expect(container.querySelectorAll('[data-testid="composio-daily-limit-banner"]')).toHaveLength(
      1,
    );
    expect(container.textContent).toContain('Connector usage has reached the daily limit of 1k.');

    const upgradeButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="composio-daily-limit-upgrade"]',
    );
    await act(async () => upgradeButton?.click());
    expect(mocks.goToSubscriptionPage).toHaveBeenCalledOnce();
  });

  it('does not show the banner for a paid user', async () => {
    mocks.isFreeTrialUser = false;

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ComposioDailyLimitBanner sessionId='session-1' turn={createTurn()} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="composio-daily-limit-banner"]')).toBeNull();
  });

  it('dismisses the current limit occurrence when Skip is pressed', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ComposioDailyLimitBanner sessionId='session-1' turn={createTurn()} />
        </I18nProvider>,
      );
    });

    const skipButton = container.querySelector<HTMLButtonElement>(
      '[data-testid="composio-daily-limit-skip"]',
    );
    await act(async () => skipButton?.click());

    expect(container.querySelector('[data-testid="composio-daily-limit-banner"]')).toBeNull();
  });

  it('does not carry a Skip dismissal into another session', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ComposioDailyLimitBanner sessionId='session-1' turn={createTurn()} />
        </I18nProvider>,
      );
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="composio-daily-limit-skip"]')
        ?.click();
    });

    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ComposioDailyLimitBanner sessionId='session-2' turn={createTurn()} />
        </I18nProvider>,
      );
    });

    expect(container.querySelector('[data-testid="composio-daily-limit-banner"]')).not.toBeNull();
  });
});
