import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatTurnData } from '@verdent/shared';

const mockTurn: Pick<ChatTurnData, 'nextActions' | 'turnResult' | 'wip'> = {
  nextActions: [
    {
      action_type: 'next_prompts',
      data: {
        prompts: [{ prompt: 'Follow up with a concise implementation plan' }],
        plugins: ['slack'],
      },
    },
  ],
  turnResult: {
    statusCode: 'success',
  },
  wip: false,
};

const mockChatMessageContext = vi.hoisted(() => ({
  chatboxRef: {
    current: null as {
      send: ReturnType<typeof vi.fn>;
      editor?: { commands: { insertContent: ReturnType<typeof vi.fn> } };
      focus?: ReturnType<typeof vi.fn>;
    } | null,
  },
}));

const mockPluginAuthorization = vi.hoisted(() => ({
  requestSend: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/components/NextPromptPluginAuthorization/nextPromptPluginAuthorization', () => ({
  nextPromptPluginAuthorizationController: mockPluginAuthorization,
}));

vi.mock('./logNextAction', () => ({
  logNextActionClick: vi.fn(),
  logNextActionDisplay: vi.fn(),
}));

vi.mock('@/components/Motion', () => ({
  Motion: ({
    children,
    className,
  }: {
    children: React.ReactNode;
    className?: string;
  }) => <div className={className}>{children}</div>,
}));

vi.mock('@verdent/design/v2', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  IconButton: ({
    icon,
    tooltip,
    className,
    onClick,
    onKeyDown,
    onPress,
  }: {
    icon: React.ReactNode;
    tooltip?: string;
    className?: string;
    onClick?: React.MouseEventHandler<HTMLButtonElement>;
    onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
    onPress?: () => void;
  }) => (
    <button
      type='button'
      title={tooltip}
      aria-label={tooltip}
      className={className}
      onClick={event => {
        onClick?.(event);
        onPress?.();
      }}
      onKeyDown={onKeyDown}
    >
      {icon}
    </button>
  ),
}));

vi.mock('@/models/AppController', () => ({
  appController: {
    isPlannerEnabled: true,
    isReviewerEnabled: true,
    getProject: vi.fn(() => ({ id: 1 })),
  },
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    subagents: {
      findByName: vi.fn().mockResolvedValue(null),
    },
    nextAction: {
      record: vi.fn(),
    },
  },
}));

vi.mock('@/utils/createTabContext', () => ({
  createTabContextFromProject: vi.fn(),
}));

vi.mock('@/utils/ensureSkillInstalled', () => ({
  ensureSkillInstalled: vi.fn(),
}));

vi.mock('../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    chatboxRef: mockChatMessageContext.chatboxRef,
    session: { id: 1, projectId: 1, pendingTurns: [] },
    workspace: { id: 1, path: '/workspace' },
    project: {
      id: 1,
      activeSessionLayout: null,
      transport: {
        subagents: { findByName: vi.fn().mockResolvedValue(null) },
        nextAction: { record: vi.fn() },
        skills: {},
      },
    },
    managerMode: false,
  }),
}));

vi.mock('../context/ChatTurnItemContenxt', () => ({
  useChatTurnItem: () => mockTurn,
}));

