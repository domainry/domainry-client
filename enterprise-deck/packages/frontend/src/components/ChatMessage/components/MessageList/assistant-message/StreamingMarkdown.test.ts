import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MemoizedMarkdown,
  normalizeMarkdownContent,
  StreamingMarkdownWithBlocks,
  segmentStreamingText,
} from './StreamingMarkdown';
import {
  StreamingPlainText,
  StreamingSegmentTimelineProvider,
  StreamingTimelineReveal,
} from './StreamingTextSegments';

import { splitIntoStreamingMarkdownBlocks } from './useSplitStreamingText';

const components = {};

describe('math syntax compatibility', () => {
  it('preserves the caller span renderer around ordinary KaTeX elements', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(React.createElement(MemoizedMarkdown, {
      content: '$x$',
      components: { span: ({ node: _node, ...props }) => React.createElement('span', { ...props, 'data-custom-span': true }) },
    }));
    expect(container.querySelector('.message-math-inline .katex')?.hasAttribute('data-custom-span')).toBe(true);
    expect(container.querySelectorAll('.message-math-inline')).toHaveLength(1);
  });

  it.each([false, true])('preserves Markdown boundaries around bracket math (streaming: %s)', streaming => {
    const cases = [
      { content: String.raw`\\[x\\]`, formulas: [], display: 0 },
      { content: String.raw`\[x\]`, formulas: ['x'], display: 1 },
      { content: String.raw`Before \[x\] after`, formulas: ['x'], display: 1 },
      { content: String.raw`\[x\] then \[y\]`, formulas: ['x', 'y'], display: 2 },
      { content: '\\[x\\] after\n\\[y\\]', formulas: ['x', 'y'], display: 2 },
      { content: String.raw`\[x\]   `, formulas: ['x'], display: 1 },
      { content: String.raw`\(\text{\[}\)`, formulas: [String.raw`\text{\[}`], display: 0 },
      { content: String.raw`$\text{\[}$`, formulas: [String.raw`\text{\[}`], display: 0 },
      { content: String.raw`[link](https://example.com/\[x\])`, formulas: [], display: 0 },
      { content: '- Item\n\n    \\[\n    x\n    \\]', formulas: ['x'], display: 1 },
      { content: '\\[x\n\ny\\]\n\nAfter', formulas: ['x\n\ny'], display: 1 },
      { content: '- \\[x\n\n  y\\]\n\nAfter', formulas: ['x\n\ny'], display: 1 },
      { content: String.raw`Unclosed: \[x`, formulas: [], display: 0 },
      { content: '```text\n\\[x\\]\n```', formulas: [], display: 0 },
      { content: '    \\[x\\]', formulas: [], display: 0 },
    ];
    for (const { content, formulas, display } of cases) {
      const { committed, trailing } = splitIntoStreamingMarkdownBlocks(content);
      const element = streaming
        ? React.createElement(StreamingMarkdownWithBlocks, { committedBlocks: committed, streamingContent: trailing, components })
        : React.createElement(MemoizedMarkdown, { content, components });
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(element);
      expect(Array.from(container.querySelectorAll('annotation'), node => node.textContent?.trim())).toEqual(formulas);
      expect(container.querySelectorAll('.katex-display')).toHaveLength(display);
      if (content.startsWith('[link]')) expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/%5Bx%5D');
      if (content.endsWith('After')) expect(container.textContent).toContain('After');
    }
  });

  it('handles every prefix of a display formula without splitting or throwing', () => {
    const formula = '\\[\nx\n\ny\n\\]';
    for (let length = 1; length <= formula.length; length++) {
      const { committed, trailing } = splitIntoStreamingMarkdownBlocks(formula.slice(0, length));
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: committed, streamingContent: trailing, components,
      }));
      expect(container.querySelectorAll('.katex')).toHaveLength(length === formula.length ? 1 : 0);
    }
  });

  it.each([false, true])('preserves explicit inline delimiters across line breaks (streaming: %s)', streaming => {
    const content = '\\(\nx^2\n\\)';
    const { committed, trailing } = splitIntoStreamingMarkdownBlocks(content);
    const element = streaming
      ? React.createElement(StreamingMarkdownWithBlocks, { committedBlocks: committed, streamingContent: trailing, components })
      : React.createElement(MemoizedMarkdown, { content, components });
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(element);
    expect(container.querySelectorAll('.katex')).toHaveLength(1);
    expect(container.querySelectorAll('.katex-display')).toHaveLength(0);
    expect(container.querySelector('annotation')?.textContent?.trim()).toBe('x^2');
  });

  it.each([false, true])('distinguishes currency from math at the rendering boundary (streaming: %s)', streaming => {
    const cases: [string, string[]][] = [
      ['费用是 $8–9/小时，包含工程实施和质量保证；另一种方案是每人每月 $20。', []],
      ['$20 and $x^2$', ['x^2']],
      ['$x$2 and $y$', ['y']],
      ['$ x $ and $x $ and $ x$', []],
      ['$a$$b$', ['a', 'b']],
      ['$x+\ny$', ['x+\ny']],
      [String.raw`\(\text{cost: \$20}\)`, [String.raw`\text{cost: \$20}`]],
      [String.raw`\\(x\\)`, []],
      [String.raw`Unclosed: \(x`, []],
      [String.raw`\(x\)\(y\)`, ['x', 'y']],
      ['\\$20 and \\$30; code: `$x$`', []],
      [String.raw`Explicit: \( x \)20 and $$y$$2`, [' x ', 'y']],
      ['> $x^2$\n\n- $y^2$', ['x^2', 'y^2']],
    ];
    for (const [content, formulas] of cases) {
      const { committed, trailing } = splitIntoStreamingMarkdownBlocks(content);
      const element = streaming
        ? React.createElement(StreamingMarkdownWithBlocks, {
            committedBlocks: committed, streamingContent: trailing, components,
          })
        : React.createElement(MemoizedMarkdown, { content, components });
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(element);
      expect(Array.from(container.querySelectorAll('annotation'), node => node.textContent)).toEqual(formulas);
      if (content.startsWith('费用')) expect(container.textContent).toBe(content);
      if (content.startsWith('$20')) expect(container.textContent).toMatch(/^\$20 and /);
    }
  });

  it('keeps every streamed currency prefix as prose and allows a later formula', () => {
    const amount = '费用是 $8–9/小时，包含工程实施和质量保证；另一种方案是每人每月 $20。';
    const content = `${amount}\n\nFormula: $x^2$`;
    for (let length = 1; length <= content.length; length++) {
      const prefix = content.slice(0, length);
      const { committed, trailing } = splitIntoStreamingMarkdownBlocks(prefix);
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: committed, streamingContent: trailing, components,
      }));
      expect(container.querySelectorAll('.katex')).toHaveLength(length === content.length ? 1 : 0);
      if (length <= amount.length) expect(container.textContent).toBe(prefix.trimEnd());
    }
  });

  it('keeps a display formula intact through real streaming block splitting', () => {
    const formula = String.raw`\[
x^2

y^2
\]`;
    for (const text of [formula, `${formula}\n\nAfter`]) {
      const { committed, trailing } = splitIntoStreamingMarkdownBlocks(text);
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(
        React.createElement(StreamingMarkdownWithBlocks, {
          committedBlocks: committed, streamingContent: trailing, components,
        }),
      );
      expect(container.querySelectorAll('.katex-display')).toHaveLength(1);
      expect(container.querySelector('annotation')?.textContent).toBe('x^2\n\ny^2');
    }
  });

  it.each([
    ['> ', '> ', 'blockquote'],
    ['- ', '  ', 'li'],
    ['> - ', '>   ', 'blockquote li'],
  ])('keeps display math inside %s Markdown containers', (opening, continuation, selector) => {
    const content = `${opening}\\[\n${continuation}x^2\n${continuation}\\]`;
    expect(normalizeMarkdownContent(content)).toBe(
      content,
    );
    for (const element of [
      React.createElement(MemoizedMarkdown, { content, components }),
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: [], streamingContent: content, components,
      }),
    ]) {
      const container = document.createElement('div');
      container.innerHTML = renderToStaticMarkup(element);
      expect(container.querySelectorAll('.katex-display')).toHaveLength(1);
      expect(container.querySelector(`${selector} .katex-display`)).not.toBeNull();
      expect(container.querySelector('annotation')?.textContent).toBe('x^2');
    }
  });

  it.each([false, true])('preserves existing formulas and code examples (streaming: %s)', streaming => {
    const content = [
      'Single-dollar formula: $x^2$.',
      String.raw`Inline: \(x^2 + y^2\).`,
      String.raw`\[
\frac{1}{2}
\]`,
      '$$\na + b\n$$',
      'Code: `\\(x\\) $20`.',
      '```text\n\\[x\\] $20\n```',
    ].join('\n\n');
    const element = streaming
      ? React.createElement(StreamingMarkdownWithBlocks, {
          committedBlocks: [], streamingContent: content, components,
        })
      : React.createElement(MemoizedMarkdown, { content, components });
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(element);

    expect(container.querySelectorAll('.katex')).toHaveLength(4);
    expect(container.querySelectorAll('.katex-display')).toHaveLength(2);
    expect(container.querySelector('code')?.textContent).toBe(String.raw`\(x\) $20`);
    expect(container.querySelector('pre code')?.textContent).toBe('\\[x\\] $20\n');
  });
});

