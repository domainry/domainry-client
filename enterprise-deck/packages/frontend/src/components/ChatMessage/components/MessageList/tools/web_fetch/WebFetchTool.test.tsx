import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openUrlInPreview: vi.fn(),
}));

vi.mock('@/components/MobileHtmlPreview/openUrlInPreview', () => ({
  openUrlInPreview: mocks.openUrlInPreview,
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
      '',
    ),
}));

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

import WebFetchTool from './WebFetchTool';

function makeTool(
  status: 'calling' | 'success' | 'error',
  url = 'https://example.com/docs',
): AgentWorkingTreeToolCallMessage<'web_fetch'> {
  return {
    id: `web-fetch-${status}`,
    type: 'toolCall',
    toolName: 'web_fetch',
    toolInput: { url },
    toolStatus: status,
  } as AgentWorkingTreeToolCallMessage<'web_fetch'>;
}

describe('WebFetchTool', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    mocks.openUrlInPreview.mockClear();
  });

  it('keeps the link disabled only while the fetch is running', () => {
    act(() => root.render(<WebFetchTool tool={makeTool('calling')} />));

    expect(container.querySelector('a')).toBeNull();
  });

  it('renders a failed URL as regular non-interactive text', () => {
    act(() => root.render(<WebFetchTool tool={makeTool('error')} />));

    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('https://example.com/docs');
    expect(document.head.textContent).toContain('var(--color-black-clear-45-v2)');
    expect(document.head.textContent).not.toContain('var(--color-status-error-error-v2)');
    expect(mocks.openUrlInPreview).not.toHaveBeenCalled();
  });

  it('opens a successful HTTP URL in preview', () => {
    act(() => root.render(<WebFetchTool tool={makeTool('success')} />));

    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/docs');

    act(() => {
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(mocks.openUrlInPreview).toHaveBeenCalledWith({
      url: 'https://example.com/docs',
    });
  });

  it.each(['javascript:alert(1)', 'file:///tmp/private.txt', 'not a url'])(
    'keeps an unsafe successful URL non-interactive: %s',
    url => {
      act(() => root.render(<WebFetchTool tool={makeTool('success', url)} />));

      expect(container.querySelector('a')).toBeNull();
      expect(container.textContent).toContain(url);
      expect(mocks.openUrlInPreview).not.toHaveBeenCalled();
    },
  );
});
