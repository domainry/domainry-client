import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function formatMessage(strings: TemplateStringsArray, values: unknown[]): string {
  return strings.reduce(
    (result, part, index) => result + part + (index < values.length ? String(values[index]) : ''),
    '',
  );
}

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray, ...values: unknown[]) => formatMessage(strings, values),
}));

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/components/CodeBlock', () => ({
  CodeBlock: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

vi.mock('@/components/ShinyText', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <span data-testid='shiny-text'>{children}</span>
  ),
}));

vi.mock('@verdent/design/icons', () => ({
  ReviseIcon: ({ size }: { size: number }) => (
    <svg data-testid='revise-icon' width={size} height={size} />
  ),
  SessBrowserIcon: ({ size }: { size: number }) => (
    <svg data-testid='browser-icon' width={size} height={size} />
  ),
}));

vi.mock('../../common', () => ({
  LoadingIcon: ({ className }: { className?: string }) => (
    <span className={className} data-testid='loading-icon' />
  ),
  StatusIndicator: () => <span data-testid='status-indicator' />,
}));

vi.mock('../../common/ExpandableWithHeader', () => ({
  ExpandableWithHeader: ({
    defaultIcon,
    renderLabel,
    expanded,
    onExpandChange,
    disabled,
    suffix,
    children,
  }: {
    defaultIcon: React.ReactNode;
    renderLabel: (expanded: boolean) => React.ReactNode;
    expanded: boolean;
    onExpandChange: (expanded: boolean) => void;
    disabled?: boolean;
    suffix?: React.ReactNode;
    children?: React.ReactNode;
  }) => (
    <section data-testid='process-summary-row' data-expanded={expanded}>
      <button type='button' disabled={disabled} onClick={() => onExpandChange(!expanded)}>
        {defaultIcon}
        {renderLabel(expanded)}
        {suffix}
      </button>
      {expanded ? children : null}
    </section>
  ),
}));

vi.mock('../../common/SolidToolWrapper', () => ({
  SolidToolWrapper: ({ children }: { children: React.ReactNode }) => (
    <div data-testid='expanded-tool-card'>{children}</div>
  ),
}));

import DefaultTool from './DefaultTool';

describe('DefaultTool disclosure', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('reuses the process summary row without a status dot and only shows the card when expanded', () => {
    const tool = {
      id: 'mcp-1',
      type: 'toolCall',
      toolName: 'supabase_execute_sql',
      toolInput: { query: 'select 1' },
      toolResult: { rows: [] },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<DefaultTool tool={tool} />);
    });

    const summaryRow = container.querySelector('[data-testid="process-summary-row"]');
    expect(summaryRow?.getAttribute('data-expanded')).toBe('false');
    expect(container.textContent).toContain('supabase_execute_sql');
    expect(container.querySelector('[data-testid="expanded-tool-card"]')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('16');
    expect(container.querySelector('[data-testid="status-indicator"]')).toBeNull();

    const toggle = container.querySelector('button');
    expect(toggle).not.toBeNull();
    act(() => toggle?.click());

    expect(summaryRow?.getAttribute('data-expanded')).toBe('true');
    const expandedCard = container.querySelector('[data-testid="expanded-tool-card"]');
    expect(expandedCard).not.toBeNull();
    expect(expandedCard?.parentElement?.classList.contains('pt-1')).toBe(true);
  });

  it('uses a supplied loading icon and falls back to the fixed tool icon while loading', () => {
    const tool = {
      id: 'dynamic-1',
      type: 'toolCall',
      toolName: 'tool_invoke',
      toolInput: { tool_name: 'mcp_linear_list_issues' },
      toolStatus: 'calling',
    } as unknown as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(
        <DefaultTool
          tool={tool}
          loadingIcon={<span data-testid='target-loading-icon' />}
        />,
      );
    });

    expect(container.querySelector('[data-testid="target-loading-icon"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="loading-icon"]')).toBeNull();

    act(() => {
      root.render(<DefaultTool tool={tool} />);
    });

    expect(container.querySelector('[data-testid="target-loading-icon"]')).toBeNull();
    expect(container.querySelector('[data-testid="loading-icon"]')).toBeNull();
    expect(container.querySelector('[data-testid="revise-icon"]')).not.toBeNull();
  });

  it('shows browser tools as human-readable actions with the browser icon', () => {
    const tool = {
      id: 'browser-1',
      type: 'toolCall',
      toolName: 'browser_screenshot',
      toolInput: { tab_id: 1 },
      toolResult: { ok: true },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<DefaultTool tool={tool} />);
    });

    expect(container.textContent).toContain('Capturing browser screenshot');
    expect(container.textContent).not.toContain('browser_screenshot');
    expect(container.querySelector('[data-testid="browser-icon"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="revise-icon"]')).toBeNull();
  });

  it('keeps the static tool icon while the label is streaming', () => {
    const tool = {
      id: 'mcp-loading',
      type: 'toolCall',
      toolName: 'supabase_execute_sql',
      toolInput: { query: 'select 1' },
      toolStatus: 'calling',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<DefaultTool tool={tool} />);
    });

    expect(container.querySelector('[data-testid="revise-icon"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="loading-icon"]')).toBeNull();
  });

  it('does not allow unfinished result modules to expand', () => {
    const tool = {
      id: 'mcp-loading',
      type: 'toolCall',
      toolName: 'mcp_figma_get_document_info',
      toolInput: {},
      toolStatus: 'calling',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<DefaultTool tool={tool} disableExpansion />);
    });

    const toggle = container.querySelector('button');
    act(() => toggle?.click());

    expect(
      container
        .querySelector('[data-testid="process-summary-row"]')
        ?.getAttribute('data-expanded'),
    ).toBe('false');
    expect(container.querySelector('[data-testid="expanded-tool-card"]')).toBeNull();
  });
});
