import type { ChatTurnData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  createManagerFeedLocateRequest,
  createManagerReplyLocateTarget,
  createManagerRouteLocateTarget,
  createManagerSearchLocateTarget,
  resolveManagerFeedLocateIndex,
  resolveVisibleTurnIndex,
  toMessageHighlightRequest,
  toNumericMessageId,
} from './managerFeedLocate';

function turn(ids: {
  userMessageId?: number | string | null;
  statusMessageId?: number | string;
  dbMsgId?: number;
  parentMsgId?: number;
}): ChatTurnData {
  return {
    userMessageId: ids.userMessageId,
    statusMessageId: ids.statusMessageId,
    metadata: ids.parentMsgId ? { parentMsgId: ids.parentMsgId } : undefined,
    agentWorkingTree: {
      id: 'tree',
      todos: [],
      messages: ids.dbMsgId
        ? [
            {
              id: `agent-${ids.dbMsgId}-0`,
              type: 'view',
              textType: 'text',
              status: 'finished',
              text: 'assistant',
              dbMsgId: ids.dbMsgId,
            },
          ]
        : [],
    },
  } as ChatTurnData;
}

describe('managerFeedLocate', () => {
  it('resolves user message ids in the visible window coordinate space', () => {
    expect(
      resolveVisibleTurnIndex(
        [turn({ userMessageId: 11 }), turn({ userMessageId: 12 }), turn({ userMessageId: 13 })],
        40,
        12,
      ),
    ).toBe(41);
  });

  it('resolves manager feed locate indexes from a visible window snapshot', () => {
    expect(
      resolveManagerFeedLocateIndex(
        {
          turns: [
            turn({ userMessageId: 11 }),
            turn({ userMessageId: 12 }),
            turn({ userMessageId: 13 }),
          ],
          loadedStartIndex: 40,
        },
        12,
      ),
    ).toBe(41);
  });

  it('resolves status message ids for task and assistant anchors', () => {
    expect(
      resolveVisibleTurnIndex(
        [turn({ userMessageId: 21, statusMessageId: 22 }), turn({ userMessageId: 23 })],
        5,
        22,
      ),
    ).toBe(5);
  });

  it('resolves assistant db message ids to the containing turn', () => {
    expect(
      resolveVisibleTurnIndex(
        [turn({ userMessageId: 21, statusMessageId: 22, dbMsgId: 30 })],
        5,
        30,
      ),
    ).toBe(5);
  });

  it('resolves numeric string turn ids', () => {
    expect(resolveVisibleTurnIndex([turn({ userMessageId: '11' })], 40, 11)).toBe(40);
  });

  it('returns null when the DB-loaded turn is not visible in the current view', () => {
    expect(resolveVisibleTurnIndex([turn({ userMessageId: 1 })], 0, 99)).toBeNull();
  });

  it('normalizes numeric message ids without accepting empty values', () => {
    expect(toNumericMessageId('42')).toBe(42);
    expect(toNumericMessageId(7)).toBe(7);
    expect(toNumericMessageId('')).toBeNull();
    expect(toNumericMessageId(null)).toBeNull();
  });

  it('creates route and search locate targets without leaking message highlight details', () => {
    expect(toMessageHighlightRequest(createManagerRouteLocateTarget(12))).toEqual({
      surface: { type: 'turn', messageId: 12 },
      style: 'route',
      durationMs: 2200,
    });
    expect(toMessageHighlightRequest(createManagerSearchLocateTarget(13))).toEqual({
      surface: { type: 'turn', messageId: 13 },
      style: 'search',
      durationMs: 800,
    });
    expect(
      toMessageHighlightRequest(createManagerSearchLocateTarget(14, { surfaceHint: 'task-card' })),
    ).toEqual({
      surface: { type: 'task-card', messageId: 14 },
      style: 'search',
      durationMs: 800,
    });
    expect(
      toMessageHighlightRequest(
        createManagerSearchLocateTarget(15, {
          searchMatch: { messageId: 15, role: 'user', query: 'hello', occurrenceIndex: 0 },
        }),
      ),
    ).toBeUndefined();
  });

  it('creates message list locate requests from manager locate targets', () => {
    const onComplete = () => {};
    const onFailed = () => {};
    const target = createManagerSearchLocateTarget(15, {
      searchMatch: { messageId: 15, role: 'assistant', query: 'hello', occurrenceIndex: 2 },
    });

    expect(
      createManagerFeedLocateRequest({
        key: 3,
        index: 42,
        target,
        onComplete,
        onFailed,
      }),
    ).toEqual({
      key: 3,
      kind: 'occurrence',
      index: 42,
      scroll: { offset: 120 },
      messageId: 15,
      highlightTarget: undefined,
      searchMatch: {
        messageId: 15,
        role: 'assistant',
        query: 'hello',
        occurrenceIndex: 2,
      },
      onComplete,
      onFailed,
    });
  });

  it('uses the normal offset for around-message locate requests', () => {
    const target = createManagerSearchLocateTarget(15, {
      historyStrategy: 'around-message',
    });

    expect(
      createManagerFeedLocateRequest({
        key: 3,
        index: 42,
        target,
      }),
    ).toMatchObject({
      key: 3,
      kind: 'turn',
      index: 42,
      scroll: { offset: 120 },
      messageId: 15,
    });
  });

  it('creates reply locate targets from manager semantics', () => {
    const assistantTarget = createManagerReplyLocateTarget({
      threadMessageId: 261731,
      parentMsgId: 258951,
      replyTurns: [],
      assistantMessageId: 'assistant-1',
      surfaceMessageId: 261731,
    });
    expect(assistantTarget?.messageId).toBe(258951);
    expect(assistantTarget ? toMessageHighlightRequest(assistantTarget) : undefined).toEqual({
      surface: { type: 'assistant-block', messageId: 261731, assistantMessageId: 'assistant-1' },
      style: 'reply',
      durationMs: 800,
    });

    const taskTarget = createManagerReplyLocateTarget({
      threadMessageId: 261731,
      parentMsgId: 258951,
      replyTurns: [],
      quotedKind: 'task',
    });
    expect(taskTarget ? toMessageHighlightRequest(taskTarget) : undefined).toEqual({
      surface: { type: 'task-card', messageId: 258951 },
      style: 'reply',
      durationMs: 800,
    });

    const userTarget = createManagerReplyLocateTarget({
      threadMessageId: 261731,
      parentMsgId: 261731,
      replyTurns: [],
      quotedAuthor: 'You',
    });
    expect(userTarget ? toMessageHighlightRequest(userTarget) : undefined).toEqual({
      surface: { type: 'user-bubble', messageId: 261731 },
      style: 'reply',
      durationMs: 800,
    });
  });

  it('keeps assistant block highlight anchors separate from feed anchors', () => {
    const target = createManagerReplyLocateTarget({
      threadMessageId: 300,
      feedAnchorMessageId: 30,
      parentMsgId: 30,
      replyTurns: [],
      assistantMessageId: 'agent-300-0',
      surfaceMessageId: 300,
    });

    expect(target?.messageId).toBe(30);
    expect(target ? toMessageHighlightRequest(target) : undefined).toEqual({
      surface: { type: 'assistant-block', messageId: 300, assistantMessageId: 'agent-300-0' },
      style: 'reply',
      durationMs: 800,
    });
  });

  it('falls back to the feed anchor for assistant block highlights without a surface anchor', () => {
    const target = createManagerReplyLocateTarget({
      threadMessageId: 30,
      parentMsgId: 30,
      replyTurns: [],
      assistantMessageId: 'agent-30-0',
    });

    expect(target ? toMessageHighlightRequest(target) : undefined).toEqual({
      surface: { type: 'assistant-block', messageId: 30, assistantMessageId: 'agent-30-0' },
      style: 'reply',
      durationMs: 800,
    });
  });

  it('keeps reply thread identity separate from the feed anchor', () => {
    const target = createManagerReplyLocateTarget({
      threadMessageId: 'legacy-thread-key',
      feedAnchorMessageId: 300,
      parentMsgId: 200,
      replyTurns: [turn({ userMessageId: 1, parentMsgId: 100 })],
      assistantMessageId: 'assistant-1',
    });

    expect(target?.messageId).toBe(300);
    expect(target ? toMessageHighlightRequest(target) : undefined).toEqual({
      surface: { type: 'assistant-block', messageId: 300, assistantMessageId: 'assistant-1' },
      style: 'reply',
      durationMs: 800,
    });
  });

  it('uses parent metadata when explicit anchors are absent', () => {
    const target = createManagerReplyLocateTarget({
      threadMessageId: '999-agent-999-0',
      parentMsgId: null,
      replyTurns: [turn({ userMessageId: 1, parentMsgId: 400 })],
    });

    expect(target?.messageId).toBe(400);
  });

  it('does not infer feed anchors from legacy thread ids', () => {
    expect(
      createManagerReplyLocateTarget({
        threadMessageId: '500-agent-500-0',
        parentMsgId: null,
        replyTurns: [],
      }),
    ).toBeNull();
    expect(
      createManagerReplyLocateTarget({
        threadMessageId: 'not-a-feed-anchor',
        parentMsgId: null,
        replyTurns: [],
      }),
    ).toBeNull();
  });
});
