import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Popover, PopoverContent, PopoverTrigger } from '@verdent/design';
import {
  ArchiveIcon,
  DeleteIcon,
  EditPlanWindowIcon,
  PinIconOutline,
  UnpinIcon,
  UnreadMessagesIcon,
} from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectModel } from '../../models/ProjectModel';
import type { SessionModel } from '../../models/SessionModel';
import { logTaskMenuClick, logTaskMenuDisplay } from './logSidebar';
import { MenuItem } from './MenuItem';

export interface DropdownPosition {
  x: number;
  y: number;
}

export interface SidebarItemDropdownProps {
  session: SessionModel;
  project: ProjectModel;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
  /** External control for open state */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Position for the dropdown anchor (x, y in viewport coordinates) */
  position?: DropdownPosition;
}

export const SidebarItemDropdown = observer(
  ({
    session,
    project,
    onRename,
    onArchive,
    onDelete,
    isOpen: externalIsOpen,
    onOpenChange: externalOnOpenChange,
    position,
  }: SidebarItemDropdownProps) => {
    useLingui();
    const [internalIsOpen, setInternalIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Use external control if provided, otherwise use internal state
    const isControlled = externalIsOpen !== undefined;
    const isOpen = isControlled ? externalIsOpen : internalIsOpen;
    const setIsOpen = useCallback(
      (open: boolean) => {
        if (isControlled) {
          externalOnOpenChange?.(open);
        } else {
          setInternalIsOpen(open);
        }
      },
      [isControlled, externalOnOpenChange],
    );

    const handlePinClick = useCallback(() => {
      logTaskMenuClick('pin', session, project);
      session.setPinState(!session.pinned);
      setIsOpen(false);
    }, [session, project, setIsOpen]);

    const handleMarkReadClick = useCallback(() => {
      logTaskMenuClick(session.unread ? 'mark_as_read' : 'mark_as_unread', session, project);
      if (session.unread) {
        session.markAsRead({ manual: true });
      } else {
        session.markAsUnread();
      }
      setIsOpen(false);
    }, [session, project, setIsOpen]);

    const handleRenameClick = useCallback(() => {
      logTaskMenuClick('rename', session, project);
      onRename();
      setIsOpen(false);
    }, [session, project, onRename, setIsOpen]);

    const handleArchiveClick = useCallback(() => {
      logTaskMenuClick('archive', session, project);
      onArchive();
      setIsOpen(false);
    }, [session, project, onArchive, setIsOpen]);

    const handleDeleteClick = useCallback(() => {
      logTaskMenuClick('delete', session, project);
      onDelete();
      setIsOpen(false);
    }, [session, project, onDelete, setIsOpen]);

    const handleOpenChange = useCallback(
      (open: boolean) => {
        setIsOpen(open);
        if (open) {
          logTaskMenuDisplay(session, project);
        }
      },
      [setIsOpen, session, project],
    );

    return createPortal(
      <Popover
        placement='bottom-start'
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
        offset={0}
      >
        <PopoverTrigger>
          {/* Virtual anchor element positioned at the specified coordinates */}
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
            ref={menuRef}
            className='flex min-w-[200px] flex-col gap-[6px] rounded-[12px] border-[0.5px] border-black-clear-10-v2 bg-background-deck-overlay-modal-v2 p-[6px] shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)] backdrop-blur-[15px]'
            onClick={e => e.stopPropagation()}
            onContextMenu={e => e.stopPropagation()}
          >
            <div className='flex flex-col gap-[2px]'>
              {/* Pin */}
              <MenuItem
                className='h-[30px] gap-1 rounded-[8px] px-[6px] py-[3px] hover:bg-black-clear-4-v2'
                icon={
                  <span className='sidebar-dropdown-icon-outline flex size-3.5 items-center justify-center'>
                    {session.pinned ? (
                      <UnpinIcon size={14} />
                    ) : (
                      <PinIconOutline size={14} />
                    )}
                  </span>
                }
                label={session.pinned ? t`Unpin` : t`Pin`}
                onClick={handlePinClick}
              />

              {/* Mark as Read/Unread */}
              <MenuItem
                className='h-[30px] gap-1 rounded-[8px] px-[6px] py-[3px] hover:bg-black-clear-4-v2'
                icon={<UnreadMessagesIcon size={14} />}
                label={session.unread ? t`Mark as Read` : t`Mark as Unread`}
                onClick={handleMarkReadClick}
              />
            </div>

            <div className='border-t-[0.5px] border-black-clear-6-v2' />

            <div className='flex flex-col gap-[2px]'>
              {/* Rename */}
              <MenuItem
                className='h-[30px] gap-1 rounded-[8px] px-[6px] py-[3px] hover:bg-black-clear-4-v2'
                icon={<EditPlanWindowIcon size={14} />}
                label={t`Rename`}
                onClick={handleRenameClick}
              />

              {/* Archive */}
              <MenuItem
                className='h-[30px] gap-1 rounded-[8px] px-[6px] py-[3px] hover:bg-black-clear-4-v2'
                icon={<ArchiveIcon size={14} />}
                label={t`Archive`}
                onClick={handleArchiveClick}
              />

              {/* Delete */}
              <MenuItem
                className='h-[30px] gap-1 rounded-[8px] px-[6px] py-[3px] hover:bg-black-clear-4-v2'
                icon={<DeleteIcon size={14} />}
                label={t`Delete`}
                onClick={handleDeleteClick}
              />
            </div>
          </div>
        </PopoverContent>
      </Popover>,
      document.body,
    );
  },
);
