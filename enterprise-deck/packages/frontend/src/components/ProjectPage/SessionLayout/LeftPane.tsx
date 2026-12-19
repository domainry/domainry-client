import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import {
  ClosureIcon,
  Document2Icon,
  GitMergeIcon,
  RefreshIcon,
  SearchEditorIcon,
} from '@verdent/design/icons';
import { IconButton, ShortcutTooltipContent } from '@verdent/design/v2';
import debugFactory from 'debug';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { appController } from '../../../models/AppController';
import type { ProjectModel } from '../../../models/ProjectModel';
import { createTabContextFromProject } from '../../../utils/createTabContext';
import { appViewModel } from '../../AppViewModel';
import { CodeSearchPanel } from '../../CodeSearch';
import { FileExplorer, type FileExplorerRef } from '../../FileExplorer';
import { GitPane } from '../../Git';
import { logEditorPanelClick } from '../../MonacoDiffViewer/logEditorPanel';
import { logExplorerClick, logExplorerDisplay } from './logExplorer';

const _log = debugFactory('verdent:git-decoration');

export interface LeftPaneProps {
  project: ProjectModel;
  dragHandleProps?: Record<string, unknown>;
  onClose: () => void;
  activeTab: 'explorer' | 'git' | 'search';
  onTabChange?: (tab: 'explorer' | 'git' | 'search') => void;
}