describe('NextActionPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    i18n.activate('en', {});
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    mockChatMessageContext.chatboxRef.current = null;
    container.remove();
    vi.clearAllMocks();
  });

  it('keeps the edit icon visible directly before the send icon', async () => {
    const { NextActionPanel } = await import('./NextActionPanel');

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextActionPanel />
        </I18nProvider>,
      );
    });

    const promptButton = Array.from(container.querySelectorAll('[role="button"]')).find(button =>
      button.textContent?.includes('Follow up with a concise implementation plan'),
    );
    const editButton = container.querySelector('button[aria-label="Insert to input"]');
    const sendButton = container.querySelector('button[aria-label="Send"]');
    expect(editButton).not.toBeNull();
    expect(sendButton).not.toBeNull();
    expect(promptButton?.contains(editButton)).toBe(true);
    expect(promptButton?.contains(sendButton)).toBe(true);
    expect(editButton?.className).not.toContain('hidden');
    expect(editButton?.className).toContain('text-black-clear-45-v2');
    expect(sendButton?.className).toContain('text-black-clear-45-v2');
    expect(editButton?.className).toContain('data-[hover=true]:!bg-black-clear-4-v2');
    expect(sendButton?.className).toContain('data-[hover=true]:!bg-black-clear-4-v2');
    expect(promptButton?.className).toContain('py-[5px]');
    expect(editButton?.parentElement?.className).toContain('gap-2');
    expect(editButton?.nextElementSibling).toBe(sendButton);
  });

  it('sends exactly once when the send icon button is pressed', async () => {
    const { NextActionPanel } = await import('./NextActionPanel');

    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextActionPanel />
        </I18nProvider>,
      );
    });

    const sendButton = container.querySelector('button[aria-label="Send"]');
    act(() => {
      sendButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(mockPluginAuthorization.requestSend).toHaveBeenCalledOnce();
  });

  it('preserves the plugin id on prompt actions', async () => {
    const { buildNextActionItems } = await import('./NextActionPanel');

    expect(
      buildNextActionItems(
        [
          {
            action_type: 'next_prompts',
            data: {
              prompts: [
                { prompt: 'Send the result to Slack', plugin: 'slack' },
                { prompt: 'Run the tests' },
              ],
            },
          },
        ],
        {},
      ),
    ).toEqual([
      { type: 'prompt', prompt: 'Send the result to Slack', plugin: 'slack' },
      { type: 'prompt', prompt: 'Run the tests' },
    ]);
  });

  it('hides hosted integration prompts while preserving local suggestions', async () => {
    const { buildNextActionItems } = await import('./NextActionPanel');

    expect(
      buildNextActionItems(
        [
          {
            action_type: 'next_prompts',
            data: {
              prompts: [
                { prompt: 'Send the result to Slack', plugin: 'slack' },
                { prompt: 'Run the local tests' },
              ],
            },
          },
        ],
        { hostedIntegrationService: false },
      ),
    ).toEqual([{ type: 'prompt', prompt: 'Run the local tests' }]);
  });

  it('maps index-aligned plugin ids onto prompt actions', async () => {
    const { buildNextActionItems } = await import('./NextActionPanel');

    expect(
      buildNextActionItems(
        [
          {
            action_type: 'next_prompts',
            data: {
              prompts: [
                { prompt: 'Check the Linear connection' },
                { prompt: 'Run the tests' },
                { prompt: 'Deploy the app to Vercel' },
              ],
              plugins: ['linear', '', 'vercel'],
            },
          },
        ],
        {},
      ),
    ).toStrictEqual([
      {
        type: 'prompt',
        prompt: 'Check the Linear connection',
        reason: undefined,
        plugin: 'linear',
      },
      { type: 'prompt', prompt: 'Run the tests', reason: undefined, plugin: undefined },
      {
        type: 'prompt',
        prompt: 'Deploy the app to Vercel',
        reason: undefined,
        plugin: 'vercel',
      },
    ]);
  });

  it('routes plugin prompt clicks through the authorization controller', async () => {
    const { NextActionPanel } = await import('./NextActionPanel');
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextActionPanel />
        </I18nProvider>,
      );
    });

    const prompt = Array.from(container.querySelectorAll('[role="button"]')).find(button =>
      button.textContent?.includes('Follow up with a concise implementation plan'),
    );
    act(() => {
      prompt?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(mockPluginAuthorization.requestSend).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: '1',
        prompt: 'Follow up with a concise implementation plan',
        pluginId: 'slack',
        onSend: expect.any(Function),
      }),
    );
  });

  it('keeps an authorized prompt bound to the chatbox that initiated it', async () => {
    const originatingSend = vi.fn();
    const replacementSend = vi.fn();
    mockChatMessageContext.chatboxRef.current = { send: originatingSend };
    const { NextActionPanel } = await import('./NextActionPanel');
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextActionPanel />
        </I18nProvider>,
      );
    });

    const prompt = Array.from(container.querySelectorAll('[role="button"]')).find(button =>
      button.textContent?.includes('Follow up with a concise implementation plan'),
    );
    act(() => {
      prompt?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    mockChatMessageContext.chatboxRef.current = { send: replacementSend };

    const request = mockPluginAuthorization.requestSend.mock.calls[0]?.[0];
    request?.onSend();

    expect(originatingSend).toHaveBeenCalledOnce();
    expect(replacementSend).not.toHaveBeenCalled();
  });

  it('keeps edit-to-input independent from plugin authorization', async () => {
    const insertContent = vi.fn();
    const focus = vi.fn();
    mockChatMessageContext.chatboxRef.current = {
      send: vi.fn(),
      editor: { commands: { insertContent } },
      focus,
    };
    const { NextActionPanel } = await import('./NextActionPanel');
    act(() => {
      root.render(
        <I18nProvider i18n={i18n}>
          <NextActionPanel />
        </I18nProvider>,
      );
    });

    const editButton = container.querySelector('button[aria-label="Insert to input"]');
    act(() => {
      editButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(mockPluginAuthorization.requestSend).not.toHaveBeenCalled();
    expect(insertContent).toHaveBeenCalledWith('Follow up with a concise implementation plan');
    expect(focus).toHaveBeenCalledOnce();
  });
});
