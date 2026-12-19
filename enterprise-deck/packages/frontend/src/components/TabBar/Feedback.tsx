import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { FeedbackIcon } from '@verdent/design/icons';
import {
  IconButton,
  type IconButtonProps,
  Popover,
  PopoverContent,
  type PopoverProps,
  PopoverTrigger,
} from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';

import { appController } from '../../models/AppController';
import { motionVariants } from '../../utils/motionVariants';
import { FeedbackSessionBody } from './FeedbackSessionBody';

const FEEDBACK_POPOVER_Z_INDEX = 100002;

interface FeedbackProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  hideTooltipArrow?: boolean;
  className?: string;
  popoverOffset?: number;
  popoverCrossOffset?: number;
  popoverPlacement?: PopoverProps['placement'];
  tooltipPlacement?: IconButtonProps['placement'];
}

export const Feedback = observer(
  ({
    isOpen,
    onOpenChange,
    hideTooltipArrow,
    className,
    popoverOffset = 12,
    popoverCrossOffset,
    popoverPlacement = 'bottom',
    tooltipPlacement,
  }: FeedbackProps) => {
    useLingui();

    useEffect(() => {
      if (!isOpen) return;
      const popoverRoot =
        document.querySelector('.feedback-popover-base')?.parentElement?.parentElement;
      if (popoverRoot) popoverRoot.style.zIndex = String(FEEDBACK_POPOVER_Z_INDEX);
    }, [isOpen]);

    if (!appController.user.isReady) return null;

    const triggerButton = (
      <IconButton
        icon={<FeedbackIcon className='text-black-clear-65-v2' />}
        tooltip={t`Feedback`}
        hideTooltipArrow={hideTooltipArrow}
        placement={tooltipPlacement}
        className={className}
        size='md'
      />
    );

    return (
      <Popover
        placement={popoverPlacement}
        offset={popoverOffset}
        crossOffset={popoverCrossOffset}
        isOpen={isOpen}
        motionProps={{ variants: motionVariants.springScale }}
        onOpenChange={onOpenChange}
        classNames={{
          base: 'w-[321px] !z-[100002] feedback-popover-base',
          content:
            'p-0 items-stretch !bg-transparent !border-none !shadow-none !rounded-none backdrop-filter-none',
        }}
      >
        <PopoverTrigger>{triggerButton}</PopoverTrigger>
        <PopoverContent className='feedback-popover-wrapper !bg-transparent'>
          {isOpen ? (
            <FeedbackSessionBody onClose={() => onOpenChange(false)} />
          ) : null}
        </PopoverContent>
      </Popover>
    );
  },
);
Feedback.displayName = 'Feedback';
