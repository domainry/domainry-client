import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
} from '@verdent/shared';

import { analyzeAgentProcessTree } from './analyzeAgentProcessTree';

function textMessage(
  id: string,
  text: string,
  phase?: AgentWorkingTreeViewMessage['phase'],
): AgentWorkingTreeViewMessage {
  return {
    id,
    type: 'view',
    parentToolUseId: null,
    textType: 'text',
    phase,
    status: 'finished',
    text,
    startAt: '2026-07-17T03:00:00.000Z',
    endAt: '2026-07-17T03:00:09.000Z',
  };
}

function tree(messages: AgentWorkingTreeData['messages']): AgentWorkingTreeData {
  return {
    id: 'root',
    messages,
  };
}

function feedbackMessage(
  id: string,
  toolName: AgentWorkingTreeToolCallMessage['toolName'],
  userPendingStatus: AgentWorkingTreeToolCallMessage['userPendingStatus'] = 'pending',
): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput: null,
    toolStatus: 'calling',
    userPendingStatus,
  };
}

function toolMessage(id: string, toolName = 'file_read'): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput: null,
    toolStatus: 'success',
  };
}

describe('analyzeAgentProcessTree', () => {
  it('separates an explicit root final answer from process messages', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'I will edit the file.'),
        textMessage('final', 'The file is ready.', 'final'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.finalTree.messages.map(message => message.id)).toEqual(['final']);
    expect(result.finalMessageId).toBe('final');
    expect(result.processStartTimestamp).toBe(
      new Date('2026-07-17T03:00:00.000Z').getTime(),
    );
    expect(result.endTimestamp).toBe(new Date('2026-07-17T03:00:09.000Z').getTime());
  });

  it('does not treat an unmarked last text message as final', () => {
    const result = analyzeAgentProcessTree(
      tree([textMessage('process', 'Intermediate narration only.')]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.finalTree.messages).toEqual([]);
    expect(result.finalMessageId).toBeNull();
  });

  it('keeps a root reply before the first tool inside the collapsible process', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('prelude', 'I will update that now.'),
        toolMessage('read'),
        toolMessage('edit', 'file_edit'),
        textMessage('final', 'Done.', 'final'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual([
      'prelude',
      'read',
      'edit',
    ]);
  });

  it('does not treat narration after a tool as the opening reply', () => {
    const result = analyzeAgentProcessTree(
      tree([
        toolMessage('read'),
        textMessage('progress', 'I found the relevant file.'),
        toolMessage('edit', 'file_edit'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual([
      'read',
      'progress',
      'edit',
    ]);
  });

  it('does not promote a child final message to the root final answer', () => {
    const childFinal = {
      ...textMessage('child-final', 'Subagent completed.', 'final'),
      parentToolUseId: 'tool-1',
    };
    const result = analyzeAgentProcessTree(tree([childFinal]));

    expect(result.processTree.messages.map(message => message.id)).toEqual(['child-final']);
    expect(result.finalTree.messages).toEqual([]);
  });

  it('uses the last root text only for completed legacy turns', () => {
    const legacyTree = tree([
      textMessage('process', 'I will edit the file.'),
      textMessage('legacy-final', 'The file is ready.'),
    ]);

    expect(analyzeAgentProcessTree(legacyTree).finalMessageId).toBeNull();
    expect(analyzeAgentProcessTree(legacyTree, true).finalMessageId).toBe('legacy-final');
  });

  it('separates pending clarification and plan cards from collapsible process messages', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'I need more information.'),
        feedbackMessage('clarification', 'clarification_tool'),
        feedbackMessage('plan', 'submit_plan'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.feedbackTree.messages.map(message => message.id)).toEqual([
      'clarification',
      'plan',
    ]);
  });

  it('keeps submitted clarification and plan cards outside the collapsed process', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'I need more information.'),
        feedbackMessage('clarification', 'clarification_tool', 'done'),
        feedbackMessage('plan', 'submit_plan', 'done'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.feedbackTree.messages.map(message => message.id)).toEqual([
      'clarification',
      'plan',
    ]);
  });

  it('surfaces pending interactive tools outside the collapsed process', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'Working on it.'),
        feedbackMessage('confirm', 'ask_user_confirmation'),
        feedbackMessage('plan-details', 'ask_for_plan_details'),
        feedbackMessage('review', 'submit_code_review'),
        feedbackMessage('mcp', 'mcp_authorization_tool'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.feedbackTree.messages.map(message => message.id)).toEqual([
      'confirm',
      'plan-details',
      'review',
      'mcp',
    ]);
  });

  it('keeps approved Supabase tools in their original process order', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('before', 'Create the table.'),
        feedbackMessage('migration', 'supabase_migration', 'done'),
        textMessage('after', 'Wire the leaderboard UI.'),
        feedbackMessage('sql', 'supabase_execute_sql', 'done'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual([
      'before',
      'migration',
      'after',
      'sql',
    ]);
    expect(result.feedbackTree.messages).toEqual([]);
  });

  it('surfaces pending Supabase tools outside the collapsed process', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'Prepare the migration.'),
        feedbackMessage('migration', 'supabase_migration'),
        feedbackMessage('sql', 'supabase_execute_sql'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual(['process']);
    expect(result.feedbackTree.messages.map(message => message.id)).toEqual([
      'migration',
      'sql',
    ]);
  });

  it('keeps mode-change tools (exit_plan_mode) in processTree, not feedbackTree', () => {
    const result = analyzeAgentProcessTree(
      tree([
        textMessage('process', 'Working on it.'),
        feedbackMessage('exit-plan', 'exit_plan_mode'),
        textMessage('final', 'Done.', 'final'),
      ]),
    );

    expect(result.processTree.messages.map(message => message.id)).toEqual([
      'process',
      'exit-plan',
    ]);
    expect(result.feedbackTree.messages).toEqual([]);
  });
});
