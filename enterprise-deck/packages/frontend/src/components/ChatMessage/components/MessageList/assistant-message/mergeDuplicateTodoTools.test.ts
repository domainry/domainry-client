import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  TodoItem,
} from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { mergeDuplicateTodoTools } from './mergeDuplicateTodoTools';

function todoUpdate(
  id: string,
  todos: TodoItem[],
  toolStatus: AgentWorkingTreeToolCallMessage<'todo_update'>['toolStatus'] = 'success',
): AgentWorkingTreeToolCallMessage<'todo_update'> {
  return {
    id,
    type: 'toolCall',
    toolName: 'todo_update',
    toolInput: { todos },
    toolStatus,
  };
}

describe('mergeDuplicateTodoTools', () => {
  it('keeps a stable identity at the latest position with the latest Todo state', () => {
    const initialTodos: TodoItem[] = [
      { content: 'Create page', status: 'in_progress' },
      { content: 'Verify page', status: 'pending' },
    ];
    const latestTodos: TodoItem[] = [
      { content: 'Create page', status: 'completed' },
      { content: 'Verify page', status: 'in_progress' },
    ];
    const messages: AgentWorkingTreeData['messages'] = [
      todoUpdate('todo-1', initialTodos),
      {
        id: 'text',
        type: 'view',
        parentToolUseId: null,
        textType: 'text',
        status: 'finished',
        text: 'Page created',
      },
      todoUpdate('todo-2', latestTodos, 'calling'),
    ];

    const merged = mergeDuplicateTodoTools(messages, latestTodos);

    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe('text');
    expect(merged[1]?.id).toBe('todo-1');

    const mergedTool = merged[1] as AgentWorkingTreeToolCallMessage<'todo_update'>;
    expect(mergedTool.toolStatus).toBe('calling');
    expect(mergedTool.toolInput?.todos).toEqual(latestTodos);
  });

  it('returns the original messages when there is only one Todo update', () => {
    const todos: TodoItem[] = [{ content: 'Create page', status: 'in_progress' }];
    const messages: AgentWorkingTreeData['messages'] = [todoUpdate('todo-1', todos)];

    expect(mergeDuplicateTodoTools(messages, todos)).toBe(messages);
  });

  it('preserves the chronology of messages between Todo updates', () => {
    const todos: TodoItem[] = [{ content: 'Verify page', status: 'in_progress' }];
    const messages: AgentWorkingTreeData['messages'] = [
      todoUpdate('todo-1', [{ content: 'Verify page', status: 'pending' }]),
      {
        id: 'thinking',
        type: 'view',
        parentToolUseId: null,
        textType: 'thinking',
        status: 'finished',
        text: 'Checking the page',
      },
      {
        id: 'text',
        type: 'view',
        parentToolUseId: null,
        textType: 'text',
        status: 'finished',
        text: 'Page checked',
      },
      {
        id: 'steer',
        type: 'userSteer',
        msgId: 'steer',
        message: { mode: 'normal', content: [] },
      },
      todoUpdate('todo-2', todos, 'calling'),
    ];

    const merged = mergeDuplicateTodoTools(messages, todos);

    expect(merged.map(message => message.id)).toEqual([
      'thinking',
      'text',
      'steer',
      'todo-1',
    ]);
  });
});
