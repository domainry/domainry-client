import { describe, expect, it } from 'vitest';

import { fenceAwareSplit, splitIntoStreamingMarkdownBlocks } from './useSplitStreamingText';

describe('splitIntoStreamingMarkdownBlocks', () => {
  it('splits plain text by double newline', () => {
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks('block1\n\nblock2\n\nstreaming');
    expect(committed).toEqual(['block1', 'block2']);
    expect(trailing).toBe('streaming');
  });

  it('keeps ordered list items in one markdown block', () => {
    const text = [
      'Now let me start the actual implementation. The plan:',
      '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
      '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
      '3. **Update `VariantBucket`** to hold an array of pieces.',
      'Let me start:',
    ].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      [
        'Now let me start the actual implementation. The plan:',
        '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
        '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
        '3. **Update `VariantBucket`** to hold an array of pieces.',
      ].join('\n\n'),
    ]);
    expect(trailing).toBe('Let me start:');
  });

  it('keeps loose list item paragraphs in the same markdown block', () => {
    const text = [
      'Review results:',
      '- **Direction control**: direct reversal is rejected.',
      '  The second paragraph still belongs to the first item.',
      '- **Collision detection**: wall collisions end the game.',
      'Done.',
    ].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      [
        'Review results:',
        '- **Direction control**: direct reversal is rejected.',
        '  The second paragraph still belongs to the first item.',
        '- **Collision detection**: wall collisions end the game.',
      ].join('\n\n'),
    ]);
    expect(trailing).toBe('Done.');
  });

  it('does not split an indented fenced code block inside a list item', () => {
    const text = [
      '- Example:',
      '  ```ts\n  const first = 1;',
      '  const second = 2;\n  ```',
      '- Next item',
      'Done.',
    ].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      [
        '- Example:',
        '  ```ts\n  const first = 1;',
        '  const second = 2;\n  ```',
        '- Next item',
      ].join('\n\n'),
    ]);
    expect(trailing).toBe('Done.');
  });

  it('does not split display math containing blank lines', () => {
    const text = ['Before', '$$\na + b', 'c + d\n$$', 'After'].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual(['Before', '$$\na + b\n\nc + d\n$$']);
    expect(trailing).toBe('After');
  });

  it('keeps reference links and their later definitions in one parse tree', () => {
    const text = [
      'Read the [guide][docs] before continuing.',
      'This paragraph separates the definition.',
      '[docs]: https://example.com/guide',
    ].join('\n\n');

    expect(splitIntoStreamingMarkdownBlocks(text)).toEqual({
      committed: [],
      trailing: text,
    });
  });

  it('keeps shortcut reference definitions in one parse tree', () => {
    const text = [
      'Read [docs] before continuing.',
      'This paragraph separates the definition.',
      '[docs]: https://example.com/guide',
    ].join('\n\n');

    expect(splitIntoStreamingMarkdownBlocks(text)).toEqual({
      committed: [],
      trailing: text,
    });
  });

  it('still splits unrelated paragraphs for streaming memoization', () => {
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks('first paragraph\n\nsecond paragraph');
    expect(committed).toEqual(['first paragraph']);
    expect(trailing).toBe('second paragraph');
  });

  it('stops merging ordinary paragraphs after an ordered list ends', () => {
    const text = [
      'Now let me start the actual implementation. The plan:',
      '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
      '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
      'Let me start:',
      'Ordinary follow-up paragraph.',
    ].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      [
        'Now let me start the actual implementation. The plan:',
        '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
        '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
      ].join('\n\n'),
      'Let me start:',
    ]);
    expect(trailing).toBe('Ordinary follow-up paragraph.');
  });

  it('keeps list group separate from an unrelated paragraph before the list intro', () => {
    const text = [
      'Unrelated paragraph before the list intro.',
      'Now let me start the actual implementation. The plan:',
      '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
      '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
      'Let me start:',
    ].join('\n\n');

    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      'Unrelated paragraph before the list intro.',
      [
        'Now let me start the actual implementation. The plan:',
        '1. **Refactor `VehicleGeo` and the `geo()` helper**: keep backwards compat.',
        '2. **Add an `articulated()` helper** that builds a multi-piece vehicle.',
      ].join('\n\n'),
    ]);
    expect(trailing).toBe('Let me start:');
  });

  it('does not split inside a fenced code block with blank lines', () => {
    const text = 'before\n\n```html\n<div>\n\n<p>hello</p>\n```\n\nafter';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      'before',
      '```html\n<div>\n\n<p>hello</p>\n```',
    ]);
    expect(trailing).toBe('after');
  });

  it('does not split inside an unclosed fence during streaming', () => {
    const text = 'intro\n\n```ts\nconst a = 1;\n\nconst b = 2;';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual(['intro']);
    expect(trailing).toBe('```ts\nconst a = 1;\n\nconst b = 2;');
  });

  it('handles nested fences with different backtick counts', () => {
    const text = 'start\n\n````md\n```html\n<div>\n```\n\nstill inside\n````\n\nend';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([
      'start',
      '````md\n```html\n<div>\n```\n\nstill inside\n````',
    ]);
    expect(trailing).toBe('end');
  });

  it('handles tilde fences', () => {
    const text = 'a\n\n~~~py\nx = 1\n\ny = 2\n~~~\n\nb';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual(['a', '~~~py\nx = 1\n\ny = 2\n~~~']);
    expect(trailing).toBe('b');
  });

  it('returns empty when text is empty', () => {
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks('');
    expect(committed).toEqual([]);
    expect(trailing).toBe('');
  });

  it('handles text with no double newlines', () => {
    const text = 'single block\nwith lines';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual([]);
    expect(trailing).toBe('single block\nwith lines');
  });

  it('handles multiple code blocks separated by double newlines', () => {
    const text = '```js\na()\n```\n\n```py\nb()\n```\n\nend';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
    expect(committed).toEqual(['```js\na()\n```', '```py\nb()\n```']);
    expect(trailing).toBe('end');
  });

  it('keeps the previous exported fence helper compatible', () => {
    const text = 'a\n\nb';
    expect(fenceAwareSplit(text)).toEqual(splitIntoStreamingMarkdownBlocks(text));
  });
});
