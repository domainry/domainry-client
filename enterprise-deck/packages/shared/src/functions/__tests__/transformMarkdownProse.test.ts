import { describe, expect, it } from 'vitest';

import { transformMarkdownProse } from '../transformMarkdownProse.js';

describe('transformMarkdownProse', () => {
  const replaceToken = (value: string) => value.replaceAll('TOKEN', 'changed');

  it('transforms prose while preserving fenced and indented code', () => {
    const markdown = [
      'TOKEN outside',
      '~~~md',
      'TOKEN in tilde fence',
      '~~~',
      '````md',
      '```',
      'TOKEN in nested fence',
      '```',
      '````',
      '    TOKEN in indented code',
    ].join('\n');

    expect(transformMarkdownProse(markdown, replaceToken)).toBe(
      [
        'changed outside',
        '~~~md',
        'TOKEN in tilde fence',
        '~~~',
        '````md',
        '```',
        'TOKEN in nested fence',
        '```',
        '````',
        '    TOKEN in indented code',
      ].join('\n'),
    );
  });

  it('preserves inline code with matching backtick delimiters', () => {
    expect(
      transformMarkdownProse(
        'TOKEN `TOKEN` and ``code with ` TOKEN`` then TOKEN',
        replaceToken,
      ),
    ).toBe('changed `TOKEN` and ``code with ` TOKEN`` then changed');
  });

  it('restores code regions that contain dollar replacement patterns', () => {
    const markdown = [
      'TOKEN outside',
      '```bash',
      "printf $'a'",
      'echo $$',
      '```',
      'TOKEN with `cost$` and `$&` inline code',
      '```bash',
      'sed "s/x/$\'y\'/"',
      '```',
      'TOKEN tail',
    ].join('\n');

    expect(transformMarkdownProse(markdown, replaceToken)).toBe(
      [
        'changed outside',
        '```bash',
        "printf $'a'",
        'echo $$',
        '```',
        'changed with `cost$` and `$&` inline code',
        '```bash',
        'sed "s/x/$\'y\'/"',
        '```',
        'changed tail',
      ].join('\n'),
    );
  });
});
