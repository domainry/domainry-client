import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CircularProgress } from '@verdent/design';
import { TerminalCompleteIcon, TodoCurIcon } from '@verdent/design/icons';
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design/v2';
import type { TodoItem } from '@verdent/shared';
import React, { useState } from 'react';
import { DashCircleIcon } from '@/generated/icons';

interface ChatTodoProgressProps {
  todos: readonly TodoItem[];
  appearance?: 'legacy' | 'new-task';
}

function resolveCurrentStep(todos: readonly TodoItem[]): number {
  const inProgressIndex = todos.findIndex(todo => todo.status === 'in_progress');
  if (inProgressIndex >= 0) return inProgressIndex + 1;

  const completedCount = todos.filter(todo => todo.status === 'completed').length;
  return Math.min(completedCount < todos.length ? completedCount + 1 : completedCount, todos.length);
}

export const ChatTodoProgress: React.FC<ChatTodoProgressProps> = React.memo(
  ({ todos, appearance = 'legacy' }) => {
    useLingui();
    const [isOpen, setIsOpen] = useState(false);
    const openTimerRef = React.useRef<number | null>(null);
    const closeTimerRef = React.useRef<number | null>(null);
    const currentStep = resolveCurrentStep(todos);
    const progressValue = Math.round((currentStep / todos.length) * 100);

    React.useEffect(
      () => () => {
        if (openTimerRef.current !== null) {
          window.clearTimeout(openTimerRef.current);
        }
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
        }
      },
      [],
    );

    if (todos.length === 0) return null;

    const openProgressImmediately = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setIsOpen(true);
    };

    const scheduleOpenProgress = () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (isOpen || openTimerRef.current !== null) return;
      openTimerRef.current = window.setTimeout(() => {
        openTimerRef.current = null;
        setIsOpen(true);
      }, 180);
    };

    const scheduleCloseProgress = () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setIsOpen(false);
      }, 120);
    };

    const isInsideProgressPopover = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      Boolean(target.closest('[data-testid="todo-progress-popover"]'));

    // The popover dialog auto-focuses on open and restores focus to the trigger
    // on close; guard focus/blur so this focus juggling cannot re-open or close
    // the popover in a loop.
    const handleTriggerFocus = (event: React.FocusEvent<HTMLButtonElement>) => {
      if (isInsideProgressPopover(event.relatedTarget)) return;
      if (!event.currentTarget.matches(':focus-visible')) return;
      openProgressImmediately();
    };

    const handleTriggerBlur = (event: React.FocusEvent<HTMLButtonElement>) => {
      if (isInsideProgressPopover(event.relatedTarget)) return;
      scheduleCloseProgress();
    };

    return (
    <Popover
      isOpen={isOpen}
      placement='top-end'
      offset={8}
      shouldFlip
    >
      <PopoverTrigger>
        <ProgressButton
          $appearance={appearance}
          type='button'
          aria-label={t`View Todo progress: step ${currentStep} of ${todos.length}`}
          onMouseEnter={scheduleOpenProgress}
          onMouseLeave={scheduleCloseProgress}
          onFocus={handleTriggerFocus}
          onBlur={handleTriggerBlur}
        >
          <span className='inline-flex items-center gap-1'>
            <CircularProgress
              aria-hidden='true'
              data-testid='todo-progress-ring'
              value={progressValue}
              minValue={0}
              maxValue={100}
              strokeWidth={4}
              disableAnimation
              classNames={{
                base: 'shrink-0',
                svgWrapper: 'size-[14px]',
                svg: 'size-[14px]',
                track: 'stroke-black-clear-15-v2',
                indicator: 'stroke-status-info-info-v2',
              }}
            />
            <ProgressLabel>
              <Trans>
                Step {currentStep} of {todos.length}
              </Trans>
            </ProgressLabel>
          </span>
        </ProgressButton>
      </PopoverTrigger>
      <PopoverContent
        className='w-[min(320px,calc(100vw-24px))] p-2'
        data-testid='todo-progress-popover'
        onMouseEnter={openProgressImmediately}
        onMouseLeave={scheduleCloseProgress}
      >
        <TodoList aria-label={t`Todo progress`}>
          {todos.map((todo, index) => (
            <TodoRow key={`${index}-${todo.content}`}>
              <TodoStatusIcon>
                {todo.status === 'completed' ? (
                  <TerminalCompleteIcon
                    size={16}
                    data-testid='todo-completed-icon'
                    className='text-status-success-success-v2'
                  />
                ) : todo.status === 'in_progress' ? (
                  <TodoCurIcon
                    size={16}
                    data-testid='todo-current-icon'
                    className='text-status-info-info-v2'
                  />
                ) : (
                  <DashCircleIcon
                    size={16}
                    data-testid='todo-pending-icon'
                    className='text-black-clear-45-v2'
                  />
                )}
              </TodoStatusIcon>
              <TodoTextWithTooltip todo={todo} />
            </TodoRow>
          ))}
        </TodoList>
      </PopoverContent>
    </Popover>
    );
  },
);

