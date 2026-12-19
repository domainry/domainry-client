import { MoreIcon, RocketIcon } from '@verdent/design/icons';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import { Trans } from '@lingui/react/macro';
import clsx from 'clsx';
import { type ButtonHTMLAttributes, forwardRef, useState } from 'react';
import {
  DISPLAY_LABEL_ICONS,
  type DisplayLabelIconName,
} from '../RichTextEditor/DisplayLabel/DisplayLabelExtension';
import type { NewTaskQuickAction } from './quickActionsConfig';
import { useHorizontalDragScroll } from './useHorizontalDragScroll';
import { useQuickActionOverflow } from './useQuickActionOverflow';

function getActionIcon(action: NewTaskQuickAction) {
  return DISPLAY_LABEL_ICONS[action.icon as DisplayLabelIconName] ?? RocketIcon;
}

function QuickActionButton({
  action,
  onClick,
  compact = false,
}: {
  action: NewTaskQuickAction;
  onClick?: () => void;
  compact?: boolean;
}) {
  const Icon = getActionIcon(action);
  return (
    <button
      type='button'
      onClick={onClick}
      className={
        compact
          ? 'flex shrink-0 items-center gap-1 rounded-[8px] border border-black-clear-10-v2 bg-background-task-tag-v2 px-2 py-1 text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
          : 'flex shrink-0 items-center gap-1 rounded-[8px] border border-black-clear-10-v2 bg-transparent px-3 py-2 text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
      }
    >
      <span className='flex h-5 items-center gap-1 rounded-[4px] px-1 py-px'>
        <Icon size={compact ? 14 : 16} className='shrink-0' />
        <span
          className={`whitespace-nowrap font-normal ${
            compact ? 'text-[13px] leading-5' : 'text-[14px] leading-[22px]'
          }`}
        >
          {compact ? (action.shortLabel ?? action.label) : action.label}
        </span>
      </span>
    </button>
  );
}

const MoreButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
  function MoreButton({ className, ...props }, ref) {
    return (
      <button
        {...props}
        ref={ref}
        type='button'
        className={clsx(
          'flex shrink-0 items-center gap-1 rounded-[8px] border border-black-clear-10-v2 bg-transparent px-3 py-2 text-black-clear-85-v2 transition-colors hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2',
          className,
        )}
      >
        <span className='flex h-5 items-center gap-1 rounded-[4px] px-1 py-px'>
          <MoreIcon size={16} className='shrink-0' />
          <span className='whitespace-nowrap text-[14px] font-normal leading-[22px]'>
            <Trans>More</Trans>
          </span>
        </span>
      </button>
    );
  },
);

interface PrimaryQuickActionsProps {
  actions: NewTaskQuickAction[];
  onActionClick: (action: NewTaskQuickAction) => void;
  overflowBehavior?: 'more' | 'scroll';
}

function ScrollPrimaryQuickActions({
  actions,
  onActionClick,
}: Pick<PrimaryQuickActionsProps, 'actions' | 'onActionClick'>) {
  const { dragScrollProps, isDragging } = useHorizontalDragScroll();

  return (
    <div className='relative mx-auto w-full max-w-[800px]'>
      <div
        {...dragScrollProps}
        className={clsx(
          'flex w-full flex-nowrap items-center justify-start gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          isDragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        {actions.map(action => (
          <QuickActionButton
            key={action.id}
            action={action}
            compact
            onClick={() => onActionClick(action)}
          />
        ))}
      </div>
    </div>
  );
}

function OverflowPrimaryQuickActions({
  actions,
  onActionClick,
}: Omit<PrimaryQuickActionsProps, 'overflowBehavior'>) {
  const [moreOpen, setMoreOpen] = useState(false);
  const actionSignature = actions.map(action => `${action.id}:${action.label}`).join('|');
  const { containerRef, measurementRef, visibleCount } = useQuickActionOverflow(
    actionSignature,
    actions.length,
  );
  const visibleActions = actions.slice(0, visibleCount);
  const overflowActions = actions.slice(visibleCount);

  return (
    <div ref={containerRef} className='relative mx-auto w-full max-w-[800px]'>
      <div className='flex max-h-[88px] w-full flex-wrap items-center justify-center gap-3 overflow-hidden'>
        {visibleActions.map(action => (
          <QuickActionButton
            key={action.id}
            action={action}
            onClick={() => onActionClick(action)}
          />
        ))}
        {overflowActions.length > 0 && (
          <Popover isOpen={moreOpen} onOpenChange={setMoreOpen} placement='bottom-end' offset={8}>
            <PopoverTrigger>
              <MoreButton />
            </PopoverTrigger>
            <PopoverContent className='!w-[160px] !min-w-[160px] !max-w-[160px] rounded-[8px] border border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0_4px_5px_rgba(0,0,0,0.1)]'>
              <div className='flex w-full flex-col gap-0.5'>
                {overflowActions.map(action => {
                  const Icon = getActionIcon(action);
                  return (
                    <button
                      key={action.id}
                      type='button'
                      onClick={() => {
                        setMoreOpen(false);
                        onActionClick(action);
                      }}
                      className='flex h-7 w-full items-center gap-1.5 rounded-[4px] px-1.5 py-[3px] text-left text-black-clear-85-v2 hover:bg-black-clear-4-v2 active:bg-black-clear-6-v2'
                    >
                      <Icon size={14} className='shrink-0' />
                      <span className='min-w-0 flex-1 truncate text-[13px] leading-[22px]'>
                        {action.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div
        aria-hidden='true'
        className='pointer-events-none invisible absolute left-0 top-0 size-0 overflow-hidden'
      >
        <div ref={measurementRef} className='flex w-max items-center gap-3'>
          {actions.map(action => (
            <span key={action.id} data-quick-action-measure>
              <QuickActionButton action={action} />
            </span>
          ))}
          <span data-more-measure>
            <MoreButton />
          </span>
        </div>
      </div>
    </div>
  );
}

export function PrimaryQuickActions({
  actions,
  onActionClick,
  overflowBehavior = 'more',
}: PrimaryQuickActionsProps) {
  if (overflowBehavior === 'scroll') {
    return <ScrollPrimaryQuickActions actions={actions} onActionClick={onActionClick} />;
  }

  return <OverflowPrimaryQuickActions actions={actions} onActionClick={onActionClick} />;
}
