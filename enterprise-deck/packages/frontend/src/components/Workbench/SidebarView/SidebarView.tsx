/** Sidebar shell with project deletion confirmation modal. */
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Popover, PopoverTrigger } from '@verdent/design';
import {
  ArrowDownAIcon,
  DeleteIcon,
  Folder2Icon,
  MoreIcon,
  NewtaskIcon,
  PinIconOutline,
  SetUpIcon,
  UnpinIcon,
} from '@verdent/design/icons';
import { Button, Modal, Tooltip } from '@verdent/design/v2';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { appController } from '../../../models/AppController';
import { ipcService } from '../../../services/IPCService';
import { isMac, isWindows } from '../../../utils/platform';
import { appViewModel } from '../../AppViewModel';
import { MenuDivider, MenuItem, MenuPopoverContent } from '../../common/PopoverMenu';
import { ProjectListIcon } from '../../common/ProjectListIcon';
import { showLocalProjectDeleteConfirmation } from '../../ProjectDeletion/showLocalProjectDeleteConfirmation';
import { ProjectSettingsModal } from '../../ProjectPage/ProjectSettingsModal';
import { showArchiveSuccessMessage } from '../../showArchiveSuccessMessage';
import { handleWorkspaceDelete } from '../../Workspace/showWorkspaceContextMenu';
import { NewManagerMenu } from '../NewManagerMenu';
import { SidebarControls, WorkbenchSearchButton } from '../SidebarControls';
import type { WorkbenchModel } from '../WorkbenchModel';
import { CapabilitiesSection } from './CapabilitiesSection';
import { logSidebarClick, logSidebarDisplay } from './logSidebar';
import { ManagerSection } from './ManagerSection';
import { ProjectsSection, type StickyProjectInfo } from './ProjectsSection';
import { SidebarFooter } from './SidebarFooter';

interface SidebarViewProps {
  model: WorkbenchModel;
}

type SidebarDeleteGroup = StickyProjectInfo['group'];