describe('prefixed file links', () => {
  it.each([
    ['[PPT](sandbox:/Users/demo/deck.pptx)', '/Users/demo/deck.pptx'],
    ['[PPT](artifact:/tmp/my deck.pptx)', '/tmp/my%20deck.pptx'],
    ['[PPT](attachment:C:/Users/demo/deck.pptx)', 'verdent-preview:///C:/Users/demo/deck.pptx'],
    ['[PPT](<output:/tmp/my deck.pptx>)', '/tmp/my%20deck.pptx'],
    ['[PPT][result]\n\n[result]: generated:/tmp/deck.pptx', '/tmp/deck.pptx'],
  ])('extracts the absolute path from %s', (content, href) => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content, components }),
    );
    expect(html).toContain(`href="${href}"`);
  });

  it.each(['javascript:/tmp/deck.pptx', 'data:/tmp/deck.pptx', 'artifact://host/deck.pptx', 'artifact:relative/deck.pptx'])('does not turn %s into a file link', url => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content: `[PPT](${url})`, components }),
    );
    expect(html).toContain('href=""');
  });

  it('preserves web links, image sources, and code examples', () => {
    const content = '[web](https://example.com/tmp/deck.pptx) ![image](artifact:/tmp/image.png) `sandbox:/tmp/deck.pptx`';
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content, components }),
    );
    expect(html).toContain('href="https://example.com/tmp/deck.pptx"');
    expect(html).not.toContain('src="/tmp/image.png"');
    expect(html).toContain('<code>sandbox:/tmp/deck.pptx</code>');
    expect(normalizeMarkdownContent('`[PPT](artifact:/tmp/deck.pptx)`')).toBe('`[PPT](artifact:/tmp/deck.pptx)`');
  });
});

