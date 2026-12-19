import { describe, expect, it } from 'vitest';
import { messageSerializer } from '../MessageSerializer.js';
import type { UserMessageBlock, UserMessageBody } from '../../types/index.js';

function textBlock(text: string): UserMessageBlock {
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function bodyOf(blocks: UserMessageBlock[]): UserMessageBody {
  return { content: blocks } as UserMessageBody;
}

function isWhitespaceOnlyTextPart(part: { type: string; text?: string }): boolean {
  return part.type === 'text' && (part.text ?? '').trim().length === 0;
}

describe('userMessageToVerdentJSONMessage', () => {
  it('preserves paragraph newlines inside text parts instead of standalone whitespace parts', () => {
    // Regression: paragraph separators used to be emitted as standalone
    // `{ type: 'text', text: '\n' }` parts. The provider outbound sanitizer
    // drops whitespace-only text parts, so every model received the
    // paragraphs concatenated without newlines ("applebananamaster...").
    const message = messageSerializer.userMessageToVerdentJSONMessage(
      bodyOf([textBlock('Repeat the following:'), textBlock('apple'), textBlock('banana')]),
    );

    expect(message.content.some(isWhitespaceOnlyTextPart)).toBe(false);

    const joinedText = message.content
      .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
      .map(part => part.text)
      .join('');
    expect(joinedText).toBe('Repeat the following:\napple\nbanana');
  });

  it('merges adjacent text parts into a single part for the common all-text case', () => {
    const message = messageSerializer.userMessageToVerdentJSONMessage(
      bodyOf([textBlock('line one'), textBlock('line two')]),
    );

    // A single text part lets convertPromptToInput take the plain-string
    // shortcut, which is immune to part-level whitespace filtering.
    expect(message.content).toEqual([{ type: 'text', text: 'line one\nline two' }]);
  });

  it('attaches paragraph separators to text neighbors around non-text parts', () => {
    const mentionBlock: UserMessageBlock = {
      type: 'paragraph',
      content: [{ type: 'mention', path: '/tmp/a.ts', name: 'a.ts' }],
    };
    const message = messageSerializer.userMessageToVerdentJSONMessage(
      bodyOf([textBlock('before'), mentionBlock, textBlock('after')]),
    );

    const types = message.content.map(part => part.type);
    expect(types).toEqual(['text', 'mention', 'text']);
    expect(message.content[0]).toEqual({ type: 'text', text: 'before\n' });
    expect(message.content[2]).toEqual({ type: 'text', text: '\nafter' });
  });

  it('does not mutate the original message body when merging text parts', () => {
    const body = bodyOf([textBlock('first'), textBlock('second')]);
    messageSerializer.userMessageToVerdentJSONMessage(body);

    expect(body.content[0]?.content[0]).toEqual({ type: 'text', text: 'first' });
    expect(body.content[1]?.content[0]).toEqual({ type: 'text', text: 'second' });
  });

  it('keeps rawText paragraph joining unchanged', () => {
    const message = messageSerializer.userMessageToVerdentJSONMessage(
      bodyOf([textBlock('one'), textBlock('two')]),
    );
    expect(message.rawText).toBe('one\n\ntwo\n\n');
  });
});
