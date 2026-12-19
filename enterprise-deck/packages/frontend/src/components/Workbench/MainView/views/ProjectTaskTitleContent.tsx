import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Tooltip } from '@verdent/design';
import { CodeIcon, MoreIcon } from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import clsx from 'clsx';
import { Sparkles } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { appController } from '../../../../models/AppController';
import type { ProjectModel } from '../../../../models/ProjectModel';
import type { SessionModel } from '../../../../models/SessionModel';
import { createTabContextFromProject } from '../../../../utils/createTabContext';
import { viewportStore } from '../../../../utils/viewport';
import { appViewModel } from '../../../AppViewModel';
import { GitDivergedModal } from '../../../Git/GitDivergedModal';
import { logEditorPanelClick } from '../../../MonacoDiffViewer/logEditorPanel';
import { GitControlButton } from '../../../NavigationBar/components/GitControlButton';
import { useGitData } from '../../../NavigationBar/hooks/useGitData';
import { ContextUsageIndicator } from '../../../ProjectPage/ContextUsageIndicator';
import { SidebarItemDropdown } from '../../../Sidebar/SidebarItemDropdown';
import { showArchiveSuccessMessage } from '../../../showArchiveSuccessMessage';
import { workbenchModel } from '../../WorkbenchModel';
import { ProjectRuntimeIcon } from './ProjectRuntimeIcon';
import { getProjectRuntimeLocation } from './projectTaskTitleContext';

interface Props {
  session: SessionModel | undefined;
  project: ProjectModel;
}