const StickyGroupHeader = observer(function StickyGroupHeader({
  stickyInfo,
  model,
  onDeleteWorkspace,
  onDeleteProject,
}: {
  stickyInfo: StickyProjectInfo;
  model: WorkbenchModel;
  onDeleteWorkspace: (group: SidebarDeleteGroup) => Promise<void>;
  onDeleteProject: (group: SidebarDeleteGroup) => void;
}) {
  useLingui();
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const { group, collapsed, onToggleCollapsed } = stickyInfo;

  return (
    <>
      <Tooltip
        content={
          <div className='flex flex-col gap-0.5 text-black-clear-65-v2 p-[4px]'>
            <span>{group.displayName}</span>
            <div className='flex items-start gap-1'>
              <Folder2Icon className='size-3 mt-0.5 shrink-0 text-black-clear-45-v2' />
              <span>{group.workspace.path}</span>
            </div>
          </div>
        }
        placement='right'
        triggerClassName='flex'
        classNames={{ base: 'max-w-[212px] whitespace-normal break-all' }}
      >
        <div className='group/header flex w-full items-center gap-2 rounded-lg p-1.5 pt-[0px]'>
          <ProjectListIcon
            sourceKind={group.project.sourceKind}
            projectType={group.project.type}
            workspaceType={group.workspace.type}
            className='group-hover/header:text-black-clear-65-v2'
          />
          <div
            className='flex flex-1 min-w-0 cursor-pointer items-center gap-1'
            onClick={onToggleCollapsed}
          >
            <span className='min-w-0 truncate text-[14px] leading-[22px] text-black-clear-55-v2 group-hover/header:text-black-clear-65-v2'>
              {stickyInfo.workspaceName
                ? `${stickyInfo.name} · ${stickyInfo.workspaceName}`
                : stickyInfo.name}
            </span>
            <ArrowDownAIcon
              className={`hidden size-4 shrink-0 text-black-clear-45-v2 transition-transform group-hover/header:block ${collapsed ? '-rotate-90' : ''}`}
            />
          </div>
          <div
            className={`shrink-0 items-center gap-0.5 ${menuOpen ? 'flex' : 'hidden group-hover/header:flex'}`}
          >
            <Popover
              placement='bottom-start'
              offset={4}
              triggerScaleOnOpen={false}
              isOpen={menuOpen}
              onOpenChange={setMenuOpen}
            >
              <PopoverTrigger>
                <div className='flex size-[16px] cursor-pointer items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:text-black-clear-85-v2'>
                  <Tooltip content={t`More`} placement='top'>
                    <MoreIcon className='size-4' />
                  </Tooltip>
                </div>
              </PopoverTrigger>
              <MenuPopoverContent className='min-w-[200px]'>
                <MenuItem
                  icon={
                    stickyInfo.projectPinned ? (
                      <UnpinIcon className='size-3.5 shrink-0' />
                    ) : (
                      <PinIconOutline className='size-3.5 shrink-0' />
                    )
                  }
                  label={stickyInfo.projectPinned ? t`Unpin` : t`Pin`}
                  onClick={() => {
                    logSidebarClick({
                      target: stickyInfo.projectPinned ? 'project_unpin' : 'project_pin',
                    });
                    stickyInfo.onProjectPinnedChange(!stickyInfo.projectPinned);
                    setMenuOpen(false);
                  }}
                />
                {stickyInfo.type !== 'cloud' && group.project.type !== 'remote' && (
                  <MenuItem
                    icon={<Folder2Icon className='size-3.5 shrink-0' />}
                    label={isMac() ? t`Open in Finder` : t`Open in File Explorer`}
                    onClick={() => {
                      logSidebarClick({ target: 'open_in_finder' });
                      ipcService.fileExplorer.revealInFinder(group.workspace.path);
                      setMenuOpen(false);
                    }}
                  />
                )}
                <MenuItem
                  icon={<SetUpIcon className='size-3.5 shrink-0' />}
                  label={t`Project setting`}
                  onClick={() => {
                    logSidebarClick({ target: 'project_settings' });
                    setMenuOpen(false);
                    setProjectSettingsOpen(true);
                  }}
                />
                <MenuDivider />
                <MenuItem
                  icon={<DeleteIcon className='size-3.5 shrink-0' />}
                  label={t`Delete`}
                  onClick={async () => {
                    setMenuOpen(false);
                    if (stickyInfo.type === 'cloud') {
                      logSidebarClick({ target: 'project_delete_all' });
                      onDeleteProject(group);
                      return;
                    }
                    logSidebarClick({ target: 'workspace_delete' });
                    await onDeleteWorkspace(group);
                  }}
                />
              </MenuPopoverContent>
            </Popover>
            <Tooltip content={t`New task`} placement='top'>
              <div
                className='flex size-[16px] cursor-pointer items-center justify-center rounded-[4px] text-black-clear-45-v2 hover:text-black-clear-85-v2'
                onClick={() => {
                  model.openMain('new-task', {
                    projectId: group.project.id,
                    workspaceId: group.workspace.id,
                    projectSource: group.project.sourceKind,
                  });
                }}
              >
                <NewtaskIcon className='size-4' />
              </div>
            </Tooltip>
          </div>
        </div>
      </Tooltip>
      {projectSettingsOpen && (
        <ProjectSettingsModal
          project={group.project}
          workspace={group.workspace}
          isOpen={projectSettingsOpen}
          onClose={() => setProjectSettingsOpen(false)}
        />
      )}
    </>
  );
});