describe('normalizeMarkdownContent', () => {
  it('normalizes a video written with image syntax into a link node', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: '![演示视频](/Users/demo/generated/video.mp4)',
        components,
      }),
    );

    expect(html).toContain('<a href="/Users/demo/generated/video.mp4">演示视频</a>');
    expect(html).not.toContain('<img');
  });

  it('keeps recognized image resources as image nodes', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: '![演示图片](/Users/demo/generated/image.webp)',
        components,
      }),
    );

    expect(html).toContain('<img');
    expect(html).toContain('src="/Users/demo/generated/image.webp"');
    expect(html).not.toContain('<a');
  });

  it('normalizes an encoded non-image path into a link node', () => {
    const content = '![演示视频](/Users/demo/generated/My%20Video.mp4?token=signed)';
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content, components }),
    );

    expect(html).toContain('<a href="/Users/demo/generated/My%20Video.mp4?token=signed">');
    expect(html).not.toContain('<img');
  });

  it('joins and normalizes a Windows markdown image path', () => {
    expect(
      normalizeMarkdownContent(
        '输出 ![小猫跳舞]\n(C:\\\\Users\\\\Lenovo\\\\.verdent\\\\generate_images\\\\cat.png)',
      ),
    ).toBe(
      '输出 ![小猫跳舞](verdent-preview:///C:/Users/Lenovo/.verdent/generate_images/cat.png)',
    );
  });

  it('normalizes a same-line Windows markdown image path', () => {
    expect(
      normalizeMarkdownContent(
        '![小猫跳舞](C:\\\\Users\\\\Lenovo\\\\.verdent\\\\generate_images\\\\cat.png)',
      ),
    ).toBe(
      '![小猫跳舞](verdent-preview:///C:/Users/Lenovo/.verdent/generate_images/cat.png)',
    );
  });

  it('normalizes a Windows markdown image path containing parentheses', () => {
    expect(
      normalizeMarkdownContent(
        '![小猫跳舞](C:\\\\Users\\\\Lenovo\\\\Pictures\\\\cat (1).png)',
      ),
    ).toBe(
      '![小猫跳舞](verdent-preview:///C:/Users/Lenovo/Pictures/cat%20%281%29.png)',
    );
  });

  it('normalizes a Unix markdown image path containing spaces', () => {
    const content =
      '![异星高等文明风](/Users/liuyongjiu/Program/workstation/verdent/verdent test/verdent-design/image.png)';

    expect(normalizeMarkdownContent(content)).toBe(
      '![异星高等文明风](</Users/liuyongjiu/Program/workstation/verdent/verdent test/verdent-design/image.png>)',
    );

    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content, components }),
    );
    expect(html).toContain('<img');
    expect(html).toContain('alt="异星高等文明风"');
  });

  it('normalizes a Unix markdown link destination containing spaces', () => {
    const content =
      '[Automation Templates EN.md](/Users/liangshuang/Downloads/Automation Templates EN.md)';

    expect(normalizeMarkdownContent(content)).toBe(
      '[Automation Templates EN.md](</Users/liangshuang/Downloads/Automation Templates EN.md>)',
    );

    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, { content, components }),
    );
    expect(html).toContain('<a');
    expect(html).toContain('Automation Templates EN.md</a>');
  });

  it('does not rewrite markdown syntax inside fenced code', () => {
    const content = [
      '<sup>[outside]</sup> \\(x\\)',
      '```md',
      '<sup>[inside]</sup> \\[y\\]',
      '![image](C:\\\\Users\\\\Name\\\\inside.png)',
      '```',
    ].join('\n');

    expect(normalizeMarkdownContent(content)).toBe(
      [
        '[outside] \\(x\\)',
        '```md',
        '<sup>[inside]</sup> \\[y\\]',
        '![image](C:\\\\Users\\\\Name\\\\inside.png)',
        '```',
      ].join('\n'),
    );
  });

  it('does not rewrite markdown syntax inside inline or indented code', () => {
    const content = [
      'Outside <sup>[1]</sup> and `\\(inline\\)`.',
      '    <sup>[code]</sup> \\[block\\]',
    ].join('\n');

    expect(normalizeMarkdownContent(content)).toBe(
      ['Outside [1] and `\\(inline\\)`.', '    <sup>[code]</sup> \\[block\\]'].join(
        '\n',
      ),
    );
  });

  it('allows local preview images without allowing dangerous link protocols', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content:
          '![图片](verdent-preview:///C:/Users/Lenovo/Pictures/cat.png) [危险链接](javascript:alert(1))',
        components,
      }),
    );

    expect(html).toContain('src="verdent-preview:///C:/Users/Lenovo/Pictures/cat.png"');
    expect(html).not.toContain('href="javascript:');
  });

  it.each([
    'feishu://docx/CYiPdJ37DoTXv9xcXHVckZ4cnjb?node_token=TkDCwUODgi6tKlktAhLcvy33nTc',
    'lark://docx/CYiPdJ37DoTXv9xcXHVckZ4cnjb?node_token=TkDCwUODgi6tKlktAhLcvy33nTc',
  ])('keeps an allowlisted knowledge citation link: %s', href => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: `[业务经营周报](${href})`,
        components,
      }),
    );

    expect(html).toContain(`href="${href}"`);
  });

  it('rejects credential-bearing external application links', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: '[危险引用](feishu://user:password@docx/document-token)',
        components,
      }),
    );

    expect(html).not.toContain('href="feishu:');
  });

  it('keeps a file:// link destination while still rejecting it as an image source', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content:
          '[设计总结](file:///Users/demo/knowmore/设计总结.md) ![图片](file:///Users/demo/knowmore/cat.png)',
        components,
      }),
    );

    expect(html).toContain(
      'href="file:///Users/demo/knowmore/%E8%AE%BE%E8%AE%A1%E6%80%BB%E7%BB%93.md"',
    );
    expect(html).not.toContain('src="file://');
  });

  it('does not join ordinary link labels across lines', () => {
    expect(normalizeMarkdownContent('[文档]\n(https://example.com)')).toBe(
      '[文档]\n(https://example.com)',
    );
  });

  it('does not join an image with a multiline destination', () => {
    expect(normalizeMarkdownContent('![图片]\n(https://example.com/\nimage.png)')).toBe(
      '![图片]\n(https://example.com/\nimage.png)',
    );
  });

  it('excludes an opening parenthesis and following CJK text from a bare URL', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: 'Chrome 打开 https://superset.verdent.app(确保已登录)',
        components,
      }),
    );

    expect(html).toContain('href="https://superset.verdent.app"');
    expect(html).toContain('https://superset.verdent.app</a>(确保已登录)');
  });

  it('keeps CJK URL path segments inside a bold bare URL', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: '**http://elder.localhost:8007/app/运营总览**',
        components,
      }),
    );

    expect(html).toContain(
      'href="http://elder.localhost:8007/app/%E8%BF%90%E8%90%A5%E6%80%BB%E8%A7%88"',
    );
    expect(html).toContain('>http://elder.localhost:8007/app/运营总览</a>');
  });

  it.each([
    [
      'https://example.com,然后登录',
      'href="https://example.com"',
      'https://example.com</a>,然后登录',
    ],
    [
      'https://example.com/app/运营总览,更多说明',
      'href="https://example.com/app/%E8%BF%90%E8%90%A5%E6%80%BB%E8%A7%88"',
      'https://example.com/app/运营总览</a>,更多说明',
    ],
  ])('keeps ASCII punctuation and CJK prose outside %s', (content, href, renderedText) => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content,
        components,
      }),
    );

    expect(html).toContain(href);
    expect(html).toContain(renderedText);
  });

  it('keeps an ASCII parenthesized URL path before a CJK path segment', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: 'https://example.com/releases(v2)/运营总览',
        components,
      }),
    );

    expect(html).toContain(
      'href="https://example.com/releases(v2)/%E8%BF%90%E8%90%A5%E6%80%BB%E8%A7%88"',
    );
    expect(html).toContain('>https://example.com/releases(v2)/运营总览</a>');
  });

  it('keeps a CJK path while excluding a trailing parenthetical note', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content: 'http://example.com/运营总览（确保已登录）',
        components,
      }),
    );

    expect(html).toContain(
      'href="http://example.com/%E8%BF%90%E8%90%A5%E6%80%BB%E8%A7%88"',
    );
    expect(html).toContain('http://example.com/运营总览</a>（确保已登录）');
  });

  it('excludes a fullwidth closing parenthesis and following CJK prose from a bare URL', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content:
          '在 Desk（http://crm.localhost:8000/app/user/Administrator）里把 email 改成你的地址',
        components,
      }),
    );

    expect(html).toContain(
      'href="http://crm.localhost:8000/app/user/Administrator"',
    );
    expect(html).toContain(
      'http://crm.localhost:8000/app/user/Administrator</a>）里把 email 改成你的地址',
    );
  });
});

