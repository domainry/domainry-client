import { describe, expect, it } from 'vitest';
import type { ChatTurnData } from '@verdent/shared';
import {
  getTurnChannelId,
  mergeSorted,
  mergeSnapshotWithLive,
  projectLiveTailTurns,
} from './managerViewUtils';

function makeTurn(
  id: number | string | null,
  label: string,
  options?: {
    channelId?: string;
    wip?: boolean;
    agentMessages?: unknown[];
  },
): ChatTurnData {
  return {
    userMessageId: id,
    userMessage: { content: [{ type: 'paragraph', content: [{ type: 'text', text: label }] }] },
    metadata: options?.channelId ? { channel_chat_id: options.channelId } : null,
    wip: options?.wip ?? false,
    agentWorkingTree: {
      messages: options?.agentMessages ?? [],
    },
  } as unknown as ChatTurnData;
}

describe('mergeSnapshotWithLive', () => {
  it('replaces overlapping turns in place without appending new live turns', () => {
    const snapshot1 = makeTurn(1, 'snapshot-1');
    const snapshot2 = makeTurn(2, 'snapshot-2');
    const snapshot3 = makeTurn(3, 'snapshot-3');
    const live2 = makeTurn(2, 'live-2', { wip: true });
    const live4 = makeTurn(4, 'live-4', { wip: true });

    const result = mergeSnapshotWithLive(
      [snapshot1, snapshot2, snapshot3],
      [live2, live4],
      () => true,
    );

    expect(result).toEqual([snapshot1, live2, snapshot3]);
  });

  it('keeps the snapshot turn when the live copy is finished but missing streamed content', () => {
    const snapshot = makeTurn(2, 'snapshot-2', { agentMessages: [{ id: 'm1' }] });
    const live = makeTurn(2, 'live-2', { agentMessages: [] });

    const result = mergeSnapshotWithLive([snapshot], [live], () => true);

    expect(result).toEqual([snapshot]);
    expect(result[0]).toBe(snapshot);
  });

  it('does not append userMessageId-null live turns to the indexed snapshot window', () => {
    const snapshot = makeTurn(1, 'snapshot-1');
    const livePending = makeTurn(null, 'pending-live');

    const result = mergeSnapshotWithLive([snapshot], [livePending], () => true);

    expect(result).toEqual([snapshot]);
  });
});

describe('getTurnChannelId', () => {
  it('extracts the chat id from gateway conversation metadata', () => {
    const turn = {
      metadata: {
        gateway: {
          conversationId:
            'feishu:90c9bde6-e5d8-4ed7-a688-cf2e9ef8ff67:ou_27b2d641963109de2b592dbbb47f41d5',
        },
      },
    } as ChatTurnData;

    expect(getTurnChannelId(turn)).toBe('ou_27b2d641963109de2b592dbbb47f41d5');
  });

  it('prefers explicit channel_chat_id over gateway conversation metadata', () => {
    const turn = {
      metadata: {
        channel_chat_id: 'ou_explicit',
        gateway: {
          conversationId: 'feishu:manager-session:ou_from_conversation',
        },
      },
    } as ChatTurnData;

    expect(getTurnChannelId(turn)).toBe('ou_explicit');
  });

  it('extracts the chat id from the gateway header before metadata arrives', () => {
    const turn = {
      userMessage: {
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text:
                  '<Gateway>\n' +
                  'Channel Name: slack\n' +
                  'Sender: 吴霞\n' +
                  'Target: C0BEF3PASF3\n' +
                  'Conversation: slack:e74da50b-2c9f-4709-9f5c-a64bb9cfc26f:C0BEF3PASF3\n' +
                  '</Gateway>\n' +
                  '@Verdie-dawang 你好',
              },
            ],
          },
        ],
      },
      metadata: null,
    } as ChatTurnData;

    expect(getTurnChannelId(turn)).toBe('C0BEF3PASF3');
  });
});

