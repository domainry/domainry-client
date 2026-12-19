import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design/v2';
import { AlertTriangle } from 'lucide-react';
import { forwardRef } from 'react';

import { CustomSlashCommand } from '@verdent/main/types';
import { Selector, SelectorItem, SelectorRef } from '../../Selector';
import { renderHighlightedText } from '../../renderHighlightText';

export interface CommandListProps {
  items: CustomSlashCommand[];
  onSelect: (item: CustomSlashCommand) => void;
  isLoading?: boolean;
}

export const CommandList = forwardRef<SelectorRef, CommandListProps>((props, ref) => {
  const renderItem = (item: CustomSlashCommand, active: boolean) => {
    const baseContent = item.content || item.description;
    const tooltipContent = (
      <div className='text-sm text-clear-700 w-full'>
        {item.truncated && (
          <div className='text-warning text-xs p-[6px] border-b border-clear-300 flex items-center gap-1'>
            <AlertTriangle size={12} />
            <Trans>Truncated at 100KB limit</Trans>
          </div>
        )}
        <div className='whitespace-pre-wrap break-words leading-relaxed my-[6px] px-[6px] max-h-[200px] overflow-y-auto'>
          {baseContent}
        </div>
      </div>
    );

    return (
      <Tooltip
        content={tooltipContent}
        placement='right'
        isOpen={active && !['init', 'clear', 'compact', 'schedule'].includes(item.key)}
        showArrow={false}
        offset={16}
        triggerClassName='block w-full'
        classNames={{
          content: 'max-w-[300px] p-1',
        }}
      >
        <div>
          <SelectorItem active={active}>
            <div className='flex items-center gap-2 text-[13px]'>
              <span>/{renderHighlightedText(item.title, item.highlights)}</span>
              {item.truncated && <AlertTriangle size={14} className='text-warning flex-shrink-0' />}
            </div>
            {item.description && (
              <div className='text-clear-600 text-[12px] line-clamp-2'>{item.description}</div>
            )}
          </SelectorItem>
        </div>
      </Tooltip>
    );
  };

  return (
    <Selector<CustomSlashCommand>
      ref={ref}
      items={props.items}
      renderItem={renderItem}
      onSelect={props.onSelect}
      ariaLabel={t`Slash commands`}
      emptyMessage={t`No commands`}
      isLoading={props.isLoading}
      classNames={{
        container: 'w-64',
      }}
    />
  );
});

CommandList.displayName = 'CommandList';
