import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import { SuggestionProps } from '@tiptap/suggestion';
import { observer } from 'mobx-react-lite';
import { PropsWithChildren, useEffect, useState } from 'react';
import { motionVariants } from '../../../utils/motionVariants';

export interface SuggestionPopoverProps {
  onClose: () => void;
  clientRect: SuggestionProps['clientRect'];
}

export const SuggestionPopover = observer((props: PropsWithChildren<SuggestionPopoverProps>) => {
  const { onClose, clientRect, children } = props;
  const [rect, setRect] = useState(() => clientRect?.());

  useEffect(() => {
    const updateRect = () => {
      if (clientRect) {
        setRect(clientRect());
      }
    };

    window.addEventListener('resize', updateRect);
    return () => {
      window.removeEventListener('resize', updateRect);
    };
  }, [clientRect]);

  return (
    <Popover
      motionProps={{
        variants: motionVariants.springScale,
      }}
      isOpen
      placement='bottom-start'
      onClose={onClose}
      shouldCloseOnBlur={false}
      classNames={{
        content: 'p-0 border-none bg-transparent',
      }}
    >
      <PopoverTrigger>
        <div
          style={{
            position: 'absolute',
            top: rect?.top,
            left: rect?.left,
            width: rect?.width,
            height: rect?.height,
            pointerEvents: 'none',
          }}
        ></div>
      </PopoverTrigger>
      <PopoverContent
        tabIndex={undefined}
        className='rounded-[12px] border-0 bg-transparent p-0 shadow-none backdrop-blur-none'
      >
        {children}
      </PopoverContent>
    </Popover>
  );
});
