import { describe, expect, it } from 'vitest';
import type { ConversationSearchItem } from '../../services/ConversationSearch/ConversationSearchService';
import { resolveGlobalSearchFeedLocateTarget } from './globalSearchFeedLocateTarget';

function item(overrides: Partial<ConversationSearchItem>): ConversationSearchItem {
  return {
    resultId: 'manager:200',
    resultSurface: 'manager',
    msgId: 200,
    sessionId: 'manager-session-1',
    sessionName: 'Manager',
    projectId: 1,
    workspaceId: null,
    gatewayChannelId: null,
    channelChatId: null,
    channelType: null,
    channelTarget: null,
    matchedText: 'hello',
    matchRanges: [{ start: 0, end: 5 }],
    occurrenceIndex: 0,
    feedAnchorMsgId: 100,
    matchedRole: 'assistant',
    timestamp: null,
    isThread: false,
    parentMsgId: null,
    parentMsgKind: null,
    parentAssistantMsgId: null,
    showInMainFeed: false,
    isManager: true,
    managerSessionId: 'manager-session-1',
    taskSessionId: null,
    managerAnchorMsgId: null,
    managerAnchorSurface: null,
    ...overrides,
  };
}

describe('resolveGlobalSearchFeedLocateTarget', () => {
  it('resolves manager feed results to turn-level locate targets', () => {
    expect(
      resolveGlobalSearchFeedLocateTarget(item({ msgId: 275861, feedAnchorMsgId: 275840 })),
    ).toEqual({
      kind: 'feed',
      anchorMessageId: 275840,
    });
  });

  it('uses parent message id as the anchor for thread results', () => {
    expect(
      resolveGlobalSearchFeedLocateTarget(
        item({ isThread: true, parentMsgId: 101, feedAnchorMsgId: 100 }),
      ),
    ).toEqual({
      kind: 'thread',
      anchorMessageId: 101,
    });
  });

  it('uses manager task-card anchor metadata when present', () => {
    expect(
      resolveGlobalSearchFeedLocateTarget(
        item({
          msgId: 205,
          managerAnchorMsgId: 150,
          managerAnchorSurface: 'task-card',
          taskSessionId: 'task-session-1',
        }),
      ),
    ).toEqual({
      kind: 'task-card',
      anchorMessageId: 150,
      surfaceHint: 'task-card',
      taskSessionId: 'task-session-1',
      matchMessageId: 205,
    });
  });

  it('does not guess a feed anchor when anchor metadata is absent', () => {
    expect(resolveGlobalSearchFeedLocateTarget(item({ feedAnchorMsgId: null }))).toEqual({
      kind: 'unsupported',
    });
  });
});
