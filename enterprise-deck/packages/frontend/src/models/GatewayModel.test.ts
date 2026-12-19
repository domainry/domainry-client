import type { GatewayChannelRuntimeState } from '@verdent/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getChannelStates: vi.fn(async () => []),
  getBindingsConfig: vi.fn(async () => ({
    version: 1,
    managerBots: [],
    conversationBindings: [],
  })),
  disconnectManagerBot: vi.fn(async () => true),
  removeConversationBinding: vi.fn(async () => true),
}));

vi.mock('@/services/IPCService', () => ({
  ipcService: {
    gateway: mocks,
  },
}));

vi.mock('../components/AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

import { GatewayModel } from './GatewayModel';

function createRuntimeState(
  state: Partial<GatewayChannelRuntimeState> & Pick<GatewayChannelRuntimeState, 'type' | 'status'>,
): GatewayChannelRuntimeState {
  return {
    displayName: state.type,
    running: state.status === 'connected',
    updatedAt: '2026-06-30T00:00:00.000Z',
    ...state,
  };
}

describe('GatewayModel manager bindings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps channel runtime states isolated by account id', async () => {
    vi.useFakeTimers();
    mocks.getChannelStates.mockResolvedValueOnce([
      createRuntimeState({
        type: 'slack',
        accountId: 'manager-a',
        status: 'connected',
        needsPairing: false,
      }),
      createRuntimeState({
        type: 'slack',
        accountId: 'manager-b',
        status: 'disconnected',
        running: false,
        needsPairing: false,
      }),
    ]);
    const model = new GatewayModel();

    await model.refresh();
    await vi.advanceTimersByTimeAsync(1000);

    expect(model.getChannelStatus('slack', 'manager-a')).toBe('connected');
    expect(model.getChannelStatus('slack', 'manager-b')).toBe('disconnected');
    expect(model.getChannel('slack', 'manager-a')?.accountId).toBe('manager-a');
    expect(model.getChannel('slack', 'manager-b')?.accountId).toBe('manager-b');
  });

  it('refreshes bindings config when channel state event arrives', async () => {
    vi.useFakeTimers();
    mocks.getBindingsConfig.mockResolvedValueOnce({
      version: 1,
      managerBots: [
        {
          id: 'bot-feishu-default-manager-1',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-1',
          status: 'active',
          healthStatus: 'disconnected',
          createdAt: 1,
          updatedAt: 2,
        },
      ],
      conversationBindings: [],
    });
    const model = new GatewayModel();

    await model.syncFromEvent([
      createRuntimeState({
        type: 'feishu',
        accountId: 'default',
        status: 'disconnected',
      }),
    ]);
    await vi.advanceTimersByTimeAsync(1000);

    expect(model.bindingsConfig.managerBots[0]?.healthStatus).toBe('disconnected');
    expect(model.getChannelStatus('feishu', 'default')).toBe('disconnected');
  });

  it('keeps a running initial channel during restart stop transients', async () => {
    vi.useFakeTimers();
    const model = new GatewayModel();

    await model.syncFromEvent([
      createRuntimeState({
        type: 'feishu',
        accountId: 'manager-1',
        status: 'initial',
        running: true,
        lastError: null,
        reconnectAttempts: 0,
      }),
    ]);
    await vi.advanceTimersByTimeAsync(1000);

    await model.syncFromEvent([
      createRuntimeState({
        type: 'feishu',
        accountId: 'manager-1',
        status: 'disconnected',
        running: false,
        lastError: null,
        reconnectAttempts: 0,
      }),
    ]);

    expect(model.getChannelStatus('feishu', 'manager-1')).toBe('initial');
    expect(model.getChannel('feishu', 'manager-1')?.running).toBe(true);
  });

  it('detects active manager bot and conversation bindings for a manager', () => {
    const model = new GatewayModel();
    model.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot-feishu-default-manager-1',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv-feishu-default-ou-1',
          botBindingId: 'bot-feishu-default-manager-1',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_1',
          allowListId: 'ou_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };

    expect(model.hasActiveManagerBindings('manager-1')).toBe(true);
    expect(model.hasActiveManagerBindings('manager-2')).toBe(false);
  });

  it('disconnects linked manager bots and removes orphan conversation bindings once', async () => {
    const model = new GatewayModel();
    model.bindingsConfig = {
      version: 1,
      managerBots: [
        {
          id: 'bot-feishu-default-manager-1',
          channelType: 'feishu',
          accountId: 'default',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      conversationBindings: [
        {
          id: 'conv-feishu-default-oc-1',
          botBindingId: 'bot-feishu-default-manager-1',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:oc_1',
          allowListId: 'oc_1',
          sessionType: 'channel',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'conv-feishu-default-ou-1',
          botBindingId: 'missing-bot',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_1',
          allowListId: 'ou_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'conv-feishu-default-ou-2',
          botBindingId: 'other-bot',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_2',
          allowListId: 'ou_2',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-2',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };

    await expect(model.removeManagerBindings('manager-1')).resolves.toBe(true);

    expect(mocks.disconnectManagerBot).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectManagerBot).toHaveBeenCalledWith('bot-feishu-default-manager-1');
    expect(mocks.removeConversationBinding).toHaveBeenCalledTimes(1);
    expect(mocks.removeConversationBinding).toHaveBeenCalledWith('conv-feishu-default-ou-1');
    expect(mocks.getBindingsConfig).toHaveBeenCalledTimes(1);
    expect(mocks.getChannelStates).toHaveBeenCalledTimes(1);
  });

  it('predicts when deleting a conversation binding also deletes its bot', () => {
    const model = new GatewayModel();
    model.bindingsConfig = {
      version: 1,
      managerBots: [],
      conversationBindings: [
        {
          id: 'conv-only',
          botBindingId: 'bot-1',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_1',
          allowListId: 'ou_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'conv-a',
          botBindingId: 'bot-2',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_2',
          allowListId: 'ou_2',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
        {
          id: 'conv-b',
          botBindingId: 'bot-2',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_3',
          allowListId: 'ou_3',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };

    expect(model.wouldRemoveConversationBindingDeleteBot('conv-only')).toBe(true);
    expect(model.wouldRemoveConversationBindingDeleteBot('conv-a')).toBe(false);
    expect(model.wouldRemoveConversationBindingDeleteBot('missing')).toBe(false);
  });

  it('predicts bot deletion from gateway conversation details when the sidebar item has no binding id', () => {
    const model = new GatewayModel();
    model.bindingsConfig = {
      version: 1,
      managerBots: [],
      conversationBindings: [
        {
          id: 'conv-only',
          botBindingId: 'bot-1',
          channelType: 'feishu',
          accountId: 'default',
          conversationId: 'feishu:default:ou_1',
          allowListId: 'ou_1',
          sessionType: 'bot_dm',
          managerSessionId: 'manager-1',
          status: 'active',
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    };

    expect(
      model.wouldRemoveGatewayConversationDeleteBot({
        channelType: 'feishu',
        conversationId: 'feishu:default:ou_1',
        channelId: 'ou_1',
      }),
    ).toBe(true);
  });

  it('keeps an approved pending pairing visible until the channel session opens', async () => {
    const model = new GatewayModel();
    model.resetChannelState('slack');
    model.addPendingPairing({
      channelType: 'slack',
      accountId: 'default',
      code: 'ABC12345',
      sender: { id: 'C2', displayName: 'Design team' },
      target: { id: 'U1', displayName: 'Verdent' },
      messagePreview: 'hello',
    });
    model.markPendingPairingApproved('slack:default:C2');
    await model.syncFromEvent([
      createRuntimeState({
        type: 'slack',
        accountId: 'default',
        status: 'connected',
        pairedConversations: [
          {
            channelId: 'C2',
            title: 'Design team',
            conversationId: 'slack:default:C2',
          },
        ],
      }),
    ]);

    expect(model.pendingPairingChannels).toHaveLength(1);
    expect(model.isPendingPairingApproved('slack:default:C2')).toBe(true);
    expect(model.consumeNewlyPairedForAutoSelect()).toEqual([
      { channelType: 'slack', channelId: 'C2', accountId: 'default' },
    ]);

    model.completePendingPairing('slack', 'C2');

    expect(model.pendingPairingChannels).toHaveLength(0);
    expect(model.isPendingPairingApproved('slack:default:C2')).toBe(false);
  });

  it('uses the conversation target id for grouped pending pairings', async () => {
    const model = new GatewayModel();
    model.resetChannelState('slack');
    model.addPendingPairing({
      channelType: 'slack',
      accountId: 'default',
      sessionType: 'channel',
      code: 'ABC12345',
      sender: { id: 'U1', displayName: 'Alice' },
      target: { id: 'C2', displayName: 'Design team' },
      messagePreview: 'hello',
    });
    model.markPendingPairingApproved('slack:default:C2');

    await model.syncFromEvent([
      createRuntimeState({
        type: 'slack',
        accountId: 'default',
        status: 'connected',
        pairedConversations: [
          {
            channelId: 'C2',
            title: 'Design team',
            conversationId: 'slack:default:C2',
          },
        ],
      }),
    ]);

    expect(model.isPendingPairingApproved('slack:default:C2')).toBe(true);
    expect(model.consumeNewlyPairedForAutoSelect()).toEqual([
      { channelType: 'slack', channelId: 'C2', accountId: 'default' },
    ]);

    model.completePendingPairing('slack', 'C2');

    expect(model.pendingPairingChannels).toHaveLength(0);
  });

  it('refreshes labels when a pending pairing is seen again with display names', () => {
    const model = new GatewayModel();

    const initial = model.addPendingPairing({
      channelType: 'slack',
      accountId: 'default',
      sessionType: 'channel',
      code: 'ABC12345',
      sender: { id: 'U1' },
      target: { id: 'C2' },
      messagePreview: 'hello',
    });
    const refreshed = model.addPendingPairing({
      channelType: 'slack',
      accountId: 'default',
      sessionType: 'channel',
      code: 'DEF67890',
      sender: { id: 'U1', displayName: 'Alice' },
      target: { id: 'C2', displayName: 'Design team' },
      messagePreview: 'hello again',
    });

    expect(model.pendingPairingChannels).toHaveLength(1);
    expect(initial.id).toBe('slack:default:C2');
    expect(refreshed).toMatchObject({
      id: 'slack:default:C2',
      code: 'DEF67890',
      sender: { id: 'U1', displayName: 'Alice' },
      target: { id: 'C2', displayName: 'Design team' },
      messagePreview: 'hello again',
    });
    expect(model.pendingPairingChannels[0]).toMatchObject({
      id: 'slack:default:C2',
      code: 'DEF67890',
      sender: { id: 'U1', displayName: 'Alice' },
      target: { id: 'C2', displayName: 'Design team' },
      messagePreview: 'hello again',
    });
  });

  it('keeps newly paired auto-select scoped to the channel account', async () => {
    const model = new GatewayModel();
    model.resetChannelState('slack');
    model.addPendingPairing({
      channelType: 'slack',
      accountId: 'team-a',
      sessionType: 'channel',
      code: 'ABC12345',
      sender: { id: 'U1', displayName: 'Alice' },
      target: { id: 'C2', displayName: 'Design team' },
      messagePreview: 'hello',
    });
    model.markPendingPairingApproved('slack:team-a:C2');

    await model.syncFromEvent([
      createRuntimeState({
        type: 'slack',
        accountId: 'team-a',
        status: 'connected',
        pairedConversations: [
          {
            channelId: 'C2',
            title: 'Design team',
            conversationId: 'slack:team-a:C2',
          },
        ],
      }),
    ]);

    expect(model.consumeNewlyPairedForAutoSelect()).toEqual([
      { channelType: 'slack', channelId: 'C2', accountId: 'team-a' },
    ]);
  });
});
