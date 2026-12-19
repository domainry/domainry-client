import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design/v2';
import type { FC, ReactNode } from 'react';
import { useState } from 'react';

import type { ChatboxData } from '@/components/Chatbox/ChatboxData';
import { ModelConfigTooltip } from '@/components/ModelConfigTooltip';

export interface HoverModelConfigPopoverProps {
  children: ReactNode;
  chatboxData: ChatboxData;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  title?: string;
}

export const HoverModelConfigPopover: FC<HoverModelConfigPopoverProps> = ({
  children,
  chatboxData,
  placement = 'bottom',
  title,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubPopoverOpen, setIsSubPopoverOpen] = useState(false);

  return (
    <Popover
      placement={placement}
      offset={4}
      triggerScaleOnOpen={false}
      isOpen={isOpen || isSubPopoverOpen}
      onOpenChange={open => {
        if (!isSubPopoverOpen) {
          setIsOpen(open);
        }
      }}
    >
      <PopoverTrigger className='!scale-100 !opacity-100'>
        <div
          className='flex'
          onMouseEnter={() => setIsOpen(true)}
          onMouseLeave={() => {
            if (!isSubPopoverOpen) {
              setIsOpen(false);
            }
          }}
        >
          {children}
        </div>
      </PopoverTrigger>
      <PopoverContent
        className='popover-dropdown !overflow-visible'
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => {
          if (!isSubPopoverOpen) {
            setIsOpen(false);
          }
        }}
      >
        <ModelConfigTooltip
          chatboxData={chatboxData}
          title={title}
          onSubPopoverOpenChange={setIsSubPopoverOpen}
        />
      </PopoverContent>
    </Popover>
  );
};
