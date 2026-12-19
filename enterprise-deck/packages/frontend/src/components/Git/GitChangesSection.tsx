import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { IncreaseIcon, ReduceIcon, RollbackLineIcon } from '@verdent/design/icons';
import type { GitFileChange } from '@verdent/shared';
import { ChevronRight, FileCheck } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { GitModel } from '../../models/GitModel';
import { ipcService } from '../../services/IPCService';
import { confirmDialog } from '../../utils/dialog';
import { logEditorPanelClick } from '../MonacoDiffViewer/logEditorPanel';
import { logExplorerClick } from '../ProjectPage/SessionLayout/logExplorer';
import { ActionButton, ActionButtonGroup } from './ActionButton';
import { VirtualizedFileList } from './VirtualizedFileList';

export interface GitChangesSectionProps {
  model: GitModel;
  onFileClick: (filePath: string, staged: boolean) => void;
  onOpenFile: (filePath: string) => void;
}

const BADGE_STYLES =
  'flex items-center justify-center min-w-[14px] h-[14px] px-[2px] rounded-full bg-black dark:bg-white border border-white dark:border-black box-border text-[10px] font-semibold text-white dark:text-black leading-[4px] flex-shrink-0';

const formatBadgeCount = (count: number): string => (count > 99 ? '99+' : String(count));

type FileGroup = 'staged' | 'unstaged' | 'conflicted';

