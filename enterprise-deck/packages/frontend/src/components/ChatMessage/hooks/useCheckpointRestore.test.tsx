import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChatMessageContext, type ChatMessageContextValue } from '../context/ChatMessageContext';
import { useCheckpointRestore } from './useCheckpointRestore';

const mocks = vi.hoisted(() => ({
  restoreCheckpoint: vi.fn(),
  cloudRestoreCheckpoint: vi.fn(),
  refreshAfterHistoryReset: vi.fn(),
  restoreUserMessage: vi.fn(),
  findMessageMetadata: vi.fn(),
  updateMessageMetadata: vi.fn(),
  updateTurnMetadataByStatusMessageId: vi.fn(),
  telemetryBizLog: vi.fn(),
  stopSession: vi.fn(),
}));

vi.mock('../../../services/IPCService', () => ({
  ipcService: {
    automations: {
      list: vi.fn(async () => []),
      delete: vi.fn(async () => {}),
    },
    checkpoints: {
      restoreCheckpoint: mocks.restoreCheckpoint,
    },
  },
}));

vi.mock('../../../models/AppController', () => ({
  appController: {
    refreshAfterHistoryReset: mocks.refreshAfterHistoryReset,
  },
}));

vi.mock('../../../services/TelemetryService', () => ({
  telemetryService: {
    log: vi.fn(),
    bizLog: mocks.telemetryBizLog,
  },
}));

vi.mock('@/components/ChatMessage/utils/chatTelemetryAction', () => ({
  buildChatTelemetryAction: vi.fn(async () => ({ action: 'checkpoint' })),
}));

vi.mock('../../AppViewModel', () => ({
  appViewModel: {
    showErrorToast: vi.fn(),
  },
}));

vi.mock('../../../utils/dialog', () => ({
  confirmDialog: vi.fn(async () => true),
}));

function createContext(overrides: Partial<ChatMessageContextValue> = {}): ChatMessageContextValue {
  const session = {
    id: 'manager-session',
    projectId: 42,
    status: 'completed',
    stopping: false,
    lastTurn: undefined,
    chatTurns: [
      { userMessageId: 1, statusMessageId: 2 },
      { userMessageId: 3, statusMessageId: 4 },
    ],
    reloadHistoryFromBaseline: vi.fn(async (callback: () => Promise<void>) => {
      await callback();
    }),
    updateTurnMetadataByStatusMessageId: mocks.updateTurnMetadataByStatusMessageId,
    stop: mocks.stopSession,
  };

  return {
    project: {
      id: 42,
      activeWorkspace: undefined,
      sourceKind: 'local',
      transport: {
        checkpoints: {
          restoreCheckpoint: mocks.restoreCheckpoint,
        },
        messages: {
          findMetadata: mocks.findMessageMetadata,
          updateMetadata: mocks.updateMessageMetadata,
        },
      },
    } as never,
    workspace: {} as never,
    session: session as never,
    chatboxRef: { current: { restoreUserMessage: mocks.restoreUserMessage } } as never,
    validatedFiles: new Set<string>(),
    validateFileReference: vi.fn(),
    handleFileClick: vi.fn(),
    ...overrides,
  };
}

const messageBody = {
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'rollback me' }],
    },
  ],
};

