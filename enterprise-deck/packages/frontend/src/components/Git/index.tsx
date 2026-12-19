import { Trans } from '@lingui/react/macro';
import { MoreIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import 'overlayscrollbars/overlayscrollbars.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ProjectModel } from '../../models/ProjectModel';
import { WorkspaceModel } from '../../models/WorkspaceModel';
import { createTabContextFromProject } from '../../utils/createTabContext';
import { useTheme } from '../ThemeContext';
import { GitChangesSection } from './GitChangesSection';
import { GitCommitSection } from './GitCommitSection';
import { GitHistorySection } from './GitHistorySection';
import { GitNotInitializedPane } from './GitNotInitializedPane';
import { GitStashMenu } from './GitStashMenu';
import { RepoSelector } from './RepoSelector';

export interface GitPaneProps {
  project: ProjectModel;
  workspace: WorkspaceModel;
}

const STORAGE_KEY = 'git-history-height';
const DEFAULT_HEIGHT = 300;
const MIN_HEIGHT = 100;
const MAX_HEIGHT = 600;
const COLLAPSED_HEIGHT = 28; // 标题栏高度

export const GitPane = observer((props: GitPaneProps) => {
  const { project, workspace } = props;
  const { theme } = useTheme();
  const multiRepoModel = workspace.multiRepoModel;
  const gitModel = multiRepoModel.activeGitModel;

  useEffect(() => {
    void gitModel.refresh();
    void gitModel.loadCommitHistory(20);
  }, [gitModel]);

  // 高度状态管理
  const [historyHeight, setHistoryHeight] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_HEIGHT;
  });

  const [isDragging, setIsDragging] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  // 使用 ref 存储当前活动的监听器，以便在组件卸载时清理
  const activeListenersRef = useRef<{
    handleMouseMove: ((e: MouseEvent) => void) | null;
    handleMouseUp: (() => void) | null;
  }>({
    handleMouseMove: null,
    handleMouseUp: null,
  });

  // 保存高度到 localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, historyHeight.toString());
  }, [historyHeight]);

  // 清理监听器的函数
  const cleanupListeners = useCallback(() => {
    if (activeListenersRef.current.handleMouseMove) {
      document.removeEventListener('mousemove', activeListenersRef.current.handleMouseMove);
      activeListenersRef.current.handleMouseMove = null;
    }
    if (activeListenersRef.current.handleMouseUp) {
      document.removeEventListener('mouseup', activeListenersRef.current.handleMouseUp);
      activeListenersRef.current.handleMouseUp = null;
    }
  }, []);

  // 组件卸载时清理可能残留的监听器
  useEffect(() => {
    return () => {
      cleanupListeners();
    };
  }, [cleanupListeners]);

  // 拖动逻辑
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);

      const startY = e.clientY;
      const startHeight = historyHeight;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        // 向上拖动（减小高度），向下拖动（增大高度）
        const deltaY = startY - moveEvent.clientY;
        const newHeight = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, startHeight + deltaY));
        setHistoryHeight(newHeight);
      };

      const handleMouseUp = () => {
        setIsDragging(false);
        cleanupListeners();
      };

      // 存储监听器引用
      activeListenersRef.current.handleMouseMove = handleMouseMove;
      activeListenersRef.current.handleMouseUp = handleMouseUp;

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [historyHeight, cleanupListeners],
  );

  const resolveFilePath = useCallback(
    (relativePath: string): string => {
      const workspacePath = workspace.path;
      if (gitModel.workingDir === workspacePath) return relativePath;
      const repoRelPrefix = gitModel.workingDir.slice(workspacePath.length + 1);
      return `${repoRelPrefix}/${relativePath}`;
    },
    [gitModel.workingDir, workspace.path],
  );

  const handleFileClick = (filePath: string, staged: boolean) => {
    const context = createTabContextFromProject(project);

    // Check if file is conflicted
    const isConflicted = gitModel.conflicted.some(f => f.path === filePath);

    if (isConflicted) {
      project.activeSessionLayout.openConflictEditorInEditor(resolveFilePath(filePath), context);
    } else {
      project.activeSessionLayout.openGitDiffInEditor(
        filePath,
        staged,
        context,
        gitModel.workingDir,
      );
    }
  };

  const handleOpenFile = (filePath: string) => {
    project.activeSessionLayout.openFileEditorTab(resolveFilePath(filePath));
  };

  if (gitModel.statusError) {
    return (
      <div className='flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center'>
        <div className='text-[14px] font-semibold text-clear-700'>
          <Trans>Error</Trans>
        </div>
        <div className='max-w-[260px] text-[12px] leading-5 text-clear-500'>
          {gitModel.statusError}
        </div>
        <button
          type='button'
          onClick={() => void gitModel.refresh()}
          className='rounded-[6px] border border-clear-200 bg-white px-3 py-1 text-[12px] font-medium text-clear-700 hover:bg-clear-100 dark:bg-clear-800 dark:text-clear-200'
        >
          <Trans>Reload</Trans>
        </button>
      </div>
    );
  }

  if (gitModel.isGitRepo === false) {
    return <GitNotInitializedPane gitModel={gitModel} />;
  }

  return (
    <div className={`flex flex-col h-full w-full flex-1 ${isDragging ? 'select-none' : ''}`}>
      {multiRepoModel.hasMultipleRepos && <RepoSelector multiRepoModel={multiRepoModel} />}
      {/* 上半部分：提交和变更区域 */}
      <OverlayScrollbarsComponent
        defer
        options={{
          scrollbars: {
            autoHide: 'scroll',
            theme: theme === 'dark' ? 'os-theme-dark' : 'os-theme-light',
          },
        }}
        className='flex-1 min-h-0'
      >
        <div className='flex items-center justify-between px-3 py-1'>
          <span className='text-xs font-medium text-black-clear-65-v2'>
            <Trans>Changes</Trans>
          </span>
          <GitStashMenu model={gitModel} icon={MoreIcon} />
        </div>
        <GitCommitSection model={gitModel} />
        <GitChangesSection
          model={gitModel}
          onFileClick={handleFileClick}
          onOpenFile={handleOpenFile}
        />
      </OverlayScrollbarsComponent>

      {/* 下半部分：提交历史区域 */}
      <div
        className='border-t border-clear-200 transition-[height] duration-300 ease-in-out flex flex-col'
        style={{ height: historyExpanded ? `${historyHeight}px` : `${COLLAPSED_HEIGHT}px` }}
      >
        {historyExpanded && (
          <div
            className='py-[1px] hover:bg-clear-300 active:bg-clear-400 transition-colors cursor-ns-resize flex-shrink-0'
            onMouseDown={handleMouseDown}
          />
        )}
        <GitHistorySection
          project={project}
          expanded={historyExpanded}
          onExpandedChange={setHistoryExpanded}
          theme={theme}
          gitModel={gitModel}
        />
      </div>
    </div>
  );
});
