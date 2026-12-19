import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@verdent/design';
import {
  ArchiveIcon,
  ChannelsIcon,
  DeleteIcon,
  PinIconOutline,
  SetUpFloatIcon,
  UnpinIcon,
} from '@verdent/design/icons';
import { CHANNEL_SETUP_META, type ConfigurableChannelType } from '../../HomePage/channelSetupMeta';
import { observer } from 'mobx-react-lite';
import { ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SessionModel } from '../../../models/SessionModel';
import { logSidebarClick } from './logSidebar';

export interface DropdownPosition {
  x: number;
  y: number;
}

export interface ManagerSessionDropdownProps {
  session?: SessionModel;
  context?: 'manager' | 'im-channel';
  onRename?: () => void;
  onDelete?: () => void;
  onArchive?: () => void;
  onLinkIM?: (channelType: ConfigurableChannelType) => void;
  linkedIMTypes?: ConfigurableChannelType[];
  onTogglePin?: () => void;
  isPinned?: boolean;
  isLastSession?: boolean;
  isArchiveDisabled?: boolean;
  /** External control for open state */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Position for the dropdown anchor (x, y in viewport coordinates) */
  position?: DropdownPosition;
}

export const ManagerSessionDropdown = observer(function ManagerSessionDropdown({
  session,
  context = 'manager',
  onRename,
  onDelete,
  onArchive,
  onLinkIM,
  linkedIMTypes = [],
  onTogglePin,
  isPinned,
  isLastSession,
  isArchiveDisabled = false,
  isOpen: externalIsOpen,
  onOpenChange: externalOnOpenChange,
  position,
}: ManagerSessionDropdownProps) {
  useLingui();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [isLinkIMOpen, setIsLinkIMOpen] = useState(false);
  const openChangeTaskRef = useRef<number | null>(null);

  const isControlled = externalIsOpen !== undefined;
  const isOpen = isControlled ? externalIsOpen : internalIsOpen;

  useEffect(() => {
    return () => {
      if (openChangeTaskRef.current !== null) {
        window.clearTimeout(openChangeTaskRef.current);
      }
    };
  }, []);

  const setIsOpen = useCallback(
    (open: boolean) => {
      if (open === isOpen) return;
      if (isControlled) {
        if (openChangeTaskRef.current !== null) {
          window.clearTimeout(openChangeTaskRef.current);
        }
        openChangeTaskRef.current = window.setTimeout(() => {
          openChangeTaskRef.current = null;
          externalOnOpenChange?.(open);
        }, 0);
      } else {
        setInternalIsOpen(open);
      }
    },
    [isControlled, isOpen, externalOnOpenChange],
  );

  const handlePinClick = useCallback(() => {
    logSidebarClick({
      target:
        context === 'manager'
          ? isPinned
            ? 'manager_unpin'
            : 'manager_pin'
          : isPinned
            ? 'im_channel_unpin'
            : 'im_channel_pin',
    });
    onTogglePin?.();
    setIsOpen(false);
  }, [context, onTogglePin, isPinned, setIsOpen]);

  const handleRenameClick = useCallback(() => {
    onRename?.();
    setIsOpen(false);
  }, [onRename, setIsOpen]);

  const handleLinkIMClick = useCallback(
    (channelType: ConfigurableChannelType) => {
      onLinkIM?.(channelType);
      setIsOpen(false);
      setIsLinkIMOpen(false);
    },
    [onLinkIM, setIsOpen],
  );

  const handleArchiveClick = useCallback(() => {
    if (isArchiveDisabled) return;
    logSidebarClick({ target: 'manager_archive' });
    onArchive?.();
    setIsOpen(false);
  }, [isArchiveDisabled, onArchive, setIsOpen]);

  const handleDeleteClick = useCallback(() => {
    if (context === 'manager') {
      logSidebarClick({ target: 'manager_delete' });
    }
    onDelete?.();
    setIsOpen(false);
  }, [context, onDelete, setIsOpen]);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setIsOpen(open);
      if (!open) setIsLinkIMOpen(false);
    },
    [setIsOpen],
  );

  const itemClass =
    'flex h-[30px] cursor-pointer items-center gap-1 rounded-[8px] px-[6px] py-[3px] text-[12px] leading-[18px] text-black-clear-85-v2 hover:bg-black-clear-4-v2';
  const deleteItem = onDelete ? (
    <div
      className={cn(
        itemClass,
        isLastSession && 'cursor-not-allowed opacity-40 hover:bg-transparent',
      )}
      aria-disabled={isLastSession || undefined}
      onClick={() => {
        if (isLastSession) return;
        handleDeleteClick();
      }}
    >
      <DeleteIcon size={14} className='shrink-0' />
      <span>{t`Delete`}</span>
    </div>
  ) : null;
  const archiveItem = onArchive ? (
    <div
      className={cn(
        itemClass,
        isArchiveDisabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
      )}
      aria-disabled={isArchiveDisabled || undefined}
      onClick={handleArchiveClick}
    >
      <ArchiveIcon size={14} className='shrink-0' />
      <span>{t`Archive`}</span>
    </div>
  ) : null;

  if (!isOpen) return null;

  return createPortal(
    <Popover placement='bottom-start' isOpen={isOpen} onOpenChange={handleOpenChange} offset={0}>
      <PopoverTrigger>
        <div
          className='fixed pointer-events-none'
          style={{
            width: 1,
            height: 1,
            left: position?.x ?? 0,
            top: position?.y ?? 0,
          }}
        />
      </PopoverTrigger>
      <PopoverContent className='rounded-[12px] border-0 bg-transparent p-0 shadow-none backdrop-blur-none'>
        <div
          className='flex min-w-[200px] flex-col gap-[6px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'
          onClick={e => e.stopPropagation()}
          onContextMenu={e => e.stopPropagation()}
        >
          <div className='flex flex-col gap-[2px]'>
            {/* Pin / Unpin */}
            {onTogglePin && (
              <div className={itemClass} onClick={handlePinClick}>
                <span className='sidebar-dropdown-icon-outline flex size-3.5 shrink-0 items-center justify-center'>
                  {isPinned ? <UnpinIcon size={14} /> : <PinIconOutline size={14} />}
                </span>
                <span>{isPinned ? t`Unpin` : t`Pin`}</span>
              </div>
            )}

            {/* Manager Configure */}
            {onRename && (
              <div className={itemClass} onClick={handleRenameClick}>
                <SetUpFloatIcon size={14} className='shrink-0' />
                <span>{t`Configure Manager`}</span>
              </div>
            )}

            {onLinkIM && (
              <div
                className='relative'
                onMouseEnter={() => setIsLinkIMOpen(true)}
                onMouseLeave={() => setIsLinkIMOpen(false)}
              >
                <div
                  className={cn(itemClass, isLinkIMOpen && 'bg-black-clear-4-v2')}
                  onClick={e => {
                    e.stopPropagation();
                    setIsLinkIMOpen(open => !open);
                  }}
                >
                  <ChannelsIcon size={14} className='shrink-0' />
                  <span className='flex-1'>{t`Link channel`}</span>
                  <ChevronRight size={14} className='text-clear-600 flex-none' />
                </div>
                {isLinkIMOpen && (
                  <div className='absolute left-full top-0 z-10 pl-[10px]'>
                    <div className='flex min-w-[200px] flex-col gap-[2px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'>
                      {(Object.keys(CHANNEL_SETUP_META) as ConfigurableChannelType[]).map(
                        channelType => {
                          const meta = CHANNEL_SETUP_META[channelType];
                          const Icon = meta.icon;
                          const disabled = linkedIMTypes.includes(channelType);
                          const channelItem = (
                            <div
                              className={cn(
                                itemClass,
                                disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
                              )}
                              aria-disabled={disabled || undefined}
                              onClick={() => {
                                if (disabled) return;
                                handleLinkIMClick(channelType);
                              }}
                            >
                              <Icon className='size-3.5 shrink-0' />
                              <span>{meta.label}</span>
                            </div>
                          );
                          return disabled ? (
                            <Tooltip
                              key={channelType}
                              content={t`This channel is already linked.`}
                              placement='right'
                              delay={300}
                            >
                              {channelItem}
                            </Tooltip>
                          ) : (
                            <div key={channelType}>{channelItem}</div>
                          );
                        },
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {(onRename || onTogglePin) && (onArchive || onDelete) && (
            <div className='border-t-[0.5px] border-black-clear-6-v2' />
          )}

          {(onArchive || onDelete) && (
            <div className='flex flex-col gap-[2px]'>
              {/* Archive */}
              {isArchiveDisabled && archiveItem ? (
                <Tooltip
                  content={t`This Manager has no content to archive.`}
                  placement='right'
                  delay={300}
                >
                  {archiveItem}
                </Tooltip>
              ) : (
                archiveItem
              )}

              {/* Delete */}
              {isLastSession && deleteItem ? (
                <Tooltip
                  content={t`You need at least one Manager.`}
                  placement='right'
                  delay={300}
                >
                  {deleteItem}
                </Tooltip>
              ) : (
                deleteItem
              )}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>,
    document.body,
  );
});
