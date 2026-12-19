import { Trans } from '@lingui/react/macro';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FLOATING_OVERLAY_SURFACE_CLASS_NAME } from '@/components/common/FloatingOverlaySurface';
import { CopyButton } from '../CopyButton';
import {
  TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME,
  TEXT_SELECTION_POPOVER_ICON_ACTION_CLASS_NAME,
} from './TextSelectionPopoverStyles';

interface TextSelectionPopoverUIProps {
  isOpen: boolean;
  floatingStyles: React.CSSProperties;
  popoverRef: (node: HTMLDivElement | null) => void;
  shortcutText: string;
  onAddToChat: () => void;
  onAddToNewTask: () => void;
  onCopy: () => void;
  onClose: () => void;
  hideCreateNewTask?: boolean;
}

export function TextSelectionPopoverUI({
  isOpen,
  floatingStyles,
  popoverRef,
  shortcutText,
  onAddToChat,
  onAddToNewTask,
  onCopy,
  onClose,
  hideCreateNewTask = false,
}: TextSelectionPopoverUIProps) {
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;
  const handleCopy = () => {
    onCopy();
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 1500);
  };

  return createPortal(
    <div ref={popoverRef} className='z-30' style={{ ...floatingStyles }}>
      <div
        className={`${FLOATING_OVERLAY_SURFACE_CLASS_NAME} flex items-center gap-1 p-1 backdrop-blur-[15px]`}
      >
        <button
          type='button'
          data-testid='text-selection-add-to-chat'
          className={TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME}
          onClick={onAddToChat}
        >
          <span className='text-black-clear-85-v2'>
            <Trans>Add to Chat</Trans>
          </span>
          <span className='text-black-clear-45-v2 ml-[2px] text-[11px]'>{shortcutText}</span>
        </button>

        <div className='w-px h-3 bg-black-clear-10-v2' />

        {!hideCreateNewTask && (
          <>
            <button
              type='button'
              className={TEXT_SELECTION_POPOVER_ACTION_CLASS_NAME}
              onClick={onAddToNewTask}
            >
              <span className='text-black-clear-85-v2'>
                <Trans>Add to New Task</Trans>
              </span>
            </button>

            <div className='w-px h-3 bg-black-clear-10-v2' />
          </>
        )}

        <CopyButton
          size='sm'
          className={TEXT_SELECTION_POPOVER_ICON_ACTION_CLASS_NAME}
          onCopy={handleCopy}
        />
      </div>
    </div>,
    document.body,
  );
}
