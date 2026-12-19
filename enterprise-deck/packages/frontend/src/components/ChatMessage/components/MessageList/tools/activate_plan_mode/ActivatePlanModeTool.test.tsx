import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@lingui/react', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
  useLingui: () => ({}),
}));

vi.mock('@lingui/react/macro', () => ({
  Trans: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@verdent/design/icons', () => ({
  DocumentIcon: ({ size, className }: { size?: number | string; className?: string }) => (
    <svg data-testid='document-icon' data-size={size} className={className} />
  ),
  ExitIcon: ({ size, className }: { size?: number | string; className?: string }) => (
    <svg data-testid='exit-icon' data-size={size} className={className} />
  ),
}));

import ActivatePlanModeTool from './ActivatePlanModeTool';

describe('ActivatePlanModeTool', () => {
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

  it('uses the 14px design-system ExitIcon for exit Plan Mode', () => {
    const tool = {
      id: 'exit-plan-mode-1',
      type: 'toolCall',
      toolName: 'exit_plan_mode',
      toolInput: {},
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<ActivatePlanModeTool tool={tool} />);
    });

    const icon = container.querySelector('[data-testid="exit-icon"]');
    const label = container.querySelector('span');

    expect(icon?.getAttribute('data-size')).toBe('14');
    expect(container.querySelector('[data-testid="document-icon"]')).toBeNull();
    expect(label?.classList.contains('text-[14px]')).toBe(true);
  });

  it('uses the same 14px DocumentIcon as the Plan menu', () => {
    const tool = {
      id: 'activate-plan-mode-1',
      type: 'toolCall',
      toolName: 'activate_plan_mode',
      toolInput: {},
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage;

    act(() => {
      root.render(<ActivatePlanModeTool tool={tool} />);
    });

    expect(container.querySelector('[data-testid="document-icon"]')?.getAttribute('data-size')).toBe(
      '14',
    );
    expect(container.querySelector('[data-testid="exit-icon"]')).toBeNull();
    expect(container.querySelector('span')?.classList.contains('text-[14px]')).toBe(true);
  });
});
