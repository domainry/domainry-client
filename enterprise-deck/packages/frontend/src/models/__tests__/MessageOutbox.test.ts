import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentStreamEvent, UserMessageBody } from '@verdent/shared';

import {
  MessageOutbox,
  PENDING_TTL_MS,
  PENDING_TURN_ID_PREFIX,
  isPendingTurnId,
  signContent,
} from '../MessageOutbox';

type UserMessageEvent = Extract<AgentStreamEvent, { type: 'user-message' }>;

function makeTextBody(text: string): UserMessageBody {
  return {
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  } as UserMessageBody;
}

function makeEcho(
  body: UserMessageBody,
  ts: number,
  msgId: number | string = 42,
): UserMessageEvent {
  return {
    type: 'user-message',
    message: body,
    msgId,
    userMessageTimestamp: ts,
  };
}

describe('MessageOutbox', () => {
  let outbox: MessageOutbox;

  beforeEach(() => {
    vi.useFakeTimers();
    outbox = new MessageOutbox();
  });

  afterEach(() => {
    outbox.dispose();
    vi.useRealTimers();
  });

  it('enqueue returns a unique nonce and grows the pending list', () => {
    const a = outbox.enqueue({ message: makeTextBody('hi'), timestamp: 1000 });
    const b = outbox.enqueue({ message: makeTextBody('yo'), timestamp: 1001 });

    expect(a).not.toBe(b);
    expect(outbox.pending).toHaveLength(2);
    expect(outbox.pending[0].nonce).toBe(a);
    expect(outbox.pending[1].nonce).toBe(b);
    expect(outbox.hasPending).toBe(true);
  });

  it('asTurns projects each pending entry to a ChatTurnData with wip=true and pending id prefix', () => {
    const nonce = outbox.enqueue({ message: makeTextBody('hello'), timestamp: 2000 });
    const [turn] = outbox.asTurns();

    expect(turn.wip).toBe(true);
    expect(turn.userMessageType).toBe('input');
    expect(turn.userMessage).toEqual(makeTextBody('hello'));
    expect(turn.userMessageTimestamp).toBe(2000);
    expect(typeof turn.userMessageId).toBe('string');
    expect(turn.userMessageId).toBe(`${PENDING_TURN_ID_PREFIX}${nonce}`);
    expect(isPendingTurnId(turn.userMessageId)).toBe(true);
  });

  it('resolveByEcho removes the signature-matching pending entry (FIFO on ties)', () => {
    outbox.enqueue({ message: makeTextBody('first'), timestamp: 1000 });
    outbox.enqueue({ message: makeTextBody('second'), timestamp: 2000 });

    const removed = outbox.resolveByEcho(makeEcho(makeTextBody('second'), 2001));

    expect(removed).toBe(true);
    expect(outbox.pending).toHaveLength(1);
    expect(outbox.pending[0].message).toEqual(makeTextBody('first'));
  });

  it('resolveByEcho with no signature match falls back to oldest in-window entry', () => {
    // Server rewrites content (e.g. inserts a system tag) — signature no longer matches,
    // but we must not leak the pending entry forever.
    outbox.enqueue({ message: makeTextBody('original'), timestamp: 1000 });

    const removed = outbox.resolveByEcho(makeEcho(makeTextBody('server rewrote this'), 1200));

    expect(removed).toBe(true);
    expect(outbox.pending).toHaveLength(0);
  });

  it('resolveByEcho returns false when outbox is empty', () => {
    expect(outbox.resolveByEcho(makeEcho(makeTextBody('anything'), 0))).toBe(false);
  });

  it('fail removes the matching entry and is a no-op for unknown nonce', () => {
    const nonce = outbox.enqueue({ message: makeTextBody('boom'), timestamp: 1000 });
    outbox.fail('not-a-real-nonce');
    expect(outbox.pending).toHaveLength(1);

    outbox.fail(nonce);
    expect(outbox.pending).toHaveLength(0);
    expect(outbox.hasPending).toBe(false);
  });

  it('clear wipes every pending entry', () => {
    outbox.enqueue({ message: makeTextBody('a'), timestamp: 1 });
    outbox.enqueue({ message: makeTextBody('b'), timestamp: 2 });

    outbox.clear();

    expect(outbox.pending).toHaveLength(0);
    expect(outbox.hasPending).toBe(false);
  });

  it('TTL auto-fails a pending entry after PENDING_TTL_MS', () => {
    outbox.enqueue({ message: makeTextBody('will-expire'), timestamp: 1000 });
    expect(outbox.pending).toHaveLength(1);

    vi.advanceTimersByTime(PENDING_TTL_MS - 1);
    expect(outbox.pending).toHaveLength(1);

    vi.advanceTimersByTime(2);
    expect(outbox.pending).toHaveLength(0);
  });

  it('TTL does NOT fire once the entry has been resolved', () => {
    outbox.enqueue({ message: makeTextBody('resolved'), timestamp: 1000 });
    outbox.resolveByEcho(makeEcho(makeTextBody('resolved'), 1000));

    // Fast-forward well beyond TTL: no throw, pending stays empty.
    vi.advanceTimersByTime(PENDING_TTL_MS * 2);
    expect(outbox.pending).toHaveLength(0);
  });

  it('dispose cancels pending TTL timers', () => {
    outbox.enqueue({ message: makeTextBody('x'), timestamp: 1000 });
    outbox.dispose();
    vi.advanceTimersByTime(PENDING_TTL_MS * 2);
    // Nothing throws; pending list is unchanged by the disposed timers.
    expect(outbox.pending).toHaveLength(1);
  });
});

describe('signContent', () => {
  it('is invariant to whitespace collapsing', () => {
    const a = signContent(makeTextBody('hello   world'));
    const b = signContent(makeTextBody(' hello world '));
    expect(a).toBe(b);
  });

  it('differs for different texts', () => {
    expect(signContent(makeTextBody('foo'))).not.toBe(signContent(makeTextBody('bar')));
  });

  it('ignores empty paragraphs / text nodes', () => {
    const body: UserMessageBody = {
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '  ' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'real' }] },
      ],
    } as UserMessageBody;
    expect(signContent(body)).toBe(signContent(makeTextBody('real')));
  });

  it('command signature is stable across slash-command expansion (content excluded)', () => {
    const before: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'command', command: 'deploy', content: '' }] }],
    } as UserMessageBody;
    const after: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'command', command: 'deploy', content: 'npm run build && deploy.sh' }] }],
    } as UserMessageBody;
    expect(signContent(before)).toBe(signContent(after));
  });

  it('img signature is stable across blob-url to real-path transition (path excluded)', () => {
    const optimistic: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'img', path: 'blob:http://localhost/abc-123', size: 12345, alt: 'x', mimeType: 'image/png' }] }],
    } as UserMessageBody;
    const echoed: UserMessageBody = {
      content: [{ type: 'paragraph', content: [{ type: 'img', path: '/Users/foo/.verdent/artifacts/images/abc.png', size: 12345, alt: 'x', mimeType: 'image/png' }] }],
    } as UserMessageBody;
    expect(signContent(optimistic)).toBe(signContent(echoed));
  });
});

describe('isPendingTurnId', () => {
  it('matches the `pending:` prefix and rejects everything else', () => {
    expect(isPendingTurnId('pending:abc')).toBe(true);
    expect(isPendingTurnId('not-pending')).toBe(false);
    expect(isPendingTurnId(123)).toBe(false);
    expect(isPendingTurnId(null)).toBe(false);
    expect(isPendingTurnId(undefined)).toBe(false);
  });
});
