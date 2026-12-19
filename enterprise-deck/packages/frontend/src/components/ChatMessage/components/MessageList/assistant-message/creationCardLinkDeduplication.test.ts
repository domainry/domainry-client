import { describe, expect, it } from 'vitest';

import {
  getMarkdownLinkDeduplicationReferences,
  stripCreationCardLinksFromMarkdown,
} from './creationCardLinkDeduplication';

describe('stripCreationCardLinksFromMarkdown', () => {
  it('removes a file link already represented by a website card', () => {
    expect(
      stripCreationCardLinksFromMarkdown(
        '贪吃蛇游戏已经就绪，并在浏览器中打开了：[snake.html](file:///Users/me/plan/snake.html)',
        [{ url: 'file:///Users/me/plan/snake.html' }],
      ),
    ).toBe('贪吃蛇游戏已经就绪，并在浏览器中打开了');
  });

  it('matches relative Markdown card paths against absolute links', () => {
    expect(
      stripCreationCardLinksFromMarkdown(
        '报告已完成：[report.md](/Users/me/project/docs/report.md)。',
        [{ path: 'docs/report.md' }],
      ),
    ).toBe('报告已完成。');
  });

  it('removes an empty list item left by a duplicated link', () => {
    expect(
      stripCreationCardLinksFromMarkdown(
        ['可查看：', '- [report.md](/Users/me/project/report.md)', '', '其他说明'].join('\n'),
        [{ path: '/Users/me/project/report.md' }],
      ),
    ).toBe(['可查看：', '', '其他说明'].join('\n'));
  });

  it('keeps unrelated links and fenced code unchanged', () => {
    const markdown = [
      '[参考资料](https://example.com)',
      '```md',
      '[report.md](/Users/me/project/report.md)',
      '```',
    ].join('\n');

    expect(
      stripCreationCardLinksFromMarkdown(markdown, [{ path: '/Users/me/project/report.md' }]),
    ).toBe(markdown);
  });

  it('keeps duplicate links inside all code forms', () => {
    const duplicateLink = '[report.md](/Users/me/project/report.md)';
    const markdown = [
      `Inline: \`${duplicateLink}\``,
      '~~~md',
      duplicateLink,
      '~~~',
      '````md',
      '```md',
      duplicateLink,
      '```',
      '````',
    ].join('\n');

    expect(
      stripCreationCardLinksFromMarkdown(markdown, [{ path: '/Users/me/project/report.md' }]),
    ).toBe(markdown);
  });

  it('keeps duplicated creation links inside GFM table cells', () => {
    const markdown = [
      '| 文件 | 技术 |',
      '| --- | --- |',
      '| [snake_classic.html](/Users/me/plan/snake_classic.html) | HTML/Canvas |',
      '| [snake_neon.html](/Users/me/plan/snake_neon.html) | HTML/Canvas |',
    ].join('\n');

    expect(
      stripCreationCardLinksFromMarkdown(markdown, [
        { path: '/Users/me/plan/snake_classic.html' },
        { path: '/Users/me/plan/snake_neon.html' },
      ]),
    ).toBe(markdown);
  });

  it('keeps table links when another cell contains inline code', () => {
    const markdown = [
      '| 文件 | 技术 |',
      '| --- | --- |',
      '| [snake.html](/Users/me/plan/snake.html) | `HTML/Canvas` |',
    ].join('\n');

    expect(
      stripCreationCardLinksFromMarkdown(markdown, [{ path: '/Users/me/plan/snake.html' }]),
    ).toBe(markdown);
  });
});
