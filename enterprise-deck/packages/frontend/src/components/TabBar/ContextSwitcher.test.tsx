import { I18nProvider } from '@lingui/react';
import { i18n } from '@lingui/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  appController: {
    user: {
      showContextSwitcher: true,
      accountSelectionPending: true,
      currentContext: { type: 'personal' as const },
    },
  },
}));

vi.mock('../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('./AccountSwitchIcon', () => ({
  AccountSwitchIcon: () => <span data-icon='account-switch' />,
}));

import { ContextSwitcher } from './ContextSwitcher';

describe('ContextSwitcher', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    i18n.loadAndActivate({
      locale: 'en',
      messages: {
        'Personal Plan': 'Personal Plan',
        'Team Plan': 'Team Plan',
      },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('still renders in the popover while account selection is pending', async () => {
    await act(async () => {
      root.render(
        <I18nProvider i18n={i18n}>
          <ContextSwitcher onOpenModal={vi.fn()} />
        </I18nProvider>,
      );
    });

    expect(container.textContent).toContain('Personal Plan');
    expect(container.querySelector('[data-icon="account-switch"]')).not.toBeNull();
  });
});
