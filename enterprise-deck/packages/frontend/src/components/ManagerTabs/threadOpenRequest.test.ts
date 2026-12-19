import { describe, expect, it, vi } from 'vitest';
import {
  consumeMatchingThreadOpenRequest,
  requestOpenThreadFromFeed,
  subscribeThreadOpenRequests,
} from './threadOpenRequest';

describe('threadOpenRequest', () => {
  it('stores and consumes a matching thread open request once', () => {
    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
      focusKey: '20-user',
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
      }),
    ).toMatchObject({ focusKey: '20-user' });
    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
      }),
    ).toBeNull();
  });

  it('keeps task and assistant-block thread identities separate', () => {
    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
      parentAssistantMsgId: 'agent-block-a',
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentAssistantMsgId: 'agent-block-b',
      }),
    ).toBeNull();
    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentAssistantMsgId: 'agent-block-a',
      }),
    ).not.toBeNull();

    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
      parentMsgKind: 'task',
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
      }),
    ).toBeNull();
    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentMsgKind: 'task',
      }),
    ).not.toBeNull();
  });

  it('uses reply-thread compatibility rules for legacy identity fields', () => {
    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
      parentAssistantMsgId: 'text_legacy',
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentAssistantMsgId: 'agent-10',
      }),
    ).not.toBeNull();

    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
      parentAssistantMsgId: 'agent-10-0',
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentAssistantMsgId: 'agent-10-1',
      }),
    ).toBeNull();
    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentAssistantMsgId: 'agent-10-0',
      }),
    ).not.toBeNull();

    requestOpenThreadFromFeed({
      sessionId: 'session-1',
      parentMsgId: 10,
    });

    expect(
      consumeMatchingThreadOpenRequest({
        sessionId: 'session-1',
        parentMsgId: 10,
        parentMsgKind: 'task',
      }),
    ).not.toBeNull();
  });

  it('notifies subscribers when a request is made', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeThreadOpenRequests(listener);

    requestOpenThreadFromFeed({
      sessionId: 'session-2',
      parentMsgId: 20,
    });

    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    consumeMatchingThreadOpenRequest({
      sessionId: 'session-2',
      parentMsgId: 20,
    });
  });
});
