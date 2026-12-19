import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runInAction } from 'mobx';
import type { ChatTurnData } from '@verdent/shared';

const mocks = vi.hoisted(() => ({
  openMain: vi.fn(),
}));

vi.mock('@/components/Workbench/WorkbenchModel', () => ({
  getGlobalWorkbenchModel: vi.fn(() => ({
    openMain: mocks.openMain,
  })),
}));

vi.mock('@/components/AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

vi.mock('@/components/Chatbox/ChatboxData', () => ({
  ChatboxData: class ChatboxData {
    selection = { type: 'single', id: 'claude-opus-4-6', thinkLevel: 1 };

    setMode() {}

    enableSync() {}

    loadSelection() {}

    setSelection(selection: unknown) {
      this.selection = selection as typeof this.selection;
    }
  },
}));

vi.mock('../services/IPCService', () => ({
  ipcEvent: {
    on: vi.fn(),
    removeAllListeners: vi.fn(),
    eventNames: vi.fn(() => []),
    postMessage: vi.fn(),
  },
  ipcService: {
    projects: {
      setManagerActiveSession: vi.fn(),
    },
    sessions: {
      markGatewayChannelRead: vi.fn(() => Promise.resolve()),
      getChannelSummaries: vi.fn(() => Promise.resolve([])),
      getHistoryWindow: vi.fn(() =>
        Promise.resolve({
          turns: [],
          hasMoreBefore: false,
          hasMoreAfter: false,
          totalTurnCount: 0,
          loadedStartIndex: 0,
        }),
      ),
    },
    taskflowRender: {
      getEnvelope: vi.fn(() => Promise.resolve(null)),
      listTemplates: vi.fn(() => Promise.resolve([])),
    },
    rendererLog: {
      write: vi.fn(() => Promise.resolve()),
    },
  },
}));

vi.mock('./ProjectModel', () => ({
  ProjectModel: class ProjectModel {},
}));

import { ManagerSessionModel } from './ManagerSessionModel';
import { ipcService } from '../services/IPCService';

function createSession(
  id: string,
  gatewayChannelId: string | null,
  overrides: { orchestratorSessionId?: string | null } = {},
) {
  return {
    id,
    gatewayChannelId,
    orchestratorSessionId: overrides.orchestratorSessionId ?? null,
    activeTurn: undefined,
    reloadHistoryIfNeeded: vi.fn(() => Promise.resolve()),
    loadHistory: vi.fn(() => Promise.resolve()),
    loadMoreHistory: vi.fn(() => Promise.resolve()),
    loadMoreAfterHistory: vi.fn(() => Promise.resolve()),
    preloadSidebarSummary: vi.fn(() => Promise.resolve()),
    markAsRead: vi.fn(() => Promise.resolve()),
    messageQueue: {
      load: vi.fn(() => Promise.resolve()),
    },
    chatTurns: [] as ChatTurnData[],
  };
}

describe('ManagerSessionModel gateway pairing navigation', () => {
  beforeEach(() => {
    mocks.openMain.mockClear();
  });

  it('opens the channel session while routing through its owner manager', async () => {
    const managerSession = createSession('manager-session', null);
    const channelSessionA = createSession('channel-session-a', 'slack:team-a:C2');
    const channelSessionB = createSession('channel-session-b', 'slack:team-b:C2', {
      orchestratorSessionId: 'manager-session',
    });
    const sessions = [managerSession, channelSessionA, channelSessionB];
    const workspace = {
      sessions,
      activeSessionId: 'manager-session',
      get activeSession() {
        return sessions.find(session => session.id === this.activeSessionId);
      },
      get managerSessions() {
        return sessions.filter(
          session => !session.gatewayChannelId && !session.orchestratorSessionId,
        );
      },
      get orderedSessions() {
        return sessions;
      },
      findSessionById: vi.fn((sessionId?: string) =>
        sessions.find(session => session.id === sessionId),
      ),
      selectSession: vi.fn((sessionId: string) => {
        workspace.activeSessionId = sessionId;
      }),
    };
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
    });
    runInAction(() => {
      Object.assign(model, {
        project: {
          baseWorkspace: workspace,
        },
      });
    });

    const opened = await model.waitAndOpenGatewayChannelByPairingId('slack', 'C2', {
      accountId: 'team-b',
      attempts: 1,
      requireSession: true,
    });

    expect(opened).toBe(true);
    expect(workspace.activeSessionId).toBe('manager-session');
    expect(model.selectedGatewayChannelId).toBe('C2');
    expect(mocks.openMain).toHaveBeenCalledWith('manager-session', { id: 'manager-session' });
    expect(workspace.selectSession.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.openMain.mock.invocationCallOrder[0],
    );
  });

  it('falls back to the conversation binding owner when the channel session has no orchestrator id', async () => {
    const managerSession = createSession('manager-session', null);
    const channelSession = createSession('channel-session', 'slack:team-a:C2');
    const sessions = [managerSession, channelSession];
    const workspace = {
      sessions,
      activeSessionId: 'manager-session',
      get activeSession() {
        return sessions.find(session => session.id === this.activeSessionId);
      },
      get managerSessions() {
        return sessions.filter(
          session => !session.gatewayChannelId && !session.orchestratorSessionId,
        );
      },
      get orderedSessions() {
        return sessions;
      },
      findSessionById: vi.fn((sessionId?: string) =>
        sessions.find(session => session.id === sessionId),
      ),
      selectSession: vi.fn((sessionId: string) => {
        workspace.activeSessionId = sessionId;
      }),
    };
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway: {
        channels: [],
        bindingsConfig: {
          managerBots: [],
          conversationBindings: [
            {
              id: 'conv_slack_team_a_c2',
              botBindingId: 'bot_slack_team_a_manager',
              channelType: 'slack',
              accountId: 'team-a',
              conversationId: 'slack:team-a:C2',
              allowListId: 'C2',
              sessionType: 'channel',
              managerSessionId: 'manager-session',
              title: 'Design team',
              status: 'active',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        },
      } as never,
    });
    runInAction(() => {
      Object.assign(model, {
        project: {
          baseWorkspace: workspace,
        },
      });
    });

    const opened = await model.waitAndOpenGatewayChannelByPairingId('slack', 'C2', {
      accountId: 'team-a',
      attempts: 1,
      requireSession: true,
    });

    expect(opened).toBe(true);
    expect(workspace.activeSessionId).toBe('manager-session');
    expect(model.selectedGatewayChannelId).toBe('C2');
    expect(mocks.openMain).toHaveBeenCalledWith('manager-session', { id: 'manager-session' });
    expect(workspace.selectSession.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.openMain.mock.invocationCallOrder[0],
    );
  });

  it.each([
    { channelType: 'slack', accountId: 'default', channelId: 'C2', sessionType: 'channel' },
    { channelType: 'line', accountId: 'U_BOT', channelId: 'U_USER', sessionType: 'bot_dm', expectedName: 'verdent-test-1' },
    { channelType: 'line', accountId: 'U_BOT', channelId: 'C_GROUP', sessionType: 'group', expectedName: 'Design team' },
    { channelType: 'line', accountId: 'U_BOT', channelId: 'C_GROUP', sessionType: 'group', title: 'LINE C_GROUP', expectedName: 'C_GROUP' },
  ])('opens $channelType $sessionType through its shared Manager', async ({ channelType, accountId, channelId, sessionType, expectedName, title }) => {
    const conversationId = `${channelType}:${accountId}:${channelId}`;
    const managerSession = createSession('manager-session', null);
    const sessions = [managerSession];
    if (channelType === 'line') {
      // Recovery can retain an unsafe legacy session; it must not shadow new Manager turns.
      sessions.push(createSession('retained-line-history', conversationId, {
        orchestratorSessionId: managerSession.id,
      }));
      managerSession.chatTurns.push({
        userMessageId: 101,
        userMessage: { content: [{ type: 'paragraph', content: [{ type: 'text', text: 'new LINE message' }] }] },
        metadata: { channel_chat_id: channelId },
        wip: true,
        agentWorkingTree: { messages: [] },
      } as unknown as ChatTurnData);
    }
    const workspace = {
      sessions,
      activeSessionId: 'manager-session',
      get activeSession() {
        return sessions.find(session => session.id === this.activeSessionId);
      },
      get managerSessions() {
        return sessions.filter(
          session => !session.gatewayChannelId && !session.orchestratorSessionId,
        );
      },
      get orderedSessions() {
        return sessions;
      },
      findSessionById: vi.fn((sessionId?: string) =>
        sessions.find(session => session.id === sessionId),
      ),
      selectSession: vi.fn((sessionId: string) => {
        workspace.activeSessionId = sessionId;
      }),
    };
    const model = new ManagerSessionModel({
      projects: [],
      agentModels: [],
      user: { canUseByok: true },
      gateway: {
        channels: [
          {
            type: channelType,
            accountId,
            displayName: channelType,
            status: 'connected',
            running: true,
            updatedAt: '2026-07-01T00:00:00.000Z',
          },
        ],
        bindingsConfig: {
          managerBots: [
            {
              id: 'bot_slack_default_manager',
              channelType,
              displayName: 'verdent-test-1',
              accountId,
              managerSessionId: 'manager-session',
              status: 'active',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
          conversationBindings: [
            {
              id: 'conv_slack_default_c2',
              botBindingId: 'bot_slack_default_manager',
              channelType,
              accountId,
              conversationId,
              allowListId: channelId,
              sessionType,
              managerSessionId: 'manager-session',
              title: title ?? 'Design team',
              status: 'active',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        },
      } as never,
    });
    runInAction(() => {
      Object.assign(model, {
        project: {
          baseWorkspace: workspace,
        },
      });
    });

    const opened = await model.waitAndOpenGatewayChannelByPairingId(
      channelType,
      conversationId,
      {
        accountId,
        attempts: 1,
        sessionId: 'manager-session',
      },
    );

    expect(opened).toBe(true);
    expect(workspace.activeSessionId).toBe('manager-session');
    expect(model.selectedGatewayChannelId).toBe(channelId);
    expect(model.currentViewSession?.id).toBe('manager-session');
    if (expectedName) {
      expect(model.gatewayChannels.find(channel => channel.channelId === channelId)?.target)
        .toBe(expectedName);
    }
    if (channelType === 'line') {
      await model.loadChannelHistory(channelId);
      expect(ipcService.sessions.getHistoryWindow).toHaveBeenCalledWith(
        'manager-session', expect.objectContaining({ channelId }),
      );
      expect(model.filteredChatTurns.map(turn => turn.userMessageId)).toEqual([101]);
      expect(sessions[1]?.loadHistory).not.toHaveBeenCalled();
    }
    expect(mocks.openMain).toHaveBeenCalledWith('manager-session', { id: 'manager-session' });
  });
});
