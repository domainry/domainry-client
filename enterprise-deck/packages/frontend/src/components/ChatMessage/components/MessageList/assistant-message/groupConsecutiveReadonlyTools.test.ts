import type { AgentWorkingTreeData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import { groupConsecutiveReadonlyTools } from './groupConsecutiveReadonlyTools';

type WorkingTreeMessage = AgentWorkingTreeData['messages'][number];

function tool(
  id: string,
  toolName: string,
  toolStatus: 'success' | 'error' | 'calling' | 'streaming' = 'success',
  overrides: Partial<Extract<WorkingTreeMessage, { type: 'toolCall' }>> = {},
): WorkingTreeMessage {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput: null,
    toolStatus,
    ...overrides,
  } as WorkingTreeMessage;
}

const bash = (id: string, ...rest: [] | [Parameters<typeof tool>[2]]) =>
  tool(id, 'bash', rest[0]);

function text(id: string): WorkingTreeMessage {
  return {
    id,
    type: 'view',
    textType: 'text',
    status: 'finished',
    text: 'hello',
  } as WorkingTreeMessage;
}

function thinking(
  id: string,
  overrides: Partial<Extract<WorkingTreeMessage, { type: 'view' }>> = {},
): WorkingTreeMessage {
  return {
    id,
    type: 'view',
    textType: 'thinking',
    status: 'finished',
    text: 'thinking...',
    ...overrides,
  } as WorkingTreeMessage;
}

