import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design';
import { DiffIcon, ForkIcon, MoreIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import clsx from 'clsx';
import { Code, Sparkles, X } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import type { ProjectModel } from '../../models/ProjectModel';
import type { DetailViewTab } from '../../models/SessionLayoutModel';
import type { SessionModel } from '../../models/SessionModel';
import { appViewModel } from '../AppViewModel';
import { SessionTagBadge } from '../Sidebar/SessionTagBadge';
import { SidebarItemDropdown } from '../Sidebar/SidebarItemDropdown';
import { showArchiveSuccessMessage } from '../showArchiveSuccessMessage';
import { ContextUsageIndicator } from './ContextUsageIndicator';
import { ForkTooltip } from './ForkTooltip';

interface SessionHeaderProps {
  session?: SessionModel;
  project: ProjectModel;
  projectName?: string;
  enableCloseChatArea?: boolean;
  onClose?: () => void;
  onTabChange: (tab: DetailViewTab) => void;
  activeTab: DetailViewTab;
  onOpenDiff?: () => void;
  dragHandleProps?: Record<string, unknown>;
  className?: string;
  hideMore?: boolean;
}

export const SessionHeader: React.FC<SessionHeaderProps> = observer(
  ({
    session,
    project,
    projectName,
    enableCloseChatArea,
    onClose,
    onTabChange,
    activeTab,
    onOpenDiff,
    dragHandleProps,
    className,
    hideMore,
  }) => {
    useLingui();
    const fullHeaderDrag = appController.featureFlags?.fullHeaderDrag;

    const currentWorkspaceId = project.activeWorkspace?.id;
    const isManagerSession = session?.chatboxData.mode === 'manager';

    // Inline rename state
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState(session?.name ?? '');
    const inputRef = useRef<HTMLInputElement>(null);

    // Dropdown state
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [dropdownPosition, setDropdownPosition] = useState<{ x: number; y: number }>({
      x: 0,
      y: 0,
    });
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    // Reset transient UI state when session changes
    const sessionId = session?.id;
    // biome-ignore lint/correctness/useExhaustiveDependencies: reset UI state on session switch only
    useEffect(() => {
      setIsEditing(false);
      setIsDropdownOpen(false);
      setEditValue(session?.name ?? '');
    }, [sessionId]);

    // Sync editValue when session name changes externally
    useEffect(() => {
      setEditValue(session?.name ?? '');
    }, [session?.name]);

    // Focus input when entering edit mode
    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, [isEditing]);

    const handleRename = useCallback(() => {
      const trimmedValue = editValue.trim();
      if (trimmedValue && trimmedValue !== session?.name) {
        session?.updateName(trimmedValue);
      }
      setIsEditing(false);
      setEditValue(session?.name ?? '');
    }, [editValue, session]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
          handleRename();
        } else if (e.key === 'Escape') {
          setIsEditing(false);
          setEditValue(session?.name ?? '');
        }
      },
      [handleRename, session?.name],
    );

    const handleStartRename = useCallback(() => {
      setIsEditing(true);
    }, []);

    const handleDelete = useCallback(() => {
      if (session) {
        project.deleteSession(session.id);
      }
    }, [session, project]);

    const handleArchive = useCallback(() => {
      if (!session) return;
      void project
        .archiveSession(session.id)
        .then(() => showArchiveSuccessMessage('task'))
        .catch(error => appViewModel.showErrorToast(t`Failed to archive task`, error));
    }, [session, project]);

    const handleMoreClick = useCallback(() => {
      if (menuButtonRef.current) {
        const rect = menuButtonRef.current.getBoundingClientRect();
        setDropdownPosition({ x: rect.left, y: rect.bottom + 4 });
      }
      setIsDropdownOpen(prev => !prev);
    }, []);

    return (
      <div
        className={clsx(
          `px-3 py-1.5 flex-shrink-0 relative z-10`,
          fullHeaderDrag && 'cursor-grab active:cursor-grabbing',
          className,
        )}
        style={{ containerType: 'inline-size' }}
        {...(fullHeaderDrag ? dragHandleProps : {})}
      >
        <div className='flex justify-between gap-1 items-center'>
          {!session ? (
            // Project Title Section
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-1'>
                <h2 className='text-[13px] font-semibold leading-[22px] truncate'>{t`New task`}</h2>
              </div>
            </div>
          ) : (
            // Session Title Section
            <div className='flex-1 min-w-0'>
              <div className='flex items-center gap-[6px] mr-[24px] overflow-hidden'>
                {isEditing ? (
                  <input
                    ref={inputRef}
                    type='text'
                    value={editValue}
                    onChange={e => setEditValue(e.target.value)}
                    onBlur={handleRename}
                    onKeyDown={handleKeyDown}
                    onClick={e => e.stopPropagation()}
                    className='flex-1 min-w-0 h-[22px] py-0 text-[13px] leading-[22px] font-semibold bg-transparent border border-clear-300 rounded px-[3px] outline-none'
                  />
                ) : (
                  <h2 className='text-[13px] font-semibold leading-[22px] truncate'>
                    {session.name}
                  </h2>
                )}
                {projectName && (
                  <span className='text-[13px] leading-[22px] text-clear-500 truncate shrink-0'>
                    {projectName}
                  </span>
                )}
                {!isManagerSession && session.parentSessionId && currentWorkspaceId && (
                  <Tooltip
                    placement='bottom'
                    closeDelay={500}
                    delay={200}
                    content={
                      <ForkTooltip
                        originSessionId={session.parentSessionId}
                        originWorkspaceId={session.forkSourceWorkspaceId}
                        currentWorkspaceId={currentWorkspaceId}
                        project={project}
                      />
                    }
                  >
                    <div className='flex items-center justify-center p-0.5 rounded hover:bg-clear-100 text-clear-600'>
                      <ForkIcon className='w-3 h-3' />
                    </div>
                  </Tooltip>
                )}
                <SessionTagBadge session={session} project={project} />
                {!hideMore && (
                  <IconButton
                    ref={menuButtonRef}
                    icon={<MoreIcon className='text-clear-600' />}
                    className='p-0 w-[20px] h-[20px] flex-shrink-0'
                    size='xs'
                    onPress={handleMoreClick}
                  />
                )}
              </div>
            </div>
          )}

          {/* Quick action buttons for session tabs - only show when session exists */}
          {session && onTabChange && (
            <div className='flex items-center gap-1'>
              {/* Context Usage Indicator */}
              <ContextUsageIndicator
                usage={session.lastUsage}
                contextLimitOverride={session.chatboxData.modelRequestOptions?.selectedContextWindowTokens}
              />

              {/* Diff button - open changes editor for entire conversation */}
              {onOpenDiff && (
                <Tooltip content={t`View all changes in this task`} closeDelay={0} placement='top'>
                  <button
                    type='button'
                    className='h-[24px] inline-flex items-center gap-1.5 px-1.5 py-[2px] text-[13px] rounded-[4px] cursor-pointer text-clear-600 hover:text-clear-800 hover:bg-clear-100'
                    onClick={e => {
                      e.stopPropagation();
                      onOpenDiff();
                    }}
                  >
                    <DiffIcon className='w-3.5 h-3.5' />
                    <span className='session-header-diff-label'>{t`Task Changes`}</span>
                  </button>
                </Tooltip>
              )}
              {/* Raw button - only show when gray flag is enabled */}
              {appController.featureFlags?.rawTab && (
                <Tooltip
                  content={projectName ? t`Open project` : t`Raw`}
                  closeDelay={0}
                  placement='top'
                >
                  <button
                    type='button'
                    className={clsx(
                      'rounded hover:bg-clear-100 hover:text-clear-900 p-0.5 flex-shrink-0',
                      activeTab === 'raw' ? 'bg-clear-200 text-clear-700' : 'text-clear-600',
                    )}
                    onClick={e => {
                      e.stopPropagation();
                      onTabChange('raw');
                    }}
                  >
                    <Code size={14} />
                  </button>
                </Tooltip>
              )}
              {/* Vibe button - only show when vibeTab flag is enabled */}
              {appController.featureFlags?.vibeTab && (
                <Tooltip content={t`Vibe`} closeDelay={0} placement='top'>
                  <button
                    type='button'
                    className={clsx(
                      'rounded hover:bg-clear-100 hover:text-clear-900 p-0.5 flex-shrink-0',
                      activeTab === 'vibe' ? 'bg-clear-200 text-clear-700' : 'text-clear-600',
                    )}
                    onClick={e => {
                      e.stopPropagation();
                      onTabChange('vibe');
                    }}
                  >
                    <Sparkles size={14} />
                  </button>
                </Tooltip>
              )}
            </div>
          )}

          {/* Close button */}
          {enableCloseChatArea && onClose && (
            <button
              type='button'
              className='rounded hover:bg-clear-100 hover:text-clear-900 p-0.5 flex-shrink-0 text-clear-600'
              onClick={e => {
                e.stopPropagation();
                onClose();
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Dropdown Menu (rendered via portal) */}
        {session && (
          <SidebarItemDropdown
            session={session}
            project={project}
            onRename={handleStartRename}
            onArchive={handleArchive}
            onDelete={handleDelete}
            isOpen={isDropdownOpen}
            onOpenChange={setIsDropdownOpen}
            position={dropdownPosition}
          />
        )}
      </div>
    );
  },
);