ChatTodoProgress.displayName = 'ChatTodoProgress';

const TodoTextWithTooltip: React.FC<{ todo: TodoItem }> = ({ todo }) => {
  const textRef = React.useRef<HTMLSpanElement>(null);
  const [isTooltipOpen, setIsTooltipOpen] = React.useState(false);

  const handleOpenChange = React.useCallback((isOpen: boolean) => {
    const textElement = textRef.current;
    setIsTooltipOpen(
      isOpen && Boolean(textElement && textElement.scrollWidth > textElement.clientWidth),
    );
  }, []);

  return (
    <Tooltip
      isOpen={isTooltipOpen}
      onOpenChange={handleOpenChange}
      content={todo.content}
      placement='top'
      portalContainer={textRef.current?.ownerDocument.body}
      triggerClassName='block min-w-0 flex-1'
      style={{ zIndex: 100003 }}
    >
      <TodoText ref={textRef} $status={todo.status}>
        {todo.content}
      </TodoText>
    </Tooltip>
  );
};

const ProgressButton = styled.button<{ $appearance: 'legacy' | 'new-task' }>`
  display: inline-flex;
  min-width: ${({ $appearance }) => ($appearance === 'new-task' ? '28px' : '26px')};
  height: ${({ $appearance }) => ($appearance === 'new-task' ? '28px' : '26px')};
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 3px 10px;
  border: 1px solid
    ${({ $appearance }) =>
      $appearance === 'new-task'
        ? 'var(--color-black-clear-10-v2)'
        : 'var(--color-black-clear-6-v2)'};
  border-radius: 8px;
  background: var(--color-background-task-tag-v2);
  color: var(--color-black-clear-65-v2);
  font-size: ${({ $appearance }) => ($appearance === 'new-task' ? '13px' : '12px')};
  font-weight: 400;
  line-height: ${({ $appearance }) => ($appearance === 'new-task' ? '20px' : '18px')};
  cursor: pointer;
  transform: none !important;
  scale: 1 !important;
  transition:
    background-color 120ms ease,
    color 120ms ease;

  &:hover {
    background: ${({ $appearance }) =>
      $appearance === 'new-task'
        ? 'var(--color-black-clear-4-v2)'
        : 'var(--color-black-clear-6-v2)'};
    color: var(--color-black-clear-85-v2);
    transform: none !important;
    scale: 1 !important;
  }

  &:active,
  &[data-hover='true'],
  &[data-pressed='true'],
  &[aria-expanded='true'] {
    transform: none !important;
    scale: 1 !important;
  }

  &:focus-visible {
    outline: 2px solid var(--color-black-clear-15-v2);
    outline-offset: 2px;
  }
`;

const ProgressLabel = styled.span`
  white-space: nowrap;

  @container quick-actions (max-width: 440px) {
    display: none;
  }
`;

const TodoList = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`;

const TodoRow = styled.div`
  display: flex;
  min-height: 30px;
  align-items: center;
  gap: 8px;
  padding: 5px 6px;
  border-radius: 6px;
`;

const TodoStatusIcon = styled.span`
  display: inline-flex;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
`;

const TodoText = styled.span<{ $status: TodoItem['status'] }>`
  display: block;
  min-width: 0;
  overflow: hidden;
  cursor: default;
  user-select: none;
  color: ${({ $status }) =>
    $status === 'completed'
      ? 'var(--color-black-clear-45-v2)'
      : 'var(--color-black-clear-65-v2)'};
  font-size: 13px;
  font-weight: ${({ $status }) => ($status === 'in_progress' ? 500 : 400)};
  line-height: 20px;
  text-overflow: ellipsis;
  text-decoration: ${({ $status }) => ($status === 'completed' ? 'line-through' : 'none')};
  white-space: nowrap;
`;