describe('projectLiveTailTurns', () => {
  const projectTail = (
    snapshotTurns: ChatTurnData[],
    liveTurns: ChatTurnData[],
    options?: { hasLoaded?: boolean; hasMoreAfter?: boolean },
  ) =>
    projectLiveTailTurns({
      snapshotTurns,
      hasLoaded: options?.hasLoaded ?? true,
      hasMoreAfter: options?.hasMoreAfter ?? false,
      liveTurns,
      channelFilter: () => true,
    });

  it('returns live turns that are outside the snapshot window', () => {
    const snapshot = makeTurn(1, 'snapshot-1');
    const live1 = makeTurn(1, 'live-1');
    const live2 = makeTurn(2, 'live-2', { wip: true });

    expect(projectTail([snapshot], [live1, live2])).toEqual([live2]);
  });

  it('keeps a completed live turn after the snapshot tail until the DB snapshot catches up', () => {
    const snapshot = makeTurn(1, 'snapshot-1');
    const completedTail = makeTurn(2, 'completed-tail');

    expect(projectTail([snapshot], [completedTail])).toEqual([completedTail]);
  });

  it('does not return older completed live turns before the snapshot tail', () => {
    const snapshot = makeTurn(10, 'snapshot-10');
    const olderCompleted = makeTurn(9, 'older-completed');

    expect(projectTail([snapshot], [olderCompleted])).toEqual([]);
  });

  it('does not append live tail when the history window is not at the tail', () => {
    const snapshot = makeTurn(1, 'snapshot-1');
    const live2 = makeTurn(2, 'live-2', { wip: true });

    expect(projectTail([snapshot], [live2], { hasMoreAfter: true })).toEqual([]);
  });

  it('does not append live tail before the history window has loaded', () => {
    const live2 = makeTurn(2, 'live-2', { wip: true });

    expect(projectTail([], [live2], { hasLoaded: false })).toEqual([]);
  });

  it('does not guess optimistic identity from content or timestamp', () => {
    const snapshot = makeTurn(10, 'same prompt');
    const optimistic = makeTurn('optimistic-1', 'same prompt', { wip: true });

    expect(projectTail([snapshot], [optimistic])).toEqual([optimistic]);
  });

  it('stops appending a live turn once the DB snapshot contains the same id', () => {
    const snapshot = [makeTurn(1, 'snapshot-1'), makeTurn(2, 'snapshot-2')];
    const live2 = makeTurn(2, 'live-2');

    expect(projectTail(snapshot, [live2])).toEqual([]);
  });
});

describe('mergeSorted', () => {
  it('merges two sorted arrays into ascending order', () => {
    const a = [makeTurn(1, 'a1'), makeTurn(3, 'a3'), makeTurn(5, 'a5')];
    const b = [makeTurn(2, 'b2'), makeTurn(4, 'b4'), makeTurn(6, 'b6')];

    const result = mergeSorted(a, b);

    expect(result.map(t => t.userMessageId)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('deduplicates by userMessageId, keeping the turn from a', () => {
    const a = [makeTurn(1, 'a1'), makeTurn(2, 'a2'), makeTurn(3, 'a3')];
    const b = [makeTurn(2, 'b2'), makeTurn(3, 'b3'), makeTurn(4, 'b4')];

    const result = mergeSorted(a, b);

    expect(result.map(t => t.userMessageId)).toEqual([1, 2, 3, 4]);
    // a's version wins for duplicates
    expect(result[1]).toBe(a[1]);
    expect(result[2]).toBe(a[2]);
  });

  it('places null/undefined userMessageId turns at the end', () => {
    const a = [makeTurn(1, 'a1'), makeTurn(null, 'a-null')];
    const b = [makeTurn(2, 'b2'), makeTurn(null, 'b-null')];

    const result = mergeSorted(a, b);

    expect(result.map(t => t.userMessageId)).toEqual([1, 2, null, null]);
    // a's nulls come before b's nulls
    expect(result[2]).toBe(a[1]);
    expect(result[3]).toBe(b[1]);
  });

  it('handles empty arrays', () => {
    const a = [makeTurn(1, 'a1'), makeTurn(2, 'a2')];

    expect(mergeSorted(a, [])).toEqual(a);
    expect(mergeSorted([], a)).toEqual(a);
    expect(mergeSorted([], [])).toEqual([]);
  });

  it('handles arrays with only null-id turns', () => {
    const a = [makeTurn(null, 'a-null')];
    const b = [makeTurn(null, 'b-null')];

    const result = mergeSorted(a, b);

    expect(result).toEqual([a[0], b[0]]);
  });
});
