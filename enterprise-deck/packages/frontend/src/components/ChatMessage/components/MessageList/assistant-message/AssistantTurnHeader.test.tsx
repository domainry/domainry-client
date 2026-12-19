import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssistantTurnHeader } from './AssistantTurnHeader';

const chatMessageContextState = vi.hoisted(() => ({ managerMode: false }));

vi.mock('@/components/HomePage/ChannelTypeIcon', () => ({
  ChannelTypeIcon: () => <div data-testid='channel-icon' />,
}));

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid='shiny-text'>{children}</div>
  ),
}));

vi.mock('@/models/AppController', () => ({
  appController: { agentModels: [] },
}));

vi.mock('@/models/PersonalizationStore', () => ({
  personalizationStore: {
    roleName: 'Manager',
    avatarColor: 'green',
    customAvatar: '',
  },
}));

vi.mock('../../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    session: { id: 'session-1', name: 'Session', gatewayChannelId: null },
    managerMode: chatMessageContextState.managerMode,
    managerSession: undefined,
    sessionRoleName: 'Manager',
  }),
}));

vi.mock('./AssistantAvatar', () => ({
  AssistantAvatar: () => <div data-testid='assistant-avatar' />,
}));

describe('AssistantTurnHeader', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    i18n.activate('en', {});
    chatMessageContextState.managerMode = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.clearAllMocks();
  });

  it.each([
    { surface: 'Project', managerMode: false, displayName: 'Verdent' },
    { surface: 'Manager', managerMode: true, displayName: 'Manager' },
  ])(
    'shows generating immediately for a wip turn in $surface before process content starts',
    ({ managerMode, displayName }) => {
      chatMessageContextState.managerMode = managerMode;

      act(() => {
        root.render(
          <I18nProvider i18n={i18n}>
            <AssistantTurnHeader turnWip />
          </I18nProvider>,
        );
      });

      expect(container.querySelector('[data-testid="assistant-avatar"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="initial-request-loading"]')).not.toBeNull();
      expect(container.textContent).toContain(`${displayName} Generating`);

      act(() => {
        root.render(
          <I18nProvider i18n={i18n}>
            <AssistantTurnHeader turnWip hasVisibleProcessContent />
          </I18nProvider>,
        );
      });

      expect(container.querySelector('[data-testid="initial-request-loading"]')).toBeNull();
      expect(container.textContent).toBe(displayName);
    },
  );
});
