import { useQuickActionSelection } from './useQuickActionSelection';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { useChatboxResizeState } from '@verdent/app-shared-ui/chatbox';
import {
  BarChartIcon,
  ClosureIcon,
  CloudIcon,
  DeepResearchIcon,
  DocumentIcon,
  JumpArrowIcon,
  MobileIcon,
  SlidesIcon,
  SystemIcon,
  TagsIcon,
  ToolsIcon,
} from '@verdent/design/icons';
import { Button, IconButton } from '@verdent/design/v2';
import type { TodoItem } from '@verdent/shared';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatboxController } from '@/components/Chatbox/ChatboxController';
import { ChatTodoProgress } from '@/components/ChatMessage/components/ChatTodoProgress';
import { LAYOUT_WIDTHS } from '@/constants/layout';
import { quickActionsModel } from '@/models/QuickActionsModel';
import { safeGetStorage, safeSetStorage } from '@/utils/storage';
import { NewTaskInfoSection } from './NewTaskInfoSection';
import './NewTaskQuickActions.css';
import {
  logQuickActionClick,
  type QuickActionTelemetryContext,
} from './logQuickActionTelemetry';
import { PrimaryQuickActions } from './PrimaryQuickActions';
import {
  getQuickActionsForScope,
  type NewTaskPromptOption,
  type NewTaskQuickAction,
  QUICK_ACTIONS_DEMO,
  type QuickActionScope,
} from './quickActionsConfig';
import { useHorizontalDragScroll } from './useHorizontalDragScroll';
import { useManagerQuickActions } from './useManagerQuickActions';

const DISMISSED_INFO_STORAGE_KEY = 'verdent:quick-actions-dismissed-info';

function loadDismissedInfoIds(): Set<string> {
  const stored = safeGetStorage<unknown>(DISMISSED_INFO_STORAGE_KEY, []);
  if (!Array.isArray(stored)) return new Set();
  return new Set(stored.filter((id): id is string => typeof id === 'string'));
}

const GROUP_ICONS = {
  cloud: CloudIcon,
  document: DocumentIcon,
  'bar-chart': BarChartIcon,
  'deep-research': DeepResearchIcon,
  slides: SlidesIcon,
  system: SystemIcon,
  tags: TagsIcon,
  mobile: MobileIcon,
};

function PromptGroupIcon({
  name,
  size = 16,
}: {
  name: keyof typeof GROUP_ICONS;
  size?: number;
}) {
  const Icon = GROUP_ICONS[name];
  if (name === 'tags') {
    return <TagsIcon size={size} color='currentColor' className='shrink-0' />;
  }
  return <Icon size={size} className='shrink-0' />;
}

interface NewTaskQuickActionsProps {
  actions?: NewTaskQuickAction[];
  scope: QuickActionScope;
  resetKey?: number;
  onExplore: (action: Extract<NewTaskQuickAction, { kind: 'explore' }>) => void;
  onPromptSelect: (
    action: Extract<NewTaskQuickAction, { kind: 'explore' }>,
    prompt: NewTaskPromptOption,
  ) => void;
  onDirectSend: (message: string) => void;
  className?: string;
  displayMode?: 'landing' | 'conversation';
  todos?: readonly TodoItem[];
  telemetryContext: QuickActionTelemetryContext;
  requestedSelection?: { actionId: string; groupId?: string };
}