describe('GFM strikethrough rendering', () => {
  it('keeps single tildes as text while preserving standard strikethrough', () => {
    const html = renderToStaticMarkup(
      React.createElement(MemoizedMarkdown, {
        content:
          '+1 = 24~48h；+3 = 72~96h（第3天当天）；+7 = 168~192h（第7天当天）\n\n~~removed~~',
        components,
      }),
    );

    expect(html).toContain('24~48h；+3 = 72~96h');
    expect(html).toContain('<del>removed</del>');
  });
});

describe('StreamingMarkdownWithBlocks list spacing scope', () => {
  it('only removes list top spacing when the whole response starts with a list', () => {
    const listAfterParagraph = renderToStaticMarkup(
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: ['介绍段落'],
        streamingContent: '1. 第一项',
        components,
      }),
    );
    const responseStartingWithList = renderToStaticMarkup(
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: [],
        streamingContent: '1. 第一项',
        components,
      }),
    );

    expect(listAfterParagraph).toContain('<span class="streaming-text"><ol>');
    expect(responseStartingWithList).toContain('<span class="streaming-text contents ');
  });

  it('restores the completed paragraph spacing while another block is streaming', () => {
    const html = renderToStaticMarkup(
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: ['First paragraph'],
        streamingContent: 'Second paragraph',
        components,
      }),
    );

    expect(html).toContain('[&amp;&gt;p:last-child]:!mb-5');
  });

  it('keeps paragraph spacing compact before a following list or code block', () => {
    const beforeList = renderToStaticMarkup(
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: ['Features:'],
        streamingContent: '- First feature',
        components,
      }),
    );
    const beforeCode = renderToStaticMarkup(
      React.createElement(StreamingMarkdownWithBlocks, {
        committedBlocks: ['Implementation:'],
        streamingContent: '```ts\nconst ready = true;\n```',
        components,
      }),
    );

    expect(beforeList).not.toContain('[&amp;&gt;p:last-child]:!mb-5');
    expect(beforeCode).not.toContain('[&amp;&gt;p:last-child]:!mb-5');
    expect(beforeList).toContain('[&amp;&gt;p:last-child]:!mb-0');
    expect(beforeCode).toContain('[&amp;&gt;p:last-child]:!mb-0');
  });
});

