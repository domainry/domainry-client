import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';

export function KnowledgeChildrenButton({
  onOpen,
  onTipOpenChange,
}: {
  onOpen: () => void;
  onTipOpenChange: (open: boolean) => void;
}) {
  useLingui();
  const label = t`Browse subfolders`;
  const [tipOpen, setTipOpen] = useState(false);
  const changeTipOpen = (open: boolean) => {
    setTipOpen(open);
    onTipOpenChange(open);
  };

  return (
    <Tooltip
      content={label}
      placement='top'
      classNames={{ base: '!z-[100004]' }}
      style={{ zIndex: 100004 }}
      isOpen={tipOpen}
      onOpenChange={changeTipOpen}
      isKeyboardDismissDisabled
      disableAnimation
    >
      <button
        type='button'
        aria-label={label}
        className='flex h-6 w-7 cursor-pointer items-center justify-center rounded text-black-clear-65-v2 hover:bg-black-clear-6-v2 hover:text-black-clear-85-v2 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-black-clear-35-v2'
        onFocus={() => changeTipOpen(true)}
        onBlur={() => changeTipOpen(false)}
        onMouseDown={event => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={event => {
          event.stopPropagation();
          changeTipOpen(false);
          onOpen();
        }}
      >
        <ChevronRight size={14} aria-hidden='true' />
      </button>
    </Tooltip>
  );
}