export const NewTaskQuickActions = observer(function NewTaskQuickActions({
  actions: fallbackActions = QUICK_ACTIONS_DEMO,
  scope,
  resetKey = 0,
  onExplore,
  onPromptSelect,
  onDirectSend,
  className,
  displayMode = 'landing',
  todos = [],
  telemetryContext,
  requestedSelection,
}: NewTaskQuickActionsProps) {
  useLingui();
  const configuredActions = quickActionsModel.actions ?? fallbackActions;
  const actions = useMemo(
    () => getQuickActionsForScope(configuredActions, scope),
    [configuredActions, scope],
  );
  const isConversation = displayMode === 'conversation';
  const { activeActionId, setActiveActionId, activeGroupId, setActiveGroupId } =
    useQuickActionSelection(actions, isConversation, resetKey, requestedSelection);
  const [collapsed, setCollapsed] = useState(false);
  const [conversationScrolledFromLeft, setConversationScrolledFromLeft] = useState(false);
  const [dismissedInfoIds, setDismissedInfoIds] = useState(loadDismissedInfoIds);
  const groupDragScroll = useHorizontalDragScroll();
  const promptDragScroll = useHorizontalDragScroll();
  const quickActionsRef = useRef<HTMLElement>(null);
  const isCompact = useChatboxResizeState(
    quickActionsRef,
    LAYOUT_WIDTHS.CHATBOX_COMPACT_THRESHOLD,
  );
  const selectedAction = actions.find(action => action.id === activeActionId);
  const activeAction = selectedAction?.kind === 'explore' ? selectedAction : undefined;
  const promptGroups = activeAction?.promptGroups ?? [];
  const selectedGroup = promptGroups.find(group => group.id === activeGroupId);
  const activeGroup =
    selectedGroup ??
    (!isConversation || promptGroups.length === 1 ? promptGroups[0] : undefined);

  useEffect(() => {
    setConversationScrolledFromLeft(false);
  }, [activeActionId, activeGroupId, collapsed]);

  const handleActionClick = (action: NewTaskQuickAction) => {
    logQuickActionClick(action.id, action.label, 1, action.id, telemetryContext);
    if (action.kind === 'send') {
      onDirectSend(action.message);
      return;
    }
    const actionPromptGroups = action.promptGroups ?? [];
    setActiveActionId(action.id);
    setActiveGroupId(
      !isConversation || actionPromptGroups.length === 1
        ? actionPromptGroups[0]?.id
        : undefined,
    );
    onExplore(action);
  };

  const handleGroupClick = (groupId: string, groupLabel: string) => {
    if (!activeAction) return;
    logQuickActionClick(groupId, groupLabel, 2, activeAction.id, telemetryContext);
    setActiveGroupId(groupId);
  };

  const handlePromptClick = (prompt: NewTaskPromptOption) => {
    if (!activeAction) return;
    logQuickActionClick(prompt.id, prompt.title, 3, activeAction.id, telemetryContext);
    onPromptSelect(activeAction, prompt);
  };

  if (actions.length === 0) return null;

  if (isConversation && collapsed) {
    return (
      <section
        ref={quickActionsRef}
        className={clsx('flex w-full items-center gap-2', className)}
        aria-label='Conversation quick actions'
        style={{ containerType: 'inline-size', containerName: 'quick-actions' }}
      >
        <div className='min-w-0 flex-1' />
        <Button
          variant='secondary'
          size='sm'
          onPress={() => setCollapsed(false)}
          aria-label={t`Expand`}
          className='h-[26px] min-w-0 gap-1 rounded-[8px] border border-black-clear-10-v2 bg-background-task-tag-v2 px-[10px] py-[3px] text-[13px] font-normal leading-5 text-black-clear-65-v2 hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
          startContent={<ToolsIcon size={14} className='shrink-0 text-black-clear-65-v2' />}
        >
          {t`Tool`}
        </Button>
        {todos.length > 0 && (
          <>
            <div className='h-[14px] w-px shrink-0 bg-black-clear-15-v2' />
            <ChatTodoProgress todos={todos} appearance='new-task' />
          </>
        )}
      </section>
    );
  }

  const primaryActions = !activeAction ? (
    <PrimaryQuickActions
      actions={actions}
      onActionClick={handleActionClick}
      overflowBehavior={isConversation ? 'scroll' : 'more'}
    />
  ) : null;

  const chatActions =
    isConversation && activeAction && !activeGroup ? (
      <div
        {...groupDragScroll.dragScrollProps}
        className={clsx(
          'flex w-full items-center gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          groupDragScroll.isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        {promptGroups.map(group => (
          <button
            key={group.id}
            type='button'
            onClick={() => handleGroupClick(group.id, group.label)}
            className='flex shrink-0 items-center gap-1 rounded-[8px] border border-black-clear-10-v2 bg-background-task-tag-v2 px-2 py-1 text-black-clear-65-v2 hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
          >
            <span className='flex h-5 items-center gap-1 rounded-[4px] px-1 py-px'>
              {group.icon && <PromptGroupIcon name={group.icon} size={14} />}
              <span className='whitespace-nowrap text-[13px] leading-5'>{group.label}</span>
            </span>
          </button>
        ))}
      </div>
    ) : isConversation && activeAction && activeGroup ? (
      <div
        {...promptDragScroll.dragScrollProps}
        className={clsx(
          'flex w-full items-center gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          promptDragScroll.isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        {activeGroup.prompts.map(prompt => (
          <button
            key={prompt.id}
            type='button'
            onClick={() => handlePromptClick(prompt)}
            className='flex shrink-0 items-center rounded-[8px] border border-black-clear-10-v2 bg-background-task-tag-v2 px-2 py-[3px] text-black-clear-65-v2 hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
          >
            <span className='flex items-center gap-2 rounded-[4px] px-1 py-px'>
              <span className='whitespace-nowrap text-[13px] leading-5'>{prompt.title}</span>
              <JumpArrowIcon size={14} className='shrink-0 -scale-y-100' />
            </span>
          </button>
        ))}
      </div>
    ) : null;

  if (isConversation) {
    return (
      <section
        ref={quickActionsRef}
        className={clsx('flex w-full items-center gap-2', className)}
        aria-label='Conversation quick actions'
        style={{ containerType: 'inline-size', containerName: 'quick-actions' }}
        onScrollCapture={event => {
          if (event.target instanceof HTMLElement) {
            setConversationScrolledFromLeft(event.target.scrollLeft > 1);
          }
        }}
      >
        <div
          className='relative flex min-w-0 flex-1 items-center overflow-hidden'
          style={{
            maskImage: conversationScrolledFromLeft
              ? 'linear-gradient(to right, transparent 0, black 31px, black calc(100% - 31px), transparent 100%)'
              : 'linear-gradient(to right, black 0, black calc(100% - 31px), transparent 100%)',
            WebkitMaskImage: conversationScrolledFromLeft
              ? 'linear-gradient(to right, transparent 0, black 31px, black calc(100% - 31px), transparent 100%)'
              : 'linear-gradient(to right, black 0, black calc(100% - 31px), transparent 100%)',
          }}
        >
          {primaryActions ?? chatActions}
        </div>
        <IconButton
          size={28}
          onPress={() => {
            logQuickActionClick('close', t`Collapse`, 1, 'close', telemetryContext);
            setCollapsed(true);
          }}
          aria-label={t`Collapse`}
          icon={<ClosureIcon size={14} />}
          className='shrink-0 border border-black-clear-10-v2 bg-background-task-tag-v2'
        />
        {todos.length > 0 && (
          <>
            <div
              data-testid='todo-close-divider'
              className='h-[14px] w-px shrink-0 bg-black-clear-15-v2'
            />
            <ChatTodoProgress todos={todos} appearance='new-task' />
          </>
        )}
      </section>
    );
  }

  return (
    <section
      ref={quickActionsRef}
      className={className ?? 'mt-7 w-full'}
      aria-label='Conversation quick actions'
    >
      {primaryActions}

      {activeAction && (activeGroup || activeAction.info) && (
        <div className='new-task-quick-actions-content-enter mt-6 flex flex-col gap-6'>
          {activeGroup && promptGroups.length > 1 && (
            <div className='flex flex-wrap items-center justify-center gap-3'>
              {promptGroups.map(group => {
                const isSelected = group.id === activeGroup.id;
                return (
                  <button
                    key={group.id}
                    type='button'
                    onClick={() => handleGroupClick(group.id, group.label)}
                    aria-pressed={isSelected}
                    className={clsx(
                      'flex shrink-0 items-center rounded-[8px] border px-3 py-2 text-black-clear-85-v2 transition-colors',
                      isSelected
                        ? 'border-status-success-success-v2 bg-background-feed-AI-background-v2'
                        : 'border-black-clear-6-v2 bg-transparent hover:bg-black-clear-4-v2',
                    )}
                  >
                    <span className='flex h-5 items-center gap-1 rounded-[4px] px-1 py-px'>
                      {group.icon && <PromptGroupIcon name={group.icon} />}
                      <span className='whitespace-nowrap text-[14px] leading-[22px] text-black-clear-85-v2'>
                        {group.label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeGroup && (
            <div className='flex flex-col gap-[10px]'>
              <h2 className='px-0.5 text-[14px] font-medium leading-[22px] text-black-clear-85-v2'>
                Sample prompts
              </h2>
              <div className={clsx('grid gap-3', isCompact ? 'grid-cols-1' : 'grid-cols-3')}>
                {activeGroup.prompts.map(prompt => (
                  <button
                    key={prompt.id}
                    type='button'
                    onClick={() => handlePromptClick(prompt)}
                    className='flex h-full min-w-0 items-center rounded-[8px] border border-black-clear-10-v2 px-3 py-2 text-left text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2'
                  >
                    <span className='flex min-w-0 flex-1 items-center gap-1 rounded-[4px] px-1 py-px'>
                      <span className='min-w-0 flex-1 text-[14px] leading-[22px]'>
                        {prompt.title}
                      </span>
                      <JumpArrowIcon size={14} className='shrink-0' />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeAction.info &&
            (!activeAction.info.dismissible || !dismissedInfoIds.has(activeAction.id)) && (
            <NewTaskInfoSection
              info={activeAction.info}
              isCompact={isCompact}
              onDismiss={() => {
                setDismissedInfoIds(current => {
                  const next = new Set(current).add(activeAction.id);
                  safeSetStorage(DISMISSED_INFO_STORAGE_KEY, [...next]);
                  return next;
                });
              }}
            />
          )}
        </div>
      )}
    </section>
  );
});

export function NewTaskConversationQuickActions({
  actions = QUICK_ACTIONS_DEMO,
  scope,
  chatboxRef,
  controller,
  sessionId,
  className = 'w-full',
  todos = [],
  telemetryContext,
}: {
  actions?: NewTaskQuickAction[];
  scope: QuickActionScope;
  chatboxRef: RefObject<ChatboxController | null>;
  controller?: ChatboxController | null;
  sessionId: string;
  className?: string;
  todos?: readonly TodoItem[];
  telemetryContext: QuickActionTelemetryContext;
}) {
  const { resetKey, handleExplore, handlePromptSelect, handleDirectSend } =
    useManagerQuickActions({ chatboxRef, controller, sessionId });

  return (
    <NewTaskQuickActions
      actions={actions}
      scope={scope}
      className={className}
      displayMode='conversation'
      todos={todos}
      telemetryContext={telemetryContext}
      resetKey={resetKey}
      onExplore={handleExplore}
      onPromptSelect={handlePromptSelect}
      onDirectSend={handleDirectSend}
    />
  );
}
