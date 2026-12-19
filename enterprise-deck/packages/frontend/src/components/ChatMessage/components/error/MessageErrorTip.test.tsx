import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  chatErrorProps: undefined as Record<string, unknown> | undefined,
}));

vi.mock('../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    project: { id: 'project-1' },
    session: { id: 'session-1' },
    chatboxRef: { current: null },
    telemetryPage: 'chat',
  }),
}));

vi.mock('./ByokApiErrorCard', () => ({
  ByokApiErrorCard: ({ error }: { error: string }) => <div>BYOK: {error}</div>,
}));

vi.mock('./ChatErrorTip', () => ({
  ChatErrorTip: (props: Record<string, unknown>) => {
    state.chatErrorProps = props;
    return <div>Chat error tip</div>;
  },
}));

import { MessageErrorTip } from './MessageErrorTip';

describe('MessageErrorTip', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    state.chatErrorProps = undefined;
    i18n.activate('en', {});
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = async (
    code: Parameters<typeof MessageErrorTip>[0]['code'],
    isLatestMessage = true,
    detail?: string,
  ) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <MessageErrorTip
            code={code}
            detail={detail}
            isLatestMessage={isLatestMessage}
          />
        </I18nProvider>,
      );
    });
  };

  it('delegates Enterprise credit errors to ChatErrorTip with actions on the latest turn', async () => {
    await render('CREDITS_EXHAUSTED');

    expect(container.textContent).toContain('Chat error tip');
    expect(state.chatErrorProps).toMatchObject({
      code: 'CREDITS_EXHAUSTED',
      actionButtonVisible: true,
      telemetryPage: 'chat',
    });
  });

  it('keeps the error message but hides actions on an older turn', async () => {
    await render('CREDITS_EXHAUSTED', false);

    expect(state.chatErrorProps).toMatchObject({
      code: 'CREDITS_EXHAUSTED',
      actionButtonVisible: false,
    });
  });

  it('renders BYOK errors only for the latest turn', async () => {
    await render('BYOK_UPSTREAM_PROVIDER_ERROR', true, 'provider rejected key');
    expect(container.textContent).toContain('BYOK: provider rejected key');

    await render('BYOK_UPSTREAM_PROVIDER_ERROR', false, 'provider rejected key');
    expect(container.textContent).not.toContain('BYOK');
  });

  it('does not render prompt-cache diagnostics in the user feed', async () => {
    await render('PROMPT_CACHE_DIAGNOSTIC_ERROR', true, 'development diagnostic');

    expect(container.innerHTML).toBe('');
    expect(state.chatErrorProps).toBeUndefined();
  });
});