describe('StreamingMarkdownWithBlocks Codex-style streaming', () => {
  it('segments words while keeping whitespace and punctuation attached', () => {
    expect(segmentStreamingText('Hello, world!')).toEqual(['Hello, ', 'world!']);
    expect(segmentStreamingText('你好，世界。').join('')).toBe('你好，世界。');
  });

  it('animates streaming words as separate stable segments', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(StreamingMarkdownWithBlocks, {
            committedBlocks: [],
            streamingContent: 'Hello',
            components,
          }),
        );
      });
      const firstSegment = container.querySelector('.streaming-segment-fade');
      expect(firstSegment?.textContent).toBe('Hello');

      await act(async () => {
        root.render(
          React.createElement(StreamingMarkdownWithBlocks, {
            committedBlocks: [],
            streamingContent: 'Hello world!',
            components,
          }),
        );
      });

      const segments = container.querySelectorAll('.streaming-segment-fade');
      expect(segments).toHaveLength(2);
      expect(segments[0]).toBe(firstSegment);
      expect(segments[1]?.textContent).toBe('world!');
      expect(segments[1]?.getAttribute('style')).toContain('--streaming-segment-delay');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('reveals inline code on the text timeline while keeping fenced code intact', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(StreamingMarkdownWithBlocks, {
            committedBlocks: [],
            streamingContent: 'before `setInterval` after',
            components,
          }),
        );
      });

      const inlineCode = container.querySelector('code');
      expect(inlineCode?.textContent).toBe('setInterval');
      expect(inlineCode?.parentElement?.classList.contains('streaming-segment-fade')).toBe(
        true,
      );

      await act(async () => {
        root.render(
          React.createElement(StreamingMarkdownWithBlocks, {
            committedBlocks: [],
            streamingContent: 'before\n\n```js\nconst value = 1;\n```',
            components,
          }),
        );
      });

      expect(container.querySelector('pre code .streaming-segment-fade')).toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('carries the text cadence into a following tool surface', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(
            StreamingSegmentTimelineProvider,
            null,
            React.createElement(StreamingMarkdownWithBlocks, {
              committedBlocks: [],
              streamingContent: 'one two three',
              components,
            }),
            React.createElement(
              StreamingTimelineReveal,
              { 'data-testid': 'following-tool' },
              'tool',
            ),
          ),
        );
      });

      const followingTool = container.querySelector(
        '[data-testid="following-tool"]',
      ) as HTMLElement | null;
      const delay = Number.parseFloat(
        followingTool?.style.getPropertyValue('--streaming-segment-delay') ?? '0',
      );
      expect(followingTool?.classList.contains('streaming-segment-fade')).toBe(true);
      expect(delay).toBeGreaterThan(0);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('keeps painted plain-text words mounted as streamed content grows', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(
            StreamingSegmentTimelineProvider,
            null,
            React.createElement(StreamingPlainText, { value: 'News' }),
          ),
        );
      });
      const firstSegment = container.querySelector('.streaming-segment-fade');
      expect(firstSegment?.textContent).toBe('News');

      await act(async () => {
        root.render(
          React.createElement(
            StreamingSegmentTimelineProvider,
            null,
            React.createElement(StreamingPlainText, { value: 'News and fixtures' }),
          ),
        );
      });

      const segments = container.querySelectorAll('.streaming-segment-fade');
      expect(segments).toHaveLength(3);
      expect(segments[0]).toBe(firstSegment);
      expect(segments[2]?.textContent).toBe('fixtures');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
