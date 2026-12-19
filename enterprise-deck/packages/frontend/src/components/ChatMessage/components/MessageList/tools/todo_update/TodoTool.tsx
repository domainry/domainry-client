import { useLingui } from '@lingui/react';
import { TerminalCompleteIcon, TodoCurIcon, TodoIcon, TodoNsIcon } from '@verdent/design/icons';
import type { TodoItem, ToolCallStatus } from '@verdent/shared';
import clsx from 'clsx';
import React from 'react';
import { t } from '@lingui/core/macro';
import { ExpandableListTool, type ExpandableListItem } from '../../common/ExpandableListTool';
import type { ToolPropsForName } from '../../hooks/helpers';

const TodoTool: React.FC<ToolPropsForName<'todo_update'>> = React.memo(({ tool }) => {
  useLingui();
  const rawTodos = tool.toolInput?.todos;
  const todos = Array.isArray(rawTodos) ? rawTodos : [];
  const allDone = todos.length > 0 && todos.every(todo => todo.status === 'completed');
  const displayStatus: ToolCallStatus = allDone ? 'success' : tool.toolStatus;
  const isLoading = displayStatus === 'streaming' || displayStatus === 'calling';
  const isCreating = isLoading && todos.length === 0;
  const doingTitle = todos.find(todo => todo.status === 'in_progress')?.content;
  const doingIndex = todos.findIndex(todo => todo.status === 'in_progress');

  const DoingAndDoneCount = todos.filter(
    todo => todo.status === 'completed' || todo.status === 'in_progress',
  ).length;

  const getIcon = (todo: TodoItem) => {
    if (todo.status === 'completed')
      return <TerminalCompleteIcon size={13} className='text-status-success-success-v2' />;
    if (todo.status === 'in_progress')
      return <TodoCurIcon size={13} className='text-status-info-info-v2' />;
    return <TodoNsIcon size={13} className='text-black-clear-45-v2' />;
  };

  const list: ExpandableListItem[] = todos.map((todo, index) => ({
    icon: getIcon(todo),
    tooltip: `${index + 1}. ${todo.content}`,
    tooltipOnlyWhenOverflow: true,
    title: (
      <span
        className={clsx(
          'cursor-default select-none',
          todo.status === 'completed'
            ? ' text-clear-600 line-through decoration-clear-400'
            : ' text-clear-800',
        )}
      >{`${index + 1}. ${todo.content}`}</span>
    ),
  }));

  const renderLabel = (status: ToolCallStatus, isExpanded: boolean) => {
    if ((status === 'streaming' || status === 'calling') && isCreating)
      return t`Creating Todos`;
    if (isExpanded || allDone) return t`Todos: ${DoingAndDoneCount}/${todos.length}`;
    if (doingTitle && doingIndex !== -1) return t`Todo: ${doingIndex + 1}. ${doingTitle}`;
    return t`Todos`;
  };
  if (!isLoading && !todos.length) return null;
  return (
    <ExpandableListTool
      toolStatus={displayStatus}
      defaultIcon={
        allDone ? (
          <TerminalCompleteIcon size={13} className='text-status-success-success-v2' />
        ) : (
          <TodoCurIcon size={13} className='text-status-info-info-v2' />
        )
      }
      loadingIcon={<TodoIcon size={13} className='text-black-clear-45-v2' />}
      renderLabel={renderLabel}
      list={isCreating ? [] : list}
      itemGap={2}
      defaultExpanded={allDone}
    />
  );
});

export default TodoTool;
