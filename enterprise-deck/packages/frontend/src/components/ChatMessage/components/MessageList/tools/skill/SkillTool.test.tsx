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
  useLingui: () => ({}),
}));

vi.mock('@verdent/design/icons', () => ({
  SidebarSkillsIcon: ({ size }: React.SVGProps<SVGSVGElement> & { size?: number | string }) => (
    <svg data-testid='sidebar-skills-icon' data-size={size} />
  ),
}));

vi.mock('@/components/ChatMessage/hooks/useChatMessageContext', () => ({
  useChatMessageContext: () => ({
    workspace: {
      path: '/workspace',
      layout: { openMarkdownPreviewTab: vi.fn() },
    },
    project: {
      id: 'project-id',
      key: 'project-key',
      type: 'local',
      transport: {},
    },
  }),
}));

vi.mock('@/components/ChatMessage/hooks/useSkillMetadataOpenability', () => ({
  useSkillMetadataOpenability: () => ({
    canOpenSkill: () => false,
    ensureCanOpenSkill: vi.fn(),
  }),
}));

import SkillTool from './SkillTool';

describe('SkillTool', () => {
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

  it('uses the same 14px skills icon as the chatbox skills button', () => {
    const tool = {
      id: 'skill-1',
      type: 'toolCall',
      toolName: 'skill',
      toolInput: { skill: 'design-v2' },
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage<'skill'>;

    act(() => {
      root.render(<SkillTool tool={tool} />);
    });

    const icon = container.querySelector('[data-testid="sidebar-skills-icon"]');
    expect(icon?.getAttribute('data-size')).toBe('14');
    expect(container.textContent).toContain('Read skill design-v2');
  });
});
