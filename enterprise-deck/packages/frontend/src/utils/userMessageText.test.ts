import type { UserMessageBody } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { getUserMessagePlainText } from './userMessageText';

function createMessage(content: UserMessageBody['content']): UserMessageBody {
  return {
    content,
    thinkLevel: 0,
  } as UserMessageBody;
}

describe('getUserMessagePlainText', () => {
  it('preserves paragraph boundaries with newlines', () => {
    const message = createMessage([
      { type: 'paragraph', content: [{ type: 'text', text: 'first line' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'second line' }] },
    ]);

    expect(getUserMessagePlainText(message)).toBe('first line\nsecond line');
  });

  it('keeps inline text fragments in the same paragraph together', () => {
    const message = createMessage([
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'hello' },
          { type: 'mention', name: 'file.ts', path: '/tmp/file.ts', id: '1' },
          { type: 'text', text: ' world' },
        ],
      },
    ]);

    expect(getUserMessagePlainText(message)).toBe('hello world');
  });

  it('trims after joining paragraphs and supports max length', () => {
    const message = createMessage([
      { type: 'paragraph', content: [{ type: 'text', text: '  abc' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'def  ' }] },
    ]);

    expect(getUserMessagePlainText(message, 5)).toBe('abc\nd');
  });
});
