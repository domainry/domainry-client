import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  TodoItem,
} from '@verdent/shared';

type WorkingTreeMessage = AgentWorkingTreeData['messages'][number];

const TODO_TOOL_NAMES = new Set(['todowrite', 'todo_update', 'tool_todo_update']);

function isTodoTool(
  message: WorkingTreeMessage,
): message is AgentWorkingTreeToolCallMessage {
  return message.type === 'toolCall' && TODO_TOOL_NAMES.has(message.toolName.toLowerCase());
}

export function mergeDuplicateTodoTools(
  messages: AgentWorkingTreeData['messages'],
  todos: readonly TodoItem[],
): AgentWorkingTreeData['messages'] {
  const todoEntries = messages.flatMap((message, index) =>
    isTodoTool(message) ? [{ index, message }] : [],
  );

  if (todoEntries.length < 2) {
    return messages;
  }

  const anchorEntry = todoEntries[0];
  const latestEntry = todoEntries[todoEntries.length - 1];
  const hiddenIndexes = new Set(todoEntries.slice(0, -1).map(entry => entry.index));
  const latestTodos =
    todos.length > 0
      ? [...todos]
      : ((latestEntry.message.toolInput as { todos?: TodoItem[] } | null)?.todos ?? []);

  const mergedMessage: AgentWorkingTreeToolCallMessage = {
    ...latestEntry.message,
    id: anchorEntry.message.id,
    toolInput: {
      ...(latestEntry.message.toolInput ?? {}),
      todos: latestTodos,
    },
  } as AgentWorkingTreeToolCallMessage;

  return messages.flatMap((message, index) => {
    if (hiddenIndexes.has(index)) return [];
    if (index === latestEntry.index) return [mergedMessage];
    return [message];
  });
}