export const SidebarView = observer(function SidebarView({ model }: SidebarViewProps) {
  const [stickyInfo, setStickyInfo] = useState<StickyProjectInfo | null>(null);
  const [archiveConfirmGroup, setArchiveConfirmGroup] = useState<SidebarDeleteGroup | null>(null);
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);
  const [sidebarScrolled, setSidebarScrolled] = useState(false);
  const [sidebarCanScrollDown, setSidebarCanScrollDown] = useState(false);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);
  const sidebarContentRef = useRef<HTMLDivElement>(null);
  const activeCatalog = model.sidebarCatalog;
  const stickyProjectInfo = activeCatalog === 'projects' ? stickyInfo : null;
  const updateSidebarScrollState = useCallback(() => {
    const element = sidebarScrollRef.current;
    if (!element) return;
    setSidebarScrolled(element.scrollTop > 0);
    setSidebarCanScrollDown(element.scrollTop + element.clientHeight < element.scrollHeight - 1);
  }, []);

  useEffect(() => {
    const scrollElement = sidebarScrollRef.current;
    const contentElement = sidebarContentRef.current;
    if (!scrollElement || !contentElement) return;

    updateSidebarScrollState();
    if (typeof ResizeObserver === 'undefined') return;
    const resizeObserver = new ResizeObserver(updateSidebarScrollState);
    resizeObserver.observe(scrollElement);
    resizeObserver.observe(contentElement);
    return () => resizeObserver.disconnect();
  }, [updateSidebarScrollState]);

  const topMaskStops = sidebarScrolled
    ? stickyProjectInfo
      ? 'transparent 0, transparent 46px, black 62px'
      : 'transparent 0, black 24px'
    : 'black 0';
  const bottomMaskStops = sidebarCanScrollDown
    ? 'black calc(100% - 24px), transparent 100%'
    : 'black 100%';
  const sidebarMaskImage = `linear-gradient(to bottom, ${topMaskStops}, ${bottomMaskStops})`;

  useEffect(() => {
    const dispose = reaction(
      () => model.isSidebarEffectivelyVisible,
      visible => {
        if (visible) {
          logSidebarDisplay();
        }
      },
    );
    return dispose;
  }, [model]);

  // External actions such as Manager "Open task" can request a catalog change.
  // Only update the visible catalog because the caller already opened the target route.
  useEffect(() => {
    const dispose = reaction(
      () => appController.requestedSidebarCatalogTab,
      tab => {
        if (!tab) return;
        model.setSidebarCatalog(tab);
        appController.clearRequestedSidebarCatalogTab();
      },
    );
    return dispose;
  }, []);

  const handleDeleteWorkspace = useCallback(async (group: SidebarDeleteGroup) => {
    await handleWorkspaceDelete(group.workspace, group.project);
  }, []);

  const handleDeleteProject = useCallback(async (group: SidebarDeleteGroup) => {
    if (!(await showLocalProjectDeleteConfirmation(group.project.name))) return;
    try {
      await appController.deleteProject(group.project.id, { source: group.project.sourceKind });
      logSidebarClick({ target: 'project_delete_all' });
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to delete project`, error);
    }
  }, []);

  const handleArchiveConfirmClose = () => {
    if (archiveSubmitting) return;
    setArchiveConfirmGroup(null);
  };

  const handleArchiveProject = useCallback((group: SidebarDeleteGroup) => {
    setArchiveConfirmGroup(group);
  }, []);

  const handleArchiveConfirmSubmit = async () => {
    if (!archiveConfirmGroup || archiveSubmitting) return;
    setArchiveSubmitting(true);
    try {
      const sessions = [...archiveConfirmGroup.allSessions];
      for (const session of sessions) {
        await archiveConfirmGroup.project.archiveSession(session.id);
        session.archived = true;
      }
      logSidebarClick({ target: 'project_archive' });
      setArchiveConfirmGroup(null);
      showArchiveSuccessMessage('project');
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to archive project`, error);
    } finally {
      setArchiveSubmitting(false);
    }
  };

  const renderProjectsNewTaskButton = (className = '') =>
    activeCatalog === 'projects' ? (
      <button
        type='button'
        className={`flex h-[32px] w-full items-center gap-2 rounded-[8px] px-1.5 text-[14px] font-medium leading-5 text-black-clear-100-v2 transition-colors hover:bg-black-clear-6-v2 active:bg-black-clear-10-v2 ${className}`}
        onClick={() => {
          logSidebarClick({ target: 'new_task_button' });
          model.openMain('new-task', {});
        }}
      >
        <span className='flex size-4 items-center justify-center'>
          <NewtaskIcon size={16} />
        </span>
        <span className='flex-1 text-left capitalize'>
          <Trans>New task</Trans>
        </span>
      </button>
    ) : null;

  const renderManagersNewManagerButton = (className = '') =>
    activeCatalog === 'managers' ? (
      <NewManagerMenu model={model} placement='right-start' contentWidth={323}>
        <button
          type='button'
          className={`flex h-[32px] w-full items-center gap-2 rounded-[8px] px-1.5 text-[14px] leading-5 text-black-clear-85-v2 transition-colors hover:bg-background-deck-leftbutton-v2 ${className}`}
        >
          <span className='flex size-4 items-center justify-center'>
            <NewtaskIcon size={16} />
          </span>
          <span className='flex-1 text-left capitalize'>
            <Trans>New manager</Trans>
          </span>
        </button>
      </NewManagerMenu>
    ) : null;

  return (
    <aside
      className={`flex h-full w-full flex-col overflow-hidden ${
        isMac() && window.verdentEnv?.platform === 'darwin'
          ? 'bg-background-deck-nav-background-v2'
          : 'bg-[#f5f5f5]'
      } ${
        isWindows() ? 'dark:bg-[#242526]' : 'dark:bg-transparent'
      }`}
    >
      <div
        className='flex h-11 shrink-0 items-center gap-1 pl-1 pr-2'
        style={{ WebkitAppRegion: 'drag' } as CSSProperties}
      >
        <SidebarControls model={model} showSearch={false} />
      </div>
      <div className='flex flex-1 min-h-0 flex-col overflow-hidden rounded-tl-[12px] bg-background-deck-overlay-modal-v2'>
        <div className='flex h-11 shrink-0 items-center justify-between pl-[18px] pr-3'>
          <span className='text-[20px] font-semibold leading-7 text-black-clear-100-v2'>
            Verdent
          </span>
          <WorkbenchSearchButton className='!size-8 rounded-[8px] text-black-clear-65-v2 data-[hover=true]:bg-background-deck-leftbutton-v2 data-[hover=true]:text-black-clear-85-v2' />
        </div>
        <div className='shrink-0 px-3 pt-[6px] pb-px'>
          {renderProjectsNewTaskButton()}
          {renderManagersNewManagerButton()}
        </div>
        <div className='relative z-10 h-0 shrink-0'>
          <div
            className={`absolute inset-x-0 top-0 pt-1 transition-opacity ${
              sidebarScrolled ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <div className='mx-3 h-[0.5px] bg-black-clear-6-v2' aria-hidden='true' />
            {stickyProjectInfo ? (
              <div className='pointer-events-auto px-3 pt-2 pb-[6px]'>
                <StickyGroupHeader
                  stickyInfo={stickyProjectInfo}
                  model={model}
                  onDeleteWorkspace={handleDeleteWorkspace}
                  onDeleteProject={handleDeleteProject}
                />
              </div>
            ) : (
              <div className='h-2' aria-hidden='true' />
            )}
          </div>
        </div>
        <div
          ref={sidebarScrollRef}
          className='sidebar-scroll-container flex flex-1 min-h-0 flex-col overflow-y-auto'
          onScroll={updateSidebarScrollState}
          style={
            sidebarScrolled || sidebarCanScrollDown
              ? {
                  WebkitMaskImage: sidebarMaskImage,
                  maskImage: sidebarMaskImage,
                }
              : undefined
          }
        >
          <div ref={sidebarContentRef} className='flex flex-1 flex-col gap-3 px-3'>
            <div className='flex flex-col gap-[1px]'>
              <CapabilitiesSection model={model} catalog={activeCatalog} />
            </div>
            {activeCatalog === 'managers' ? (
              <ManagerSection model={model} />
            ) : (
              <ProjectsSection
                model={model}
                onStickyChange={setStickyInfo}
                onDeleteWorkspace={handleDeleteWorkspace}
                onDeleteProject={handleDeleteProject}
                onArchiveProject={handleArchiveProject}
              />
            )}
          </div>
        </div>
      </div>

      {model.splitPanel.mode === 'stack' ? <SidebarFooter model={model} /> : null}

      <Modal
        isOpen={archiveConfirmGroup !== null}
        onClose={handleArchiveConfirmClose}
        isDismissable={!archiveSubmitting}
        isKeyboardDismissDisabled={archiveSubmitting}
        showCloseButton
        header={<Trans>Archive prompt</Trans>}
        footerContent={
          <>
            <Button
              variant='secondary'
              size={32}
              className='!bg-black-clear-6-v2'
              onPress={handleArchiveConfirmClose}
              isDisabled={archiveSubmitting}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              variant='danger'
              size={32}
              onPress={() => void handleArchiveConfirmSubmit()}
              isLoading={archiveSubmitting}
              isDisabled={archiveSubmitting}
            >
              <Trans>Archive</Trans>
            </Button>
          </>
        }
        className='w-[480px] max-w-[calc(100vw-32px)]'
        classNames={{
          base: 'border-[0.5px] border-black-clear-10-v2',
          body: 'min-h-0 max-h-none overflow-visible pt-3',
          wrapper: 'items-center justify-center',
        }}
      >
        <p className='text-[13px] leading-5 text-black-clear-65-v2'>
          <Trans>
            All conversations in this file will be archived. You can find them later in Settings.
          </Trans>
        </p>
      </Modal>
    </aside>
  );
});
