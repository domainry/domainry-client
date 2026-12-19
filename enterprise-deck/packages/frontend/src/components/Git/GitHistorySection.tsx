import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design';
import { RollbackLineIcon } from '@verdent/design/icons';
import type { GitCommit } from '@verdent/shared';
import {
  Calendar,
  ChevronRight,
  GitCommit as GitCommitIcon,
  Hash,
  Loader2,
  User,
} from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import type { MouseEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { GitModel } from '../../models/GitModel';
import { ProjectModel } from '../../models/ProjectModel';
import { ipcService } from '../../services/IPCService';
import { menuService } from '../../services/MenuService';
import { createTabContextFromProject } from '../../utils/createTabContext';
import { appViewModel } from '../AppViewModel';
import { ActionButton, ActionButtonGroup } from './ActionButton';

export interface GitHistorySectionProps {
  project: ProjectModel;
  expanded?: boolean;
  gitModel: GitModel;
  onExpandedChange?: (expanded: boolean) => void;
  theme?: 'light' | 'dark';
}

export const GitHistorySection = observer((props: GitHistorySectionProps) => {
  useLingui();
  const {
    project,
    gitModel,
    expanded: controlledExpanded,
    onExpandedChange,
    theme = 'light',
  } = props;
  const model = gitModel;
  const [internalExpanded, setInternalExpanded] = useState(false);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);

  // 使用受控或非受控模式
  const expanded = controlledExpanded ?? internalExpanded;
  const setExpanded = onExpandedChange ?? setInternalExpanded;

  const { copyToClipboard } = useCopyToClipboard();

  const handleCommitContextMenu = useCallback(
    (event: MouseEvent<HTMLDivElement>, commit: GitCommit) => {
      event.preventDefault();
      const { clientX, clientY } = event;
      const menuScope = `git-history-${commit.hash}`;

      void menuService
        .showMenu(
          menuScope,
          [
            {
              label: t`Copy commit ID`,
              command: 'copy-commit-id',
              onClick: () => {
                void copyToClipboard(commit.hash, 'commit-id');
              },
            },
            {
              label: t`Copy commit message`,
              command: 'copy-commit-message',
              onClick: () => {
                void copyToClipboard(commit.message, 'commit-message');
              },
            },
          ],
          { x: clientX, y: clientY },
        )
        .catch(error => {
          appViewModel.showErrorToast(t`Failed to open commit menu`, error);
        });
    },
    [copyToClipboard],
  );

  const loadHistory = useCallback(async () => {
    await model.loadCommitHistory(20);
  }, [model]);

  const commitCount = model.commits.length;

  const handleUndoLastCommit = async () => {
    const confirmed = await ipcService.fileExplorer.confirmUndoCommit();
    if (confirmed) {
      await model.undoLastCommit();
    }
  };

  useEffect(() => {
    if (expanded && commitCount === 0) {
      void loadHistory();
    }
  }, [expanded, commitCount, loadHistory]);

  useEffect(() => {
    const trigger = loadMoreTriggerRef.current;
    if (!trigger || !expanded) return;

    const observer = new IntersectionObserver(
      entries => {
        const [entry] = entries;
        if (entry.isIntersecting && model.hasMoreCommits && !model.loadingCommits) {
          model.loadMoreCommits();
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(trigger);

    return () => {
      observer.disconnect();
    };
  }, [model, expanded, model.commits.length]);

  return (
    <div className='flex flex-col flex-1 min-h-0'>
      {/* Header - 固定不滚动 */}
      <div className='h-[28px] flex items-center justify-between px-[9px] py-1 group transition-colors gap-1 flex-shrink-0'>
        <div
          className='flex items-center gap-1 text-[13px] font-medium text-clear-700 min-w-0 flex-1 cursor-pointer'
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronRight
            className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}
          />
          <span className='min-w-0 truncate'>
            <Trans>Commit History</Trans>
          </span>
        </div>
        <ActionButtonGroup>
          <ActionButton
            Icon={RollbackLineIcon}
            title={t`Undo Last Commit (Soft Reset)`}
            onClick={handleUndoLastCommit}
            disabled={model.commits.length <= 1 || model.isUndoingCommit}
          />
        </ActionButtonGroup>
      </div>

      {/* Content - 可滚动区域 */}
      {expanded && (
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
          {model.loadingCommits && model.commits.length === 0 ? (
            <div className='px-3 py-8 text-center'>
              <div className='animate-pulse space-y-2'>
                <GitCommitIcon className='w-8 h-8 mx-auto text-clear-700' />
                <div className='text-xs text-clear-700'>
                  <Trans>Loading commits…</Trans>
                </div>
              </div>
            </div>
          ) : model.commits.length === 0 ? (
            <div className='px-3 py-8 text-center'>
              <GitCommitIcon className='w-8 h-8 mx-auto text-clear-700 mb-2' />
              <div className='text-xs text-clear-700'>
                <Trans>No commits yet</Trans>
              </div>
            </div>
          ) : (
            <>
              <div>
                {model.commits.map(commit => (
                  <Tooltip
                    key={commit.hash}
                    classNames={{
                      base: 'max-w-xs',
                    }}
                    placement='right'
                    content={
                      <div className='py-1 min-w-[200px] max-w-[280px]'>
                        {/* Commit Message */}
                        <div className='text-[13px] font-medium text-clear-800 leading-snug break-all'>
                          {commit.message}
                        </div>

                        {/* Commit Body */}
                        {commit.body && (
                          <div className='mt-2 text-xs text-clear-600 font-light whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed'>
                            {commit.body}
                          </div>
                        )}

                        {/* Divider */}
                        <div className='my-2 border-t border-clear-100' />

                        {/* Meta Info */}
                        <div className='space-y-1.5 text-[11px] text-clear-600'>
                          <div className='flex items-center gap-1.5'>
                            <User size={11} className='text-clear-500 flex-shrink-0' />
                            <span className='truncate'>{commit.author}</span>
                          </div>
                          <div className='flex items-center gap-1.5'>
                            <Calendar size={11} className='text-clear-500 flex-shrink-0' />
                            <span>{new Date(commit.date).toLocaleString()}</span>
                          </div>
                          <div className='flex items-center gap-1.5'>
                            <Hash size={11} className='text-clear-500 flex-shrink-0' />
                            <span className='font-mono'>{commit.shortHash}</span>
                          </div>
                        </div>
                      </div>
                    }
                  >
                    <div
                      className='group relative'
                      onClick={() => {
                        const projectId = project.id;
                        const layout = project.activeSessionLayout;
                        const context = createTabContextFromProject(project);
                        layout.openCommitDiffInEditor(
                          projectId,
                          commit.hash,
                          commit.message,
                          context,
                          gitModel.workingDir,
                        );
                      }}
                      onContextMenu={event => handleCommitContextMenu(event, commit)}
                    >
                      <div className='flex items-center gap-2 pl-4 pr-2.5 hover:bg-clear-100 cursor-pointer transition-colors'>
                        <div className='flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap'>
                          <span className='text-[13px] text-clear-700 font-medium'>
                            {commit.message.split('\n')[0]}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Tooltip>
                ))}
              </div>
              {model.hasMoreCommits && <div ref={loadMoreTriggerRef} className='h-px' />}
              {model.loadingCommits && (
                <div className='px-3 py-3 text-center'>
                  <Loader2 className='w-4 h-4 mx-auto text-clear-700 animate-spin' />
                </div>
              )}
            </>
          )}
        </OverlayScrollbarsComponent>
      )}
    </div>
  );
});
