import { describe, expect, it } from 'vitest';

import { normalizePlanMarkdownContent } from './normalizePlanMarkdownContent';

describe('normalizePlanMarkdownContent', () => {
  it('converts prose breaks without changing code examples', () => {
    const content = [
      'First<br>Second',
      '`const br = "<br>"`',
      '```html',
      '<div>Before<br>After</div>',
      '```',
    ].join('\n');

    expect(normalizePlanMarkdownContent(content)).toBe(
      [
        'First\n\nSecond',
        '`const br = "<br>"`',
        '```html',
        '<div>Before<br>After</div>',
        '```',
      ].join('\n'),
    );
  });
});
