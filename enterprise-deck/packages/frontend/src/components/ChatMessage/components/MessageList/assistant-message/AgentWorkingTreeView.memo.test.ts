import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';

import {
  type AgentWorkingTreeViewProps,
  areAgentWorkingTreeViewPropsEqual,
} from './AgentWorkingTreeView.memo';
import {
  areWorkingTreeMessageItemPropsEqual,
  type WorkingTreeMessageItemProps,
} from './WorkingTreeMessageItem.memo';

const baseViewMessage = (
  overrides: Partial<AgentWorkingTreeViewMessage> = {},
): AgentWorkingTreeViewMessage =>
  ({
    id: 'think-1',
    type: 'view',
    textType: 'thinking',
    text: 'plan',
    status: 'streaming',
    startAt: '2026-05-01T00:00:00.000Z',
    parentToolUseId: null,
    ...overrides,
  }) as AgentWorkingTreeViewMessage;

const propsWithMessages = (
  messages: AgentWorkingTreeData['messages'],
  treeId = 'tree-1',
): AgentWorkingTreeViewProps => ({
  tree: { id: treeId, messages } as AgentWorkingTreeData,
});

const baseToolCallMessage = (
  overrides: Partial<AgentWorkingTreeToolCallMessage> = {},
): AgentWorkingTreeToolCallMessage =>
  ({
    id: 'tool-1',
    type: 'toolCall',
    parentToolUseId: null,
    toolName: 'bash',
    toolInput: { command: 'c' },
    toolStatus: 'streaming',
    ...overrides,
  }) as AgentWorkingTreeToolCallMessage;

describe('AgentWorkingTreeView memo comparison', () => {
  it('rerenders when the tree identity changes without message changes', () => {
    const messages = [baseViewMessage()];

    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages(messages, 'tree-1'),
        propsWithMessages(messages, 'tree-2'),
      ),
    ).toBe(false);
  });

  it('rerenders when switching between trace and content rhythm', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        { ...propsWithMessages([baseViewMessage()]), layout: 'trace' },
        { ...propsWithMessages([baseViewMessage()]), layout: 'content' },
      ),
    ).toBe(false);
  });

  it('rerenders when a view message finishes without changing text', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([baseViewMessage()]),
        propsWithMessages([
          baseViewMessage({
            status: 'finished',
            endAt: '2026-05-01T00:00:01.000Z',
          }),
        ]),
      ),
    ).toBe(false);
  });

  it('rerenders when only endAt is added', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([baseViewMessage({ status: 'finished' })]),
        propsWithMessages([
          baseViewMessage({
            status: 'finished',
            endAt: '2026-05-01T00:00:01.000Z',
          }),
        ]),
      ),
    ).toBe(false);
  });

  it('rerenders when a non-last view message changes status', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([
          baseViewMessage({ id: 'think-1' }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
        propsWithMessages([
          baseViewMessage({
            id: 'think-1',
            status: 'finished',
            endAt: '2026-05-01T00:00:01.000Z',
          }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
      ),
    ).toBe(false);
  });

  it('rerenders when a non-last bash tool command continues streaming', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([
          baseToolCallMessage({ toolInput: { command: 'c' } }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
        propsWithMessages([
          baseToolCallMessage({
            toolInput: { command: 'cat -project-11/tailwind.config.js' },
          }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
      ),
    ).toBe(false);
  });

  it('rerenders when a non-last write tool file path continues streaming', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([
          baseToolCallMessage({
            toolName: 'file_write',
            toolInput: { file_path: '-project-11/tailwind.co', content: '' },
          }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
        propsWithMessages([
          baseToolCallMessage({
            toolName: 'file_write',
            toolInput: { file_path: '-project-11/tailwind.config.js', content: '' },
          }),
          baseViewMessage({ id: 'text-1', textType: 'text', text: 'answer' }),
        ]),
      ),
    ).toBe(false);
  });

  it('rerenders when a tool display name changes', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([baseToolCallMessage({ displayName: 'Bash' })]),
        propsWithMessages([baseToolCallMessage({ displayName: 'Run Command' })]),
      ),
    ).toBe(false);
  });

  it('keeps the memo fast path when tool call render fields are unchanged', () => {
    const toolInput = { command: 'cat -project-11/tailwind.config.js' };

    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([baseToolCallMessage({ toolInput, displayName: 'Bash' })]),
        propsWithMessages([baseToolCallMessage({ toolInput, displayName: 'Bash' })]),
      ),
    ).toBe(true);
  });

  it('keeps the memo fast path when render-relevant fields are unchanged', () => {
    expect(
      areAgentWorkingTreeViewPropsEqual(
        propsWithMessages([baseViewMessage({ status: 'finished' })]),
        propsWithMessages([baseViewMessage({ status: 'finished' })]),
      ),
    ).toBe(true);
  });
});

describe('WorkingTreeMessageItem memo comparison', () => {
  const itemProps = (
    overrides: Partial<AgentWorkingTreeViewMessage> = {},
    thinkingTurnScopeId = 'turn-a',
  ): WorkingTreeMessageItemProps => ({
    message: baseViewMessage(overrides),
    thinkingTurnScopeId,
  });

  it('rerenders when thinking timing fields change', () => {
    expect(
      areWorkingTreeMessageItemPropsEqual(
        itemProps({ status: 'finished' }),
        itemProps({
          status: 'finished',
          endAt: '2026-05-01T00:00:01.000Z',
        }),
      ),
    ).toBe(false);
  });

  it('preserves existing text, status, and textType comparisons', () => {
    expect(
      areWorkingTreeMessageItemPropsEqual(itemProps({ text: 'a' }), itemProps({ text: 'b' })),
    ).toBe(false);
    expect(
      areWorkingTreeMessageItemPropsEqual(
        itemProps({ status: 'streaming' }),
        itemProps({ status: 'finished' }),
      ),
    ).toBe(false);
    expect(
      areWorkingTreeMessageItemPropsEqual(
        itemProps({ textType: 'thinking' }),
        itemProps({ textType: 'text' }),
      ),
    ).toBe(false);
    expect(
      areWorkingTreeMessageItemPropsEqual(itemProps({}, 'turn-a'), itemProps({}, 'turn-b')),
    ).toBe(false);
  });
});
