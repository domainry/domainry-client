import type { UserMessageBody } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

function createMessage(mode: 'normal' | 'longrun'): UserMessageBody {
  return {
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }],
    mode,
    thinkLevel: 0,
  } as UserMessageBody;
}

describe('getCreateSessionModeFromMessage', () => {
  it('does not create LongRun sessions from chatbox messages', async () => {
    const { getCreateSessionModeFromMessage } = await import('./sessionCreateMode');

    expect(getCreateSessionModeFromMessage(createMessage('longrun'))).toBeUndefined();
    expect(getCreateSessionModeFromMessage(createMessage('normal'))).toBeUndefined();
  });
});

describe('normalizeMessageForRuntime', () => {
  it('normalizes stale LongRun messages for runtime send', async () => {
    const { normalizeMessageForRuntime, normalizeLongRunModeForRuntime } = await import(
      './sessionCreateMode'
    );

    expect(normalizeLongRunModeForRuntime('longrun')).toBe('normal');
    expect(normalizeMessageForRuntime(createMessage('longrun')).mode).toBe('normal');
  });
});
