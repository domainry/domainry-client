import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@verdent/design/v2', () => ({
  Button: ({ children, onPress }: { children: React.ReactNode; onPress: () => void }) => (
    <button type='button' onClick={onPress}>{children}</button>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  EarthIcon: () => null,
  HintiLineIcon: () => null,
  WarnLineIcon: () => null,
}));

vi.mock('../../../../models/AppController', () => ({
  appController: {
    managerSession: { session: undefined },
    openSettings: vi.fn(),
  },
}));

vi.mock('../../../../services/IPCService', () => ({
  ipcService: { client: { reloadApp: vi.fn() } },
}));

vi.mock('../MessageList/common/SolidToolWrapper', () => ({
  SolidToolWrapper: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('./EnterpriseCreditRequestModal', () => ({
  EnterpriseCreditRequestModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div>enterprise-credit-request-open</div> : null,
}));

import { ChatErrorTip } from './ChatErrorTip';

describe('ChatErrorTip Enterprise Credits', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.activate('en', {});
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = async (actionButtonVisible: boolean) => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ChatErrorTip
            code='CREDITS_EXHAUSTED'
            actionButtonVisible={actionButtonVisible}
            project={{} as never}
            session={undefined}
            chatboxRef={createRef()}
          />
        </I18nProvider>,
      );
    });
  };

  it('explains the Enterprise quota failure and opens the configured Credits request flow', async () => {
    await render(true);

    expect(container.textContent).toContain('Your Enterprise Credits are insufficient');
    const button = Array.from(container.querySelectorAll('button')).find(
      candidate => candidate.textContent === 'Request Credits',
    );
    expect(button).toBeDefined();

    await act(async () => button?.click());
    expect(container.textContent).toContain('enterprise-credit-request-open');
  });

  it('shows the reason without an action on an older turn', async () => {
    await render(false);

    expect(container.textContent).toContain('Your Enterprise Credits are insufficient');
    expect(container.querySelector('button')).toBeNull();
  });

  it('explains how to recover from an unavailable saved Knowledge scope', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ChatErrorTip
            code='KNOWLEDGE_SCOPE_UNAVAILABLE'
            actionButtonVisible
            project={{} as never}
            session={undefined}
            chatboxRef={createRef()}
          />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain(
      'The selected Knowledge scope is no longer available or you no longer have access.',
    );
    expect(container.textContent).toContain('Remove the old @ mention and select it again.');
    expect(container.querySelector('button')).toBeNull();
  });
});