describe('useCheckpointRestore', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    mocks.restoreCheckpoint.mockReset().mockResolvedValue(undefined);
    mocks.cloudRestoreCheckpoint.mockReset().mockResolvedValue(undefined);
    mocks.refreshAfterHistoryReset.mockReset().mockResolvedValue(undefined);
    mocks.restoreUserMessage.mockReset().mockResolvedValue(undefined);
    mocks.findMessageMetadata.mockReset().mockResolvedValue(undefined);
    mocks.updateMessageMetadata.mockReset().mockResolvedValue(undefined);
    mocks.updateTurnMetadataByStatusMessageId.mockReset();
    mocks.telemetryBizLog.mockReset();
    mocks.stopSession.mockReset().mockResolvedValue(undefined);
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

  function renderHookWithContext(context: ChatMessageContextValue) {
    let api: ReturnType<typeof useCheckpointRestore> | undefined;
    act(() => {
      root.render(
        <ChatMessageContext.Provider value={context}>
          <InnerHarness onReady={nextApi => (api = nextApi)} />
        </ChatMessageContext.Provider>,
      );
    });
    return api;
  }

  it('requests manager scroll-to-bottom after manager rollback history refresh', async () => {
    const onManagerRollbackHistoryReset = vi.fn();
    mocks.refreshAfterHistoryReset.mockImplementationOnce(async () => {
      expect(onManagerRollbackHistoryReset).not.toHaveBeenCalled();
    });
    const api = renderHookWithContext(
      createContext({
        managerMode: true,
        managerSession: { currentViewId: 'manager-session:manager-main' } as never,
        onManagerRollbackHistoryReset,
      }),
    );

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: null,
        userMessageId: 1,
        body: messageBody as never,
        skipConfirmation: true,
        skipWorkspaceRestore: true,
      });
    });

    expect(mocks.refreshAfterHistoryReset).toHaveBeenCalledWith(42, 'manager-session');
    expect(onManagerRollbackHistoryReset).toHaveBeenCalledTimes(1);
    expect(onManagerRollbackHistoryReset).toHaveBeenCalledWith({
      sessionId: 'manager-session',
      viewId: 'manager-session:manager-main',
    });
    expect(mocks.refreshAfterHistoryReset.mock.invocationCallOrder[0]).toBeLessThan(
      onManagerRollbackHistoryReset.mock.invocationCallOrder[0],
    );
  });

  it('does not request manager scroll-to-bottom for normal rollback', async () => {
    const onManagerRollbackHistoryReset = vi.fn();
    const api = renderHookWithContext(createContext({ onManagerRollbackHistoryReset }));

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: 'checkpoint-1',
        userMessageId: 1,
        body: messageBody as never,
        skipConfirmation: true,
      });
    });

    expect(mocks.refreshAfterHistoryReset).toHaveBeenCalledWith(42, 'manager-session');
    expect(onManagerRollbackHistoryReset).not.toHaveBeenCalled();
  });

  it('restores a cloud checkpoint through the project transport', async () => {
    const api = renderHookWithContext(
      createContext({
        project: {
          id: 42,
          activeWorkspace: undefined,
          sourceKind: 'cloud',
          transport: {
            checkpoints: {
              restoreCheckpoint: mocks.cloudRestoreCheckpoint,
            },
          },
        } as never,
      }),
    );

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: 'checkpoint-cloud',
        userMessageId: 1,
        body: messageBody as never,
        skipConfirmation: true,
      });
    });

    expect(mocks.cloudRestoreCheckpoint).toHaveBeenCalledWith(
      'manager-session',
      'checkpoint-cloud',
      1,
      { skipWorkspaceRestore: undefined },
    );
    expect(mocks.restoreCheckpoint).not.toHaveBeenCalled();
  });

  it('reports the rebuilt visible rollback boundary remotely', async () => {
    const context = createContext();
    context.session.chatTurns = [
      { userMessageId: 1, statusMessageId: 2 },
      { userMessageId: 2 },
      { userMessageId: 3, statusMessageId: 4 },
    ] as never;
    mocks.refreshAfterHistoryReset.mockImplementationOnce(async () => {
      context.session.chatTurns = [
        { userMessageId: 1, statusMessageId: 2 },
        { userMessageId: 2 },
      ] as never;
    });
    const api = renderHookWithContext(context);

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: 'checkpoint-1',
        userMessageId: 3,
        body: messageBody as never,
        skipConfirmation: true,
      });
    });

    expect(mocks.telemetryBizLog).toHaveBeenCalledWith('info', 'rollback_history_rebuilt', {
      session_id: 'manager-session',
      target_message_id: '3',
      target_turn_found_before_restore: true,
      expected_previous_status_message_id: '2',
      rebuilt_turn_count: 2,
      rebuilt_last_user_message_id: '2',
      rebuilt_last_status_message_id: '2',
      rollback_view_id: null,
      rollback_surface: null,
    });
  });

  it('restores only visible fix text and clears the rolled-back review fixing state', async () => {
    const reviewMetadata = {
      stepChangesCodeReview: {
        subSessionId: 'review-session',
        path: 'review.json',
        generatedAt: 1,
        selectedIssueIds: ['finding-0'],
        userPendingStatus: 'pending' as const,
        fixRequestedAt: 123,
      },
    };
    const context = createContext();
    context.session.chatTurns = [
      { userMessageId: 1, statusMessageId: 2, metadata: reviewMetadata },
      { userMessageId: 3 },
    ] as never;
    mocks.findMessageMetadata.mockResolvedValueOnce(reviewMetadata);
    const api = renderHookWithContext(context);
    const fixMessage = {
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'P1: 1\nFix coordinate labels\n---\n[Reply Format Required]\nFix the following selected code review issues:\n\nTitle: hidden detail',
            },
          ],
        },
      ],
    };

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: 'checkpoint-fix',
        userMessageId: 3,
        body: fixMessage as never,
        skipConfirmation: true,
      });
    });

    const restoredMetadata = {
      stepChangesCodeReview: {
        subSessionId: 'review-session',
        path: 'review.json',
        generatedAt: 1,
        selectedIssueIds: ['finding-0'],
      },
    };
    expect(mocks.updateMessageMetadata).toHaveBeenCalledWith(2, restoredMetadata);
    expect(mocks.updateTurnMetadataByStatusMessageId).toHaveBeenCalledWith(
      2,
      restoredMetadata,
    );
    expect(mocks.restoreUserMessage).toHaveBeenCalledWith({
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'P1: 1\nFix coordinate labels' }],
        },
      ],
    });
  });

  it('stops an active fix before restoring its checkpoint', async () => {
    const context = createContext();
    context.session.status = 'running';
    context.session.lastTurn = { wip: true } as never;
    mocks.stopSession.mockImplementationOnce(async () => {
      context.session.status = 'completed';
      context.session.lastTurn = { wip: false } as never;
    });
    const api = renderHookWithContext(context);
    const fixMessage = {
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'P1: 1\nFix coordinate labels\n---\n[Reply Format Required]\nCode Review Fix Request: fix-request-1',
            },
          ],
        },
      ],
    };

    await act(async () => {
      await api?.restoreCheckpoint({
        checkpointId: 'checkpoint-fix',
        userMessageId: 3,
        body: fixMessage as never,
        skipConfirmation: true,
      });
    });

    expect(mocks.stopSession).toHaveBeenCalledWith('code_review_fix_rollback', 'rollback');
    expect(mocks.stopSession.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.restoreCheckpoint.mock.invocationCallOrder[0],
    );
  });
});

function InnerHarness({ onReady }: { onReady: (api: ReturnType<typeof useCheckpointRestore>) => void }) {
  const api = useCheckpointRestore();
  onReady(api);
  return null;
}