export const GitChangesSection = observer((props: GitChangesSectionProps) => {
  useLingui();
  const { model, onFileClick, onOpenFile } = props;
  const [conflictExpanded, setConflictExpanded] = useState(true);
  const [stagedExpanded, setStagedExpanded] = useState(true);
  const [changesExpanded, setChangesExpanded] = useState(true);
  const [activeGroup, setActiveGroup] = useState<FileGroup | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [anchorIndex, setAnchorIndex] = useState<number | null>(null);

  const conflictedSelectedPaths = useMemo(
    () => new Set(activeGroup === 'conflicted' ? selection : []),
    [activeGroup, selection],
  );
  const stagedSelectedPaths = useMemo(
    () => new Set(activeGroup === 'staged' ? selection : []),
    [activeGroup, selection],
  );
  const unstagedSelectedPaths = useMemo(
    () => new Set(activeGroup === 'unstaged' ? selection : []),
    [activeGroup, selection],
  );

  const handleUnstageAll = async () => {
    await model.unstageAll();
  };

  const handleDiscardAll = async () => {
    const files = model.allUnstaged.map(f => f.path);
    const confirmed = await ipcService.fileExplorer.confirmDiscardChanges(files.length);
    if (confirmed) {
      await model.discardChanges(files);
    }
  };

  const getFilesForGroup = (group: FileGroup) => {
    switch (group) {
      case 'conflicted':
        return model.conflicted;
      case 'staged':
        return model.staged;
      case 'unstaged':
        return model.allUnstaged;
    }
  };

  useEffect(() => {
    if (!activeGroup || selection.length === 0) {
      return;
    }

    const currentFiles = getFilesForGroup(activeGroup);
    const validPaths = new Set(currentFiles.map(f => f.path));
    const filteredSelection = selection.filter(path => validPaths.has(path));

    if (filteredSelection.length !== selection.length) {
      setSelection(filteredSelection);
    }

    if (anchorIndex !== null && (anchorIndex < 0 || anchorIndex >= currentFiles.length)) {
      setAnchorIndex(
        currentFiles.length > 0 ? Math.min(anchorIndex, currentFiles.length - 1) : null,
      );
    }
  }, [
    model.conflicted,
    model.staged,
    model.unstaged,
    model.untracked,
    activeGroup,
    selection,
    anchorIndex,
  ]);

  const getPathsForAction = (file: GitFileChange, group: FileGroup) => {
    const filesInGroup = getFilesForGroup(group);
    const validPaths = new Set(filesInGroup.map(f => f.path));

    const selectedPaths =
      activeGroup === group && selection.includes(file.path) && selection.length > 0
        ? selection
        : [file.path];

    return selectedPaths.filter(path => validPaths.has(path));
  };

  const handleStageFile = async (file: GitFileChange) => {
    const files = getPathsForAction(file, 'unstaged');
    if (files.length === 0) return;
    logEditorPanelClick({ page: 'staged_changes', target: 'edit_action' });
    logExplorerClick('source_control', 'stage_changes');
    await model.stageFiles(files);
  };

  const handleUnstageFile = async (file: GitFileChange) => {
    const files = getPathsForAction(file, 'staged');
    if (files.length === 0) return;
    logExplorerClick('source_control', 'unstage_changes');
    await model.unstageFiles(files);
  };

  const handleDiscardFile = async (file: GitFileChange) => {
    const files = getPathsForAction(file, 'unstaged');
    if (files.length === 0) return;
    const confirmed = await ipcService.fileExplorer.confirmDiscardChanges(files.length);
    if (confirmed) {
      logExplorerClick('source_control', 'discard_changes');
      await model.discardChanges(files);
    }
  };

  const handleOpenFile = (file: GitFileChange, group: FileGroup) => {
    logExplorerClick('source_control', 'open_file');
    const files = getPathsForAction(file, group);
    files.forEach(path => onOpenFile(path));
  };

  // Conflict-specific handlers: directly use file path since conflicted files are in their own group
  const handleStageConflictedFile = async (file: GitFileChange) => {
    const filesWithMarkers = await model.checkFilesForConflictMarkers([file.path]);
    if (filesWithMarkers.length > 0) {
      const confirmed = await confirmDialog(
        t`Are you sure you want to stage "${file.path}" with merge conflicts?`,
      );
      if (!confirmed) return;
    }
    await model.stageFiles([file.path]);
  };

  const handleStageAllConflicted = async () => {
    const files = model.conflicted.map(f => f.path);
    const filesWithMarkers = await model.checkFilesForConflictMarkers(files);
    if (filesWithMarkers.length > 0) {
      const fileList = filesWithMarkers.join(', ');
      const confirmed = await confirmDialog(
        t`Are you sure you want to stage files with merge conflicts?\n\n${fileList}`,
      );
      if (!confirmed) return;
    }
    await model.stageFiles(files);
  };

  const handleOpenConflictedFile = (file: GitFileChange) => {
    onOpenFile(file.path);
  };

  const handleFileSelection = (
    event: ReactMouseEvent<HTMLDivElement>,
    file: GitFileChange,
    group: FileGroup,
    index: number,
  ) => {
    const filesInGroup = getFilesForGroup(group);
    const sameGroup = activeGroup === group;
    const currentSelection = sameGroup ? selection : [];

    if (!sameGroup) {
      setActiveGroup(group);
    }

    if (event.shiftKey && filesInGroup.length > 0) {
      const anchor = sameGroup && anchorIndex !== null ? anchorIndex : index;
      const boundedAnchor = Math.max(0, Math.min(anchor, filesInGroup.length - 1));
      const [start, end] = boundedAnchor < index ? [boundedAnchor, index] : [index, boundedAnchor];
      const rangeSelection = filesInGroup.slice(start, end + 1).map(f => f.path);

      setActiveGroup(group);
      setSelection(rangeSelection);
      setAnchorIndex(boundedAnchor);
      return;
    }

    if (event.metaKey || event.ctrlKey) {
      const path = file.path;
      const exists = currentSelection.includes(path);
      const nextSelection = exists
        ? currentSelection.filter(p => p !== path)
        : [...currentSelection, path];

      setActiveGroup(group);
      setSelection(nextSelection);
      setAnchorIndex(index);
      return;
    }

    setActiveGroup(group);
    setSelection([file.path]);
    setAnchorIndex(index);
        onFileClick(file.path, group === 'staged');
  };

  if (model.loading && !model.gitStatus) {
    return (
      <div className='flex items-center justify-center text-clear-600'>
        <div className='text-center space-y-2'>
          <div className='animate-pulse'>
            <FileCheck className='w-8 h-8 mx-auto text-clear-400' />
          </div>
          <div className='text-sm'>
            <Trans>Loading git status…</Trans>
          </div>
        </div>
      </div>
    );
  }

  if (!model.hasChanges) {
    return (
      <div className='flex items-center justify-center text-clear-600'>
        <div className='text-center space-y-2 p-4'>
          <div className='text-sm font-medium text-clear-700'>
            <Trans>No changes</Trans>
          </div>
          <div className='text-xs text-clear-600'>
            <Trans>Your working tree is clean</Trans>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className='py-0.5 px-[3.5px]'>
      {/* Merge Conflicts */}
      {model.conflicted.length > 0 && (
        <>
          <div
            className='h-[28px] flex items-center justify-between px-[9px] py-1 rounded-[4px] hover:bg-clear-50 cursor-pointer group transition-colors gap-1'
            onClick={() => setConflictExpanded(!conflictExpanded)}
          >
            <div className='flex items-center gap-1 text-[13px] font-medium text-clear-700 min-w-0 flex-1'>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${conflictExpanded ? 'rotate-90' : ''}`}
              />
              <span className='min-w-0 truncate'>
                <Trans>Merge Changes</Trans>
              </span>
            </div>
            <ActionButtonGroup>
              <ActionButton
                Icon={IncreaseIcon}
                title={t`Stage All Resolved`}
                onClick={handleStageAllConflicted}
              />
            </ActionButtonGroup>
            <div className={BADGE_STYLES}>{formatBadgeCount(model.conflicted.length)}</div>
          </div>
          {conflictExpanded && (
            <div className='ml-[15px] border-l border-clear-100 overflow-visible'>
              <VirtualizedFileList
                files={model.conflicted}
                selectedPaths={conflictedSelectedPaths}
                onFileClick={(event, file, index) =>
                  handleFileSelection(event, file, 'conflicted', index)
                }
                onOpenFile={handleOpenConflictedFile}
                onStage={handleStageConflictedFile}
                onUnstage={handleUnstageFile}
              />
            </div>
          )}
        </>
      )}

      {/* Staged Changes */}
      {model.staged.length > 0 && (
        <>
          <div
            className='h-[28px] flex items-center justify-between px-[9px] py-1 rounded-[4px] hover:bg-clear-50 cursor-pointer group transition-colors gap-1'
            onClick={() => setStagedExpanded(!stagedExpanded)}
          >
            <div className='flex items-center gap-1 text-[13px] font-medium text-clear-700 min-w-0 flex-1'>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${stagedExpanded ? 'rotate-90' : ''}`}
              />
              <span className='min-w-0 truncate'>
                <Trans>Staged Changes</Trans>
              </span>
            </div>
            <ActionButtonGroup>
              <ActionButton
                Icon={ReduceIcon}
                title={t`Unstage All Changes`}
                onClick={handleUnstageAll}
              />
            </ActionButtonGroup>
            <div className={BADGE_STYLES}>{formatBadgeCount(model.staged.length)}</div>
          </div>
          {stagedExpanded && (
            <div className='ml-[15px] border-l border-clear-100 overflow-visible'>
              <VirtualizedFileList
                files={model.staged}
                selectedPaths={stagedSelectedPaths}
                onFileClick={(event, file, index) =>
                  handleFileSelection(event, file, 'staged', index)
                }
                onOpenFile={file => handleOpenFile(file, 'staged')}
                onStage={handleStageFile}
                onUnstage={handleUnstageFile}
                onDiscard={handleDiscardFile}
              />
            </div>
          )}
        </>
      )}

      {/* Changes & Untracked Files */}
      {model.allUnstaged.length > 0 && (
        <>
          <div
            className='h-[28px] flex items-center justify-between px-[9px] py-1 rounded-[4px] hover:bg-clear-50 cursor-pointer group transition-colors gap-1'
            onClick={() => setChangesExpanded(!changesExpanded)}
          >
            <div className='flex items-center gap-1 text-[13px] font-medium text-clear-700 min-w-0 flex-1'>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${changesExpanded ? 'rotate-90' : ''}`}
              />
              <span className='min-w-0 truncate'>
                <Trans>Changes</Trans>
              </span>
            </div>
            <ActionButtonGroup>
              <ActionButton
                Icon={RollbackLineIcon}
                title={t`Discard all changes`}
                onClick={handleDiscardAll}
              />
              <ActionButton
                Icon={IncreaseIcon}
                title={t`Stage All Changes`}
                onClick={() => {
                  logEditorPanelClick({ page: 'staged_all_changes', target: 'edit_action' });
                  logExplorerClick('source_control', 'stage_all');
                  const files = model.allUnstaged.map(f => f.path);
                  model.stageFiles(files);
                }}
              />
            </ActionButtonGroup>
            <div className={BADGE_STYLES}>{formatBadgeCount(model.allUnstaged.length)}</div>
          </div>
          {changesExpanded && (
            <div className='ml-[15px] border-l border-clear-100 overflow-visible'>
              <VirtualizedFileList
                files={model.allUnstaged}
                selectedPaths={unstagedSelectedPaths}
                onFileClick={(event, file, index) =>
                  handleFileSelection(event, file, 'unstaged', index)
                }
                onOpenFile={file => handleOpenFile(file, 'unstaged')}
                onStage={handleStageFile}
                onUnstage={handleUnstageFile}
                onDiscard={handleDiscardFile}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
});
