import { describe, expect, it } from 'vitest';

import { normalizeUserMessageBlocksForDoc } from '../components/RichTextEditor/normalizeUserMessageBlocksForDoc';

describe('normalizeUserMessageBlocksForDoc', () => {
  it('drops invalid empty text nodes and removes paragraphs that only contain them', () => {
    expect(
      normalizeUserMessageBlocksForDoc([
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '' },
            { type: 'text', text: 'hello' },
          ],
        },
      ]),
    ).toEqual([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'hello' }],
      },
    ]);
  });

  it('keeps image-only paragraphs out of the doc payload', () => {
    expect(
      normalizeUserMessageBlocksForDoc([
        {
          type: 'paragraph',
          content: [
            {
              type: 'img',
              path: '/tmp/a.png',
              alt: 'a',
              size: 123,
              mimeType: 'image/png',
            },
          ],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'body' }],
        },
      ]),
    ).toEqual([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'body' }],
      },
    ]);
  });

  it('collapses a whitespace-only restored message so the editor remains empty', () => {
    expect(
      normalizeUserMessageBlocksForDoc([
        {
          type: 'paragraph',
          content: [{ type: 'text', text: '  \n  ' }],
        },
      ]),
    ).toEqual([]);
  });

  it('preserves spacing text when a restored message contains a meaningful inline node', () => {
    expect(
      normalizeUserMessageBlocksForDoc([
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: ' ' },
            { type: 'mention', name: 'file.ts', path: '/tmp/file.ts', id: '1' },
            { type: 'text', text: ' ' },
          ],
        },
      ]),
    ).toEqual([
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: ' ' },
          { type: 'mention', name: 'file.ts', path: '/tmp/file.ts', id: '1' },
          { type: 'text', text: ' ' },
        ],
      },
    ]);
  });
});
