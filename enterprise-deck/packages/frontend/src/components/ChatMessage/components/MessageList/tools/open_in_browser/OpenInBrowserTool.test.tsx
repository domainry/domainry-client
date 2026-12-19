import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  openUrlPreview: vi.fn(),
  context: {
    openUrlPreview: vi.fn(),
    project: { id: 38, sourceKind: 'local' },
    managerSession: undefined as
      | { embeddedSessionPane: { selectedSessionRef?: { source: 'cloud' | 'local'; projectId: number } } }
      | undefined,
  },
}));

vi.mock('../../../../hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    ...mocks.context,
    openUrlPreview: mocks.openUrlPreview,
  }),
}));

vi.mock('@/components/MobileHtmlPreview/openUrlInPreview', () => ({
  openUrlInPreview: vi.fn(),
}));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({ i18n: { _: (msg: unknown) => String(msg) } }),
}));

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (acc, part, i) => acc + part + (i < values.length ? String(values[i]) : ''),
      '',
    ),
}));

// eslint-disable-next-line import/first
import OpenInBrowserTool from './OpenInBrowserTool';

type ToolStatus = 'streaming' | 'calling' | 'success' | 'error';

type OpenTool = AgentWorkingTreeToolCallMessage<
  'open_in_browser' | 'web_open_in_browser'
>;

function makeTool(params: {
  id: string;
  toolName: 'open_in_browser' | 'web_open_in_browser';
  status: ToolStatus;
  url?: string;
  result?: string;
}): OpenTool {
  return {
    id: params.id,
    toolName: params.toolName,
    toolStatus: params.status,
    toolInput: { url: params.url ?? 'https://example.com/' },
    toolResult: params.result,
  } as unknown as OpenTool;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(tool: OpenTool) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<OpenInBrowserTool tool={tool} />);
  });
}

describe('OpenInBrowserTool', () => {
  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    mocks.openUrlPreview.mockClear();
    mocks.context.project = { id: 38, sourceKind: 'local' };
    mocks.context.managerSession = undefined;
  });

  it('uses the shared browser icon and 14px link typography for clickable targets', () => {
    mount(makeTool({ id: 'desk-link', toolName: 'open_in_browser', status: 'success' }));

    const link = container?.querySelector('a');
    const title = link?.querySelector('.url-title-text');
    const icon = link?.querySelector('svg');

    expect(link?.getAttribute('href')).toBe('https://example.com/');
    expect(icon?.getAttribute('width')).toBe('14');
    expect(icon?.querySelector('path')?.getAttribute('d')).toContain('M12 2C17.5227');
    expect(title && window.getComputedStyle(title).fontSize).toBe('14px');
    expect(title && window.getComputedStyle(title).lineHeight).toBe('20px');
    expect(document.head.textContent).toContain('var(--color-status-info-info-hover-v2)');
  });

  it('does not open web_open_in_browser during loading', () => {
    mocks.context.project = { id: 38, sourceKind: 'cloud' };
    mount(
      makeTool({ id: 'web-1', toolName: 'web_open_in_browser', status: 'calling' }),
    );
    expect(mocks.openUrlPreview).not.toHaveBeenCalled();
  });

});
