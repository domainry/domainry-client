import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markdownTableComponents } from './MarkdownTableComponents';

vi.mock('./CopyButton', () => ({
  CopyButton: ({ onCopy }: { onCopy: () => void | Promise<void> }) => (
    <button type='button' onClick={onCopy}>
      Copy
    </button>
  ),
}));

describe('markdownTableComponents', () => {
  const writeText = vi.fn();
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    writeText.mockReset();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('copies table cells as Markdown', async () => {
    const Table = markdownTableComponents.table;

    await act(async () => {
      root.render(
        <Table>
          <thead>
            <tr>
              <th>姓名</th>
              <th>部门</th>
              <th>工资</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>张三</td>
              <td>产品</td>
              <td>12000</td>
            </tr>
            <tr>
              <td>李四</td>
              <td>研发</td>
              <td>18000</td>
            </tr>
          </tbody>
        </Table>,
      );
    });

    expect(container.querySelector('.group-hover\\:opacity-100')).not.toBeNull();

    await act(async () => {
      container.querySelector('button')?.click();
    });

    expect(writeText).toHaveBeenCalledWith(
      '| 姓名 | 部门 | 工资 |\n| --- | --- | --- |\n| 张三 | 产品 | 12000 |\n| 李四 | 研发 | 18000 |',
    );
  });

  it('preserves GFM column alignment styles', () => {
    const markup = renderToStaticMarkup(
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={markdownTableComponents}
      >
        {'| 左 | 中 | 右 |\n| :--- | :---: | ---: |\n| A | B | C |'}
      </ReactMarkdown>,
    );

    expect(markup).toContain('style="text-align:left"');
    expect(markup).toContain('style="text-align:center"');
    expect(markup).toContain('style="text-align:right"');
  });
});
