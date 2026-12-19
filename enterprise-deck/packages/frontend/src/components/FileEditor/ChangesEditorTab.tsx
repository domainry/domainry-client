import { observer } from 'mobx-react-lite';
import React, { useCallback, useMemo } from 'react';
import { MonacoDiffViewer } from '../MonacoDiffViewer';
import { useChangesModel } from './hooks/useChangesModel';

/**
 * ChangesEditorTab is a wrapper around MonacoDiffViewer for use in the editor tab system.
 * It supports both session changes mode and commit diff mode.
 */
interface ChangesEditorTabProps {
  sessionId?: string;
  fromCheckpointId?: string;
  toCheckpointId?: string;
  commitHash?: string;
  projectId?: number;
  workingDir?: string;
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  isDarkMode?: boolean;
  onOpenFileInEditor?: (path: string) => void;
}

export const ChangesEditorTab: React.FC<ChangesEditorTabProps> = observer(
  ({
    sessionId,
    fromCheckpointId,
    toCheckpointId,
    commitHash,
    projectId,
    workingDir,
    targetFile,
    targetLine,
    targetLineEnd,
    isDarkMode,
    onOpenFileInEditor,
  }) => {
    const { model, isLoading, error } = useChangesModel({
      sessionId,
      fromCheckpointId,
      toCheckpointId,
      commitHash,
      projectId,
      workingDir,
    });

    const handleLoadFileContent = useCallback(
      (filePath: string) => {
        model?.loadFileContent(filePath);
      },
      [model],
    );

    const loadingProgress = model && !model.preloadComplete ? model.preloadProgress : undefined;

    const viewStateId = useMemo(() => {
      if (commitHash && projectId) {
        return `commit:${projectId}:${commitHash}`;
      } else if (sessionId && fromCheckpointId && toCheckpointId) {
        return `step:${sessionId}:${fromCheckpointId}:${toCheckpointId}`;
      } else if (sessionId) {
        return `task:${sessionId}`;
      }
      return undefined;
    }, [commitHash, projectId, sessionId, fromCheckpointId, toCheckpointId]);

    return (
      <div className='h-full w-full'>
        <MonacoDiffViewer
          diffEntries={model?.diffEntries ?? []}
          isLoading={isLoading}
          error={error}
          onLoadFileContent={handleLoadFileContent}
          targetFile={targetFile}
          targetLine={targetLine}
          targetLineEnd={targetLineEnd}
          isDarkMode={isDarkMode}
          onOpenFileInEditor={onOpenFileInEditor}
          viewStateId={viewStateId}
          loadingProgress={loadingProgress}
        />
      </div>
    );
  },
);
