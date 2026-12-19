import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import { SendToChatIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import React from 'react';
import { renderHighlightedText } from '../renderHighlightText';
import { BuiltinSkillBadge } from '../Skill/BuiltinSkillBadge';
import { skillCardActionIconButtonProps } from './skillCardActionIconButtonProps';
import { SkillIcon } from './SkillIcon';

export interface SkillCardProps {
  /** Stable product identifier, never derived from the display name. */
  skillId: string;
  /** Optional owner-scoped test id for the card root. */
  testId?: string;
  skillName?: string;
  name: string;
  description?: string;
  iconDark?: string;
  iconLight?: string;
  highlights?: [number, number][];
  isBuiltin?: boolean;
  onView?: () => void;
  onAddToChat?: () => void;
  addToChatIcon?: React.ReactElement;
  clickable?: boolean;
  forceShowActions?: boolean;
  customAction?: React.ReactNode;
}

export const SkillCard = ({
  skillId,
  testId,
  skillName,
  name,
  description,
  iconDark,
  iconLight,
  highlights,
  isBuiltin,
  onView,
  onAddToChat,
  addToChatIcon,
  clickable,
  forceShowActions,
  customAction,
}: SkillCardProps) => {
  useLingui();

  const handleCardClick = () => {
    if (onView) {
      onView();
    } else if (clickable && onAddToChat) {
      onAddToChat();
    }
  };

  const isCardClickable = Boolean(onView || (clickable && onAddToChat));

  const actions: React.ReactNode[] = [];

  if (onAddToChat) {
    actions.push(
      <div key='addToChat' className='skill-card-action-wrapper' onClick={e => e.stopPropagation()}>
        <IconButton
          {...skillCardActionIconButtonProps}
          icon={addToChatIcon ?? <SendToChatIcon />}
          tooltip={t`Add to chat`}
          onPress={onAddToChat}
          data-testid={`skill-card-${skillId}-add-to-chat`}
        />
      </div>,
    );
  }
  if (customAction) {
    actions.push(
      <div key='custom' className='skill-card-action-wrapper' onClick={e => e.stopPropagation()}>
        {customAction}
      </div>,
    );
  }

  const hiddenActions = actions.slice(0, -1);
  const lastAction = actions.at(-1);

  return (
    <div
      className={cn(
        'skill-card group flex h-[86px] select-none items-center gap-3.5 rounded-[12px] border border-black-clear-4-v2 bg-background-feed-AI-background-v2 py-3 pr-4 pl-3',
        'outline-none transition-[box-shadow,transform] duration-150 ease-out hover:shadow-[0px_4px_16px_0px_rgba(0,0,0,0.03)] focus-visible:ring-2 focus-visible:ring-black-clear-25-v2 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent motion-safe:hover:-translate-y-0.5',
        isCardClickable && 'cursor-pointer',
      )}
      onClick={isCardClickable ? handleCardClick : undefined}
      onKeyDown={event => {
        if (!isCardClickable || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleCardClick();
        }
      }}
      role={isCardClickable ? 'button' : undefined}
      tabIndex={isCardClickable ? 0 : undefined}
      aria-label={isCardClickable ? t`View ${name}` : undefined}
      data-testid={testId ?? `skill-card-${skillId}`}
    >
      <div className='flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-transparent'>
        <SkillIcon
          iconDark={iconDark}
          iconLight={iconLight}
          previewSkillName={skillName}
        />
      </div>

      <div className='flex min-w-0 flex-1 flex-col justify-center'>
        <div className='flex items-center gap-2'>
          <span className='skill-card-title truncate text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
            {renderHighlightedText(name, highlights, 'text-base-text-green-v2 font-semibold')}
          </span>
          {isBuiltin && <BuiltinSkillBadge />}
        </div>
        {description && (
          <Tooltip content={description} placement='top'>
            <span className='skill-card-description line-clamp-2 text-[12px] leading-[18px] text-black-clear-55-v2'>
              {description}
            </span>
          </Tooltip>
        )}
      </div>

      <div className='flex items-center gap-1 flex-shrink-0'>
        {hiddenActions.length > 0 && (
          <div
            className={cn(
              'items-center gap-1',
              forceShowActions ? 'flex' : 'hidden group-hover:flex',
            )}
          >
            {hiddenActions}
          </div>
        )}
        {lastAction}
      </div>
    </div>
  );
};