export const ProjectTaskTitleContent = observer(function ProjectTaskTitleContent({
  session,
  project,
}: Props) {
  useLingui();
  const layoutModel = project.activeSessionLayout;

  // Inline rename state
  const renameInputRef = useRef<HTMLInputElement>(null);
  const sessionNameRef = useRef(session?.name ?? '');
  sessionNameRef.current = session?.name ?? '';
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(session?.name ?? '');

  // Dropdown state
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Reset transient UI state when session changes
  const sessionId = session?.id;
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
    if (isEditing && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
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

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') renameInputRef.current?.blur();
    if (e.key === 'Escape') {
      setEditValue(sessionNameRef.current);
      setTimeout(() => renameInputRef.current?.blur(), 0);
    }
  }, []);

  const handleMoreClick = useCallback(() => {
    if (menuButtonRef.current) {
      const rect = menuButtonRef.current.getBoundingClientRect();
      setDropdownPosition({ x: rect.left, y: rect.bottom + 4 });
    }
    setIsDropdownOpen(prev => !prev);
  }, []);

  const handleOpenDiff = useCallback(() => {
    if (!session) return;
    logEditorPanelClick({ page: 'task_changes', target: 'open_in_editor' });
    const sessionName = session.name;
    const displayName = sessionName ? `${t`Task Changes:`} ${sessionName}` : t`Changes`;
    const context = createTabContextFromProject(project);
    layoutModel.openChangesInEditor(
      session.id,
      context,
      undefined,
      undefined,
      undefined,
      undefined,
      displayName,
    );
  }, [session, project, layoutModel]);

  const workspace = project.displayWorkspace;
  const showGitControls = !!workspace;
  const gitData = useGitData(showGitControls ? workspace : undefined, project);
  // Mobile drops the right-side task action row (branch/git/usage/diff/raw/vibe)
  // and the inline rename + More dropdown — all of those have BottomSheet/desktop
  // homes already. Keeps the title bar narrow enough for the trailing Publish.
  const isMobile = viewportStore.isMobile;

  // Load branch info & start watching when workspace changes
  useEffect(() => {
    workspace?.updateBranches();
    workspace?.startBranchWatching();
    return () => {
      workspace?.stopBranchWatching();
    };
  }, [workspace]);

  const projectRuntimeLocation = getProjectRuntimeLocation(project);
  const projectRuntimeLabel =
    t`Local`;

  return (
    <div className='flex flex-1 min-w-0 items-center justify-between gap-2 pl-3'>
      {/* Left: project runtime + session title + more menu */}
      <div
        className='flex min-w-0 items-center gap-1.5 flex-shrink'
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        {!isMobile && (
          <Tooltip content={projectRuntimeLabel} closeDelay={0} placement='top'>
            <span
              role='img'
              aria-label={projectRuntimeLabel}
              className='flex size-3.5 shrink-0 items-center justify-center'
            >
              <ProjectRuntimeIcon
                location={projectRuntimeLocation}
                className='size-3.5 text-black-clear-45-v2'
              />
            </span>
          </Tooltip>
        )}
        {!session ? (
          <span className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2 truncate'>
            {t`New task`}
          </span>
        ) : isEditing ? (
          <input
            ref={renameInputRef}
            type='text'
            value={editValue}
            onChange={e => setEditValue(e.target.value)}
            onBlur={handleRename}
            onKeyDown={handleKeyDown}
            onClick={e => e.stopPropagation()}
            className='flex-1 min-w-0 h-[22px] py-0 text-[14px] leading-[22px] font-semibold bg-transparent border border-black-clear-10-v2 rounded px-[3px] outline-none text-black-clear-85-v2'
          />
        ) : (
          <>
            <span
              className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2 truncate'
              onDoubleClick={() => !isMobile && setIsEditing(true)}
            >
              {session.name}
            </span>
            {!isMobile && (
              <IconButton
                ref={menuButtonRef}
                icon={<MoreIcon className='text-black-clear-45-v2' />}
                size='xs'
                onPress={handleMoreClick}
              />
            )}
          </>
        )}
      </div>

      {/* Right: branch selector + context usage + task changes (desktop only) */}
      {session && !isMobile && (
        <div
          className='flex items-center gap-1 shrink-0'
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {showGitControls && workspace && (
            <GitControlButton
              workspace={workspace}
              gitData={gitData}
              onRefreshGitData={gitData.refreshGitData}
            />
          )}
          <ContextUsageIndicator
            usage={session.lastUsage}
            contextLimitOverride={session.chatboxData.modelRequestOptions?.selectedContextWindowTokens}
          />
          {appController.featureFlags?.rawTab && (
            <IconButton
              icon={<CodeIcon />}
              size={32}
              isSelected={layoutModel.detailPanelActiveTab === 'raw'}
              aria-pressed={layoutModel.detailPanelActiveTab === 'raw'}
              tooltip={t`Raw`}
              placement='top'
              className={clsx(
                'ml-0.5 shrink-0',
                layoutModel.detailPanelActiveTab === 'raw'
                  ? 'text-black-clear-100-v2'
                  : 'text-black-clear-65-v2 data-[hover=true]:text-black-clear-85-v2',
              )}
              onClick={() => {
                if (!workbenchModel.isDetailOpen) {
                  workbenchModel.toggleDetail();
                }
                layoutModel.openPanelByType('detailPanel');
                layoutModel.setDetailPanelActiveTab('editor');
                layoutModel.toggleDetailPanelActiveByType('raw');
              }}
            />
          )}
          {appController.featureFlags?.vibeTab && (
            <Tooltip content={t`Vibe`} closeDelay={0} placement='top'>
              <button
                type='button'
                className={clsx(
                  'flex size-8 flex-shrink-0 items-center justify-center rounded-[8px] hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2',
                  layoutModel.detailPanelActiveTab === 'vibe'
                    ? 'bg-black-clear-4-v2 text-black-clear-85-v2'
                    : 'text-black-clear-65-v2',
                )}
                onClick={() => {
                  if (!workbenchModel.isDetailOpen) {
                    workbenchModel.toggleDetail();
                  }
                  layoutModel.toggleDetailPanelActiveByType('vibe');
                }}
              >
                <Sparkles size={16} />
              </button>
            </Tooltip>
          )}
        </div>
      )}

      {/* Dropdown menu */}
      {session && !isMobile && (
        <SidebarItemDropdown
          session={session}
          project={project}
          onRename={() => setIsEditing(true)}
          onArchive={() => {
            void project
              .archiveSession(session.id)
              .then(() => showArchiveSuccessMessage('task'))
              .catch(error => appViewModel.showErrorToast(t`Failed to archive task`, error));
          }}
          onDelete={() => project.deleteSession(session.id)}
          isOpen={isDropdownOpen}
          onOpenChange={setIsDropdownOpen}
          position={dropdownPosition}
        />
      )}

      {workspace && (
        <GitDivergedModal
          isOpen={workspace.multiRepoModel.activeGitModel.showDivergedModal}
          onClose={() =>
            workspace.multiRepoModel.activeGitModel.setShowDivergedModal(false)
          }
          gitModel={workspace.multiRepoModel.activeGitModel}
        />
      )}
    </div>
  );
});
