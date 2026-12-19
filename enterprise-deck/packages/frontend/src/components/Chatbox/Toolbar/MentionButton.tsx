import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { IncreaseIcon } from '@verdent/design/icons';
import { cn, Tooltip } from '@verdent/design/v2';
import { observer } from 'mobx-react-lite';

import { bottomSheetService } from '@/components/BottomSheet/bottomSheetService';
import { viewportStore } from '@/utils/viewport';

import { MentionPopover, type MentionPopoverRef } from '../../RichTextEditor/MentionCommand/MentionPopover';
import type { ChatboxController } from '../ChatboxController';

interface MentionButtonProps {
  controller: ChatboxController;
  tooltipPlacement?: 'top' | 'bottom';
  className?: string;
  iconSize?: number;
}

export const MentionButton: React.FC<MentionButtonProps> = observer(({
  controller,
  tooltipPlacement = 'top',
  className,
  iconSize = 14,
}) => {
  useLingui();

  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<MentionPopoverRef>(null);

  const editor = controller.editor;
  const context = controller.mentionContext;

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  const openMobileSheet = useCallback(() => {
    if (!editor) return;
    const sheet = bottomSheetService.show({
      title: t`Select an option`,
      content: (
        <MentionPopover
          ref={popoverRef}
          source='plus'
          containerVariant='plain'
          onClose={() => sheet.close()}
          context={context}
          editor={editor}
          query=''
          clientRect={() => null}
        />
      ),
    });
  }, [context, editor]);

  const handleToggle = useCallback(() => {
    if (viewportStore.isMobile) {
      openMobileSheet();
      return;
    }
    setIsOpen(prev => !prev);
  }, [openMobileSheet]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const handled = popoverRef.current?.onKeyDown({ event: e });
      if (handled) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const getClientRect = useCallback(() => {
    if (!triggerRef.current) return null;
    return triggerRef.current.getBoundingClientRect();
  }, []);

  return (
    <>
      <Tooltip
        content={t`Add context or files`}
        placement={tooltipPlacement}
        closeDelay={0}
        classNames={{ base: '!z-[100003]' }}
        style={{ zIndex: 100003 }}
      >
        <div
          ref={triggerRef}
          role='button'
          aria-label={t`Add`}
          data-onboarding-id='workbench-add-context'
          className={cn(
            'flex items-center justify-center size-5 rounded-[4px] cursor-pointer',
            'text-black-clear-65-v2 hover:bg-black-clear-4-v2',
            className,
          )}
          onClick={handleToggle}
        >
          <IncreaseIcon size={iconSize} />
        </div>
      </Tooltip>
      {isOpen &&
        createPortal(
          <MentionPopover
            ref={popoverRef}
            source='plus'
            onClose={handleClose}
            context={context}
            editor={editor}
            query=''
            clientRect={getClientRect}
          />,
          document.body,
        )}
    </>
  );
});