describe('groupConsecutiveReadonlyTools', () => {
  it('groups one bash call when it contains multiple semantic actions', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('git-summary', 'bash', 'success', {
        toolInput: {
          command:
            'git status --short && git branch --show-current && git log --oneline -5',
        },
      }),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'readonlyGroup', id: 'git-summary' });
  });

  it('keeps one running multi-action bash call inside the live group container', () => {
    const items = groupConsecutiveReadonlyTools(
      [
        tool('git-summary', 'bash', 'calling', {
          toolInput: { command: 'git status --short && git branch --show-current' },
        }),
      ],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'liveReadonlyGroup', id: 'git-summary' });
  });

  it.each([
    ['one semantic action', 'git status --short'],
    ['one generic command fallback', 'custom-cli prepare && another-cli verify'],
  ])('keeps a single bash call standalone for %s', (_scenario, command) => {
    const items = groupConsecutiveReadonlyTools([
      tool('standalone', 'bash', 'success', { toolInput: { command } }),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'single', message: { id: 'standalone' } });
  });

  it('groups two or more consecutive finished readonly calls into one group', () => {
    const items = groupConsecutiveReadonlyTools([bash('a'), bash('b'), bash('c')]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: 'readonlyGroup', id: 'a' });
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(m => m.id)).toEqual(['a', 'b', 'c']);
      expect(items[0].members.map(m => m.message.id)).toEqual(['a', 'b', 'c']);
      expect(items[0].elapsedMs).toBe(0);
    }
  });

  it('groups mixed readonly tool types (read + search + command) together', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read'),
      tool('g', 'grep_content'),
      tool('l', 'glob'),
      bash('c'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(m => m.id)).toEqual(['r', 'g', 'l', 'c']);
    }
  });

  it('groups web search and fetch with adjacent readonly tools', () => {
    const items = groupConsecutiveReadonlyTools([
      bash('a'),
      tool('b', 'web_search'),
      tool('c', 'web_fetch'),
      tool('d', 'file_read'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.id)).toEqual(['a', 'b', 'c', 'd']);
    }
  });

  it('groups edit and browser tools with adjacent tools and thinking', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read'),
      thinking('t'),
      tool('e', 'apply_patch'),
      tool('w', 'open_in_browser'),
      bash('b'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.id)).toEqual(['r', 'e', 'w', 'b']);
      expect(items[0].members.map(member => member.message.id)).toEqual(['r', 't', 'e', 'w', 'b']);
    }
  });

  it('groups every tool shown by the completed file edit summary', () => {
    const fileEditTools = [
      'apply_patch',
      'file_edit',
      'file_edit_parallel',
      'file_write',
      'multiedit',
    ];
    const items = groupConsecutiveReadonlyTools(
      fileEditTools.map((toolName, index) => tool(`edit-${index}`, toolName)),
    );
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.toolName)).toEqual(fileEditTools);
    }
  });

  it('groups skill calls with adjacent thinking and tools', () => {
    const items = groupConsecutiveReadonlyTools([
      thinking('t'),
      tool('s', 'skill'),
      bash('b'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.toolName)).toEqual(['skill', 'bash']);
    }
  });

  it('groups plan mode transitions with adjacent process members', () => {
    const items = groupConsecutiveReadonlyTools([
      thinking('t'),
      tool('enter', 'activate_plan_mode'),
      tool('exit', 'exit_plan_mode'),
      tool('r', 'file_read'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.toolName)).toEqual([
        'activate_plan_mode',
        'exit_plan_mode',
        'file_read',
      ]);
    }
  });

  it('groups all browser automation tools', () => {
    const browserTools = [
      'browser_open',
      'browser_list_tabs',
      'browser_screenshot',
      'browser_eval',
      'browser_input',
      'browser_observe',
      'browser_console',
      'browser_network',
    ];
    const items = groupConsecutiveReadonlyTools(
      browserTools.map((toolName, index) => tool(`browser-${index}`, toolName)),
    );
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.toolName)).toEqual(browserTools);
    }
  });

  it('groups browser automation calls whose model results include screenshots', () => {
    const screenshot = {
      toolResultImages: [{ mimeType: 'image/png', data: 'browser-screenshot' }],
    };
    const items = groupConsecutiveReadonlyTools([
      tool('tabs', 'browser_list_tabs', 'success', screenshot),
      thinking('t'),
      tool('inspect', 'browser_eval', 'success', screenshot),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
  });

  it('groups view_image as a process read even when its result carries image data', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('read', 'file_read'),
      tool('image', 'view_image', 'success', {
        toolResultImages: [{ mimeType: 'image/png', data: 'image-data' }],
      }),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'readonlyGroup',
      toolMessages: [{ id: 'read' }, { id: 'image' }],
    });
  });

  it('keeps failed and visual generic calls visible outside the process summary', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('sql-success', 'supabase_execute_sql'),
      tool('sql-error', 'supabase_execute_sql', 'error'),
      tool('image', 'figma_screenshot', 'success', {
        toolResultImages: [{ mimeType: 'image/png', data: 'image-data' }],
      }),
    ]);

    expect(items.map(item => item.kind)).toEqual(['single', 'single', 'single']);
  });

  it('keeps primary and interactive cards outside the process summary', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('confirm', 'ask_user_confirmation'),
      tool('plan', 'submit_plan'),
      tool('review', 'submit_code_review'),
      tool('todo', 'todo_update'),
    ]);

    expect(items.map(item => item.kind)).toEqual(['single', 'single', 'single', 'single']);
  });

  it('folds finished thinking blocks into the surrounding readonly run', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read'),
      thinking('t1'),
      tool('g', 'grep_content'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].members.map(m => `${m.type}:${m.message.id}`)).toEqual([
        'tool:r',
        'thinking:t1',
        'tool:g',
      ]);
      expect(items[0].toolMessages.map(m => m.id)).toEqual(['r', 'g']);
    }
  });

  it('accumulates thinking duration across the run', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read'),
      thinking('t1', { startAt: '2024-01-01T00:00:00.000Z', endAt: '2024-01-01T00:00:05.000Z' }),
      thinking('t2', { startAt: '2024-01-01T00:00:10.000Z', endAt: '2024-01-01T00:00:13.000Z' }),
      tool('g', 'grep_content'),
    ]);
    expect(items).toHaveLength(1);
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].elapsedMs).toBe(8000);
    }
  });

  it('accumulates tool execution durations into elapsedMs', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read', 'success', {
        startAt: '2024-01-01T00:00:00.000Z',
        endAt: '2024-01-01T00:00:02.000Z',
      }),
      tool('g', 'grep_content', 'success', {
        startAt: '2024-01-01T00:00:03.000Z',
        endAt: '2024-01-01T00:00:07.000Z',
      }),
    ]);
    expect(items).toHaveLength(1);
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].elapsedMs).toBe(6000);
    }
  });

  it('sums thinking and tool durations together in elapsedMs', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read', 'success', {
        startAt: '2024-01-01T00:00:00.000Z',
        endAt: '2024-01-01T00:00:02.000Z',
      }),
      thinking('t1', { startAt: '2024-01-01T00:00:02.000Z', endAt: '2024-01-01T00:00:05.000Z' }),
      tool('g', 'grep_content'),
    ]);
    expect(items).toHaveLength(1);
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].elapsedMs).toBe(5000);
    }
  });

  it('groups a single readonly tool with its thinking block', () => {
    const items = groupConsecutiveReadonlyTools([tool('r', 'file_read'), thinking('t1')]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
  });

  it('keeps a lone completed tool standalone until a second process step appears', () => {
    const items = groupConsecutiveReadonlyTools([tool('a', 'file_read')]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('single');
  });

  it('does not group a run of only thinking blocks', () => {
    const items = groupConsecutiveReadonlyTools([thinking('t1'), thinking('t2')]);
    expect(items.map(i => i.kind)).toEqual(['single', 'single']);
  });

  it('does not merge readonly calls separated by a text message', () => {
    const items = groupConsecutiveReadonlyTools([bash('a'), text('t'), bash('b')]);
    expect(items.map(i => i.kind)).toEqual(['single', 'single', 'single']);
  });

  it('keeps file writes and edits in the same run', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('a', 'file_read'),
      tool('b', 'grep_content'),
      tool('e', 'file_edit'),
      tool('w', 'file_write'),
      tool('c', 'glob'),
      bash('d'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') expect(items[0].toolMessages).toHaveLength(6);
  });

  it('groups adjacent web, write, and completed background terminal calls', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('a', 'web_search'),
      tool('c', 'file_write'),
      tool('d', 'bash_background'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(message => message.id)).toEqual(['a', 'c', 'd']);
    }
  });

  it('groups a completed terminal read with adjacent thinking', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('terminal', 'bash_background', 'success', {
        toolInput: { operation: 'output' },
      }),
      thinking('t'),
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
  });

  it('excludes running / pending / subagent calls from grouping', () => {
    const running = groupConsecutiveReadonlyTools([bash('a'), bash('b', 'calling')]);
    expect(running.map(i => i.kind)).toEqual(['single', 'single']);

    const pending = groupConsecutiveReadonlyTools([
      bash('a'),
      tool('b', 'file_read', 'success', { userPendingStatus: 'pending' }),
      bash('c'),
    ]);
    expect(pending.map(i => i.kind)).toEqual(['single', 'single', 'single']);

    const childTree = { id: 't', messages: [], todos: [] } as AgentWorkingTreeData;
    const subagent = groupConsecutiveReadonlyTools([
      bash('a'),
      tool('b', 'file_read', 'success', { childTree }),
      bash('c'),
    ]);
    expect(subagent.map(i => i.kind)).toEqual(['single', 'single', 'single']);
  });

  it('shows only the current tool for a live trailing run and keeps previous tools expandable', () => {
    const items = groupConsecutiveReadonlyTools(
      [tool('read', 'file_read'), tool('edit', 'file_edit'), bash('current', 'calling')],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'liveReadonlyGroup',
      id: 'read',
    });
    if (items[0].kind === 'liveReadonlyGroup') {
      expect(items[0].previousMembers.map(member => member.message.id)).toEqual([
        'read',
        'edit',
      ]);
      expect(items[0].currentMember?.message.id).toBe('current');
    }
  });

  it('groups adjacent in-flight file actions as soon as the second action starts', () => {
    const items = groupConsecutiveReadonlyTools(
      [
        tool('first', 'apply_patch', 'calling'),
        tool('second', 'apply_patch', 'calling'),
      ],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'liveReadonlyGroup',
      id: 'first',
    });
    if (items[0].kind === 'liveReadonlyGroup') {
      expect(items[0].previousMembers.map(member => member.message.id)).toEqual(['first']);
      expect(items[0].currentMember?.message.id).toBe('second');
    }
  });

  it('keeps a completed live run without inventing a current member', () => {
    const items = groupConsecutiveReadonlyTools(
      [tool('read', 'file_read'), tool('edit', 'file_edit')],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    if (items[0].kind === 'liveReadonlyGroup') {
      expect(items[0].id).toBe('read');
      expect(items[0].previousMembers.map(member => member.message.id)).toEqual([
        'read',
        'edit',
      ]);
      expect(items[0].currentMember).toBeUndefined();
    } else {
      throw new Error('Expected a live readonly group');
    }
  });

  it('keeps current thinking inside the stable live tool group', () => {
    const items = groupConsecutiveReadonlyTools(
      [
        tool('read', 'file_read'),
        tool('edit', 'file_edit'),
        thinking('thinking', { status: 'streaming' }),
      ],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'liveReadonlyGroup',
      id: 'read',
      currentMember: {
        type: 'thinking',
        message: { id: 'thinking', type: 'view', textType: 'thinking' },
      },
    });
  });

  it('keeps a lone live thinking row visible while its content streams', () => {
    const messages = [
      tool('read', 'file_read'),
      tool('search', 'grep_content'),
      text('update'),
      thinking('thinking', { status: 'streaming' }),
    ];

    const thinkingOnlyTail = groupConsecutiveReadonlyTools(messages, { liveTail: true });
    expect(thinkingOnlyTail.map(item => item.kind)).toEqual([
      'readonlyGroup',
      'single',
      'single',
    ]);
    expect(
      thinkingOnlyTail.some(
        item => item.kind === 'single' && item.message.id === 'thinking',
      ),
    ).toBe(true);

    const withTool = groupConsecutiveReadonlyTools(
      [...messages, tool('edit', 'file_edit', 'calling')],
      { liveTail: true },
    );
    expect(withTool.map(item => item.kind)).toEqual([
      'readonlyGroup',
      'single',
      'liveReadonlyGroup',
    ]);
    expect(withTool[2]).toMatchObject({
      kind: 'liveReadonlyGroup',
      id: 'thinking',
      previousMembers: [{ message: { id: 'thinking' } }],
      currentMember: { message: { id: 'edit' } },
    });
  });

  it('does not let stale streaming thinking split a newer active tool from its live group', () => {
    const items = groupConsecutiveReadonlyTools(
      [
        tool('read', 'file_read'),
        tool('web', 'web_search'),
        thinking('thinking', { status: 'streaming' }),
        tool('edit', 'file_edit', 'calling'),
      ],
      { liveTail: true },
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'liveReadonlyGroup',
      id: 'read',
      currentMember: { message: { id: 'edit' } },
    });
  });

  it('uses the completed aggregate once the live run finishes', () => {
    const items = groupConsecutiveReadonlyTools(
      [tool('read', 'file_read'), tool('edit', 'file_edit')],
      { liveTail: false },
    );

    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
  });

  it('groups error calls together with success calls', () => {
    const items = groupConsecutiveReadonlyTools([bash('a', 'error'), bash('b', 'success')]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
  });

  it('groups mcp tool calls with adjacent readonly tools and thinking', () => {
    const items = groupConsecutiveReadonlyTools([
      tool('r', 'file_read'),
      tool('m1', 'mcp_supabase_execute_sql'),
      thinking('t'),
      tool('m2', 'mcp_supabase_project_status'),
      bash('b'),
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('readonlyGroup');
    if (items[0].kind === 'readonlyGroup') {
      expect(items[0].toolMessages.map(m => m.id)).toEqual(['r', 'm1', 'm2', 'b']);
      expect(items[0].members.map(m => m.message.id)).toEqual(['r', 'm1', 't', 'm2', 'b']);
    }
  });

  it('keeps a lone mcp tool call standalone', () => {
    const items = groupConsecutiveReadonlyTools([tool('m', 'mcp_linear_list_issues')]);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('single');
  });

  it('keeps mcp authorization cards standalone', () => {
    const authNames = [
      'mcp_authorization_tool',
      'mcp_authorization',
      'mcp_auth',
    ];
    for (const name of authNames) {
      const items = groupConsecutiveReadonlyTools([tool('a', name)]);
      expect(items.map(i => i.kind)).toEqual(['single']);
    }
  });

  it('keeps completed interactive tools standalone even after resolution', () => {
    // These interactive tool names are NOT in READONLY_TOOL_CATEGORIES or
    // STANDALONE_TOOL_NAMES, so without the isInteractiveToolName guard they
    // would fall through to 'command' and be incorrectly grouped.
    const interactiveNames = [
      'submit_code_review',
      'ask_for_plan_details',
    ];
    for (const name of interactiveNames) {
      const items = groupConsecutiveReadonlyTools([
        bash('a'),
        tool(`interactive-${name}`, name),
        bash('b'),
      ]);
      expect(items.map(i => i.kind)).toEqual(['single', 'single', 'single']);
    }
  });

  it('returns empty for empty input', () => {
    expect(groupConsecutiveReadonlyTools([])).toEqual([]);
  });
});