export const LeftPane = observer((props: LeftPaneProps) => {
  useLingui();
  const { project, onClose, activeTab, onTabChange, dragHandleProps = {} } = props;
  const activeWorkspace = project.activeWorkspace;
  const fileExplorerRef = useRef<FileExplorerRef>(null);
  const hasLoggedExplorerDisplayRef = useRef(false);
  const hasLoggedGitDisplayRef = useRef(false);
  const hasLoggedSearchDisplayRef = useRef(false);
  const shortcut = appController.shortcut;
  const explorerLabel = t`Explorer`;
  const explorerShortcut = shortcut.format('workbench.leftPanel.explorer.show');
  const gitLabel = t`Source Control`;
  const gitShortcut = shortcut.formatPrimary('workbench.leftPanel.git.show');
  const searchLabel = t`Search`;
  const searchShortcut = shortcut.format('workbench.leftPanel.search.show');
  // 多模型模式下 explorer / git 面板跟随当前选中的卡片 sub-worktree，而不是 activeWorkspace。
  const multiModelWorkspace = project.multiModelDisplaySessionId
    ? project.findWorkspaceBySessionId(project.multiModelDisplaySessionId)
    : undefined;
  const explorerWorkspace = multiModelWorkspace ?? activeWorkspace;
  const multiRepoModel = explorerWorkspace?.multiRepoModel;
  const gitModel = multiRepoModel?.activeGitModel;

  const explorerWorkspaceId = explorerWorkspace?.id;
  const explorerWorkingDir = explorerWorkspace?.path || project.path;

  // 为 explorer 当前显示的 workspace 启动文件监听。ProjectPage 只监听 activeWorkspace，
  // 但多模型模式下 explorer 指向的是 multiModelWorkspace（子 worktree），如果不在此额外
  // 启动监听，chokidar 根本不会 watch 该目录，新建的文件不会产生 file:changed 事件，
  // 文件树只能通过手动 Refresh 才能看到。startWatching 使用 refcount，重复调用安全。
  const isRemoteReady =
    project.type !== 'remote';
  useEffect(() => {
    if (!explorerWorkspaceId) return;
    if (!isRemoteReady) return;
    const pid = project.id;
    const wsId = explorerWorkspaceId;
    project.transport.file.startWatching(pid, wsId).catch(error => {
      console.error('Failed to start file watching for explorer workspace:', error);
    });
    return () => {

      project.transport.file.stopWatching(pid, wsId).catch(error => {
        console.error('Failed to stop file watching for explorer workspace:', error);
      });
    };
  }, [project, explorerWorkspaceId, isRemoteReady]);

  const totalGitChangeCount = multiRepoModel?.totalChangeCount ?? 0;

  // Bootstrap the repo tree on mount so that the change-count badge can render.
  // Safe to call repeatedly: MultiRepoModel.refreshRepoTree is idempotent.
  useEffect(() => {
    if (!multiRepoModel) return;
    void multiRepoModel.refreshRepoTree();
  }, [multiRepoModel]);

  useEffect(() => {
    if (activeTab === 'explorer') {
      fileExplorerRef.current?.syncExpandedState();
      if (!hasLoggedExplorerDisplayRef.current) {
        hasLoggedExplorerDisplayRef.current = true;
        logExplorerDisplay('explorer');
      }
    } else if (activeTab === 'git') {
      gitModel?.refresh();
      if (!hasLoggedGitDisplayRef.current) {
        hasLoggedGitDisplayRef.current = true;
        logExplorerDisplay('source_control');
      }
    } else if (activeTab === 'search') {
      if (!hasLoggedSearchDisplayRef.current) {
        hasLoggedSearchDisplayRef.current = true;
        logExplorerDisplay('search');
      }
    }
  }, [gitModel, activeTab, activeWorkspace?.id]);

  const workingDir = activeWorkspace?.path || project.path;
  const projectId = project.id;
  const fullHeaderDrag = appController.featureFlags?.fullHeaderDrag;
  const [isRefreshing, setIsRefreshing] = useState(false);

  // 刷新文件树和Git的处理函数
  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;

    try {
      setIsRefreshing(true);

      // 刷新文件树（异步操作）
      await fileExplorerRef.current?.refresh();

      // 重新检测多 repo 树
      if (multiRepoModel) {
        await multiRepoModel.refreshRepoTree(true);
      }

      // 刷新所有子 repo 的 Git 状态
      if (multiRepoModel?.hasMultipleRepos) {
        await Promise.all(
          multiRepoModel.allRepoNodes.map(node =>
            multiRepoModel.getGitModel(node.gitRepoPath).refresh(),
          ),
        );
      } else if (gitModel) {
        await gitModel.refresh();
      }
    } catch (error) {
      console.error('Failed to refresh:', error);
      appViewModel.showErrorToast(t`Failed to refresh file tree and Git`, error);
    } finally {
      setIsRefreshing(false);
    }
  }, [gitModel, multiRepoModel, isRefreshing]);

  return (
    <div className='flex flex-col relative h-full overflow-hidden !outline-none border-t-0 border-[0.5px] border-black-clear-10-v2'>
      <div
        className={cn(
          'h-12 shrink-0 flex items-center justify-between border-b-[0.5px] border-black-clear-10-v2',
          fullHeaderDrag && 'cursor-grab active:cursor-grabbing',
        )}
        {...(fullHeaderDrag ? dragHandleProps : {})}
      >
        {/* 左侧区域：Git面板切换按钮 */}
        <div className='flex items-center gap-[4px] px-1.5'>
          <Tooltip
            content={
              <ShortcutTooltipContent label={explorerLabel} shortcut={explorerShortcut} />
            }
            placement='bottom'
            delay={500}
          >
            <IconButton
              aria-label={
                explorerShortcut ? `${explorerLabel} (${explorerShortcut})` : explorerLabel
              }
              className={cn(
                'text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2',
                activeTab === 'explorer' && 'text-black-clear-65-v2',
              )}
              icon={<Document2Icon />}
              isSelected={activeTab === 'explorer'}
              size={28}
              onClick={() =>
                onTabChange
                  ? onTabChange('explorer')
                  : shortcut.forceTriggerCommand('workbench.leftPanel.explorer.show')
              }
            />
          </Tooltip>
          <Tooltip
            content={<ShortcutTooltipContent label={gitLabel} shortcut={gitShortcut} />}
            placement='bottom'
            delay={500}
          >
            <div className='relative'>
              <IconButton
                aria-label={gitShortcut ? `${gitLabel} (${gitShortcut})` : gitLabel}
                className={cn(
                  'text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2',
                  activeTab === 'git' && 'text-black-clear-65-v2',
                )}
                icon={<GitMergeIcon />}
                isSelected={activeTab === 'git'}
                size={28}
                onClick={() =>
                  onTabChange
                    ? onTabChange('git')
                    : shortcut.forceTriggerCommand('workbench.leftPanel.git.show')
                }
              />
              {/* gitModel && gitModel.conflicted.length > 0 */}
              {totalGitChangeCount > 0 && (
                <div
                  onClick={() =>
                    onTabChange
                      ? onTabChange('git')
                      : shortcut.forceTriggerCommand('workbench.leftPanel.git.show')
                  }
                  className='absolute -top-[4px] -right-[6px] flex items-center justify-center min-w-[14px] h-[14px] px-[2px] rounded-full bg-black dark:bg-white border border-white dark:border-black box-border z-10 cursor-pointer'
                >
                  <span className='text-[10px] font-semibold text-white dark:text-black leading-[4px]'>
                    {totalGitChangeCount > 99 ? '99+' : totalGitChangeCount}
                  </span>
                </div>
              )}
            </div>
          </Tooltip>
          <Tooltip
            content={<ShortcutTooltipContent label={searchLabel} shortcut={searchShortcut} />}
            placement='bottom'
            delay={500}
          >
            <IconButton
              aria-label={searchShortcut ? `${searchLabel} (${searchShortcut})` : searchLabel}
              className={cn(
                'text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2',
                activeTab === 'search' && 'text-black-clear-65-v2',
              )}
              icon={<SearchEditorIcon />}
              isSelected={activeTab === 'search'}
              size={28}
              onClick={() => {
                logEditorPanelClick({ page: 'code', target: 'search' });
                if (onTabChange) {
                  onTabChange('search');
                } else {
                  shortcut.forceTriggerCommand('workbench.leftPanel.search.show');
                }
              }}
            />
          </Tooltip>
        </div>

        {/* 右侧区域：拖拽按钮 + 刷新按钮 + 关闭按钮 */}
        <div className='h-full flex items-center justify-end px-2 gap-1 text-clear-600'>
          {/* 刷新按钮 */}
          <IconButton
            className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
            icon={<RefreshIcon className={cn(isRefreshing && 'animate-spin')} />}
            isDisabled={isRefreshing}
            size={28}
            tooltip={t`Refresh`}
            placement='top'
            onClick={() => {
              logExplorerClick(
                activeTab === 'explorer' ? 'explorer' : 'source_control',
                'refresh',
              );
              handleRefresh();
            }}
          />

          {/* 关闭按钮 */}
          <IconButton
            className='text-black-clear-45-v2 data-[hover=true]:text-black-clear-65-v2'
            icon={<ClosureIcon />}
            size={28}
            tooltip={t`Close`}
            placement='top'
            onMouseDown={e => {
              e.stopPropagation();
              logExplorerClick(
                activeTab === 'explorer' ? 'explorer' : 'source_control',
                'close_button',
              );
              onClose();
            }}
          />
        </div>
      </div>

      <div className='flex-1 overflow-hidden flex flex-col'>
        {/* 文件浏览器 - 使用 display 控制可见性，避免卸载 */}
        <div
          className='flex-1 overflow-hidden pt-1'
          style={{ display: activeTab === 'explorer' ? 'flex' : 'none' }}
        >
          <FileExplorer
            ref={fileExplorerRef}
            workingDir={explorerWorkingDir}
            projectId={projectId}
            projectType={project.type}
            remoteReady={
              project.type !== 'remote'
            }
            workspaceId={explorerWorkspaceId}
            workspaceServicesKey={explorerWorkspace?.key}
            transport={project.transport}
            projectSource={project.sourceKind}
            storageScope={project.key}
            selectedFile={project.activeSessionLayout.selectedFilePath || null}
            onFileSelect={(filePath: string) => {
              project.activeSessionLayout.openFileEditorTab(filePath);
            }}
            onPreviewMarkdown={async (filePath: string) => {
              const context = createTabContextFromProject(project);
              project.activeSessionLayout.openPanelByType('detailPanel');
              project.activeSessionLayout.setDetailPanelActiveTab('editor');
              await project.activeSessionLayout.editorTabModel.openMarkdownPreview({
                filePath,
                context,
              });
            }}
            initialExpandedPath={project.activeSessionLayout.targetFile}
          />
        </div>

        {/* Git 面板 - 使用 display 控制可见性；多模型模式下跟随当前卡片的 sub-worktree */}
        {explorerWorkspace && (
          <div
            className='flex-1 overflow-hidden'
            style={{ display: activeTab === 'git' ? 'flex' : 'none' }}
          >
            <GitPane project={project} workspace={explorerWorkspace} />
          </div>
        )}

        {/* 搜索面板 - 使用 display 控制可见性 */}
        <div
          className='flex-1 overflow-hidden'
          style={{ display: activeTab === 'search' ? 'flex' : 'none' }}
        >
          <CodeSearchPanel
            projectId={projectId}
            workspaceId={activeWorkspace?.id}
            basePath={workingDir}
            transport={project.transport}
            onFileSelect={(filePath, lineNumber) => {
              project.activeSessionLayout.openFileEditorTab(filePath, lineNumber);
            }}
          />
        </div>
      </div>
    </div>
  );
});
