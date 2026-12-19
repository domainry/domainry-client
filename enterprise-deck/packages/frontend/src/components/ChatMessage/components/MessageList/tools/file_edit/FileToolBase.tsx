import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { OpenFileIcon } from '@verdent/design/icons';
import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
} from '@verdent/shared';
import { basename, relativePath } from '@verdent/shared/utils';
import React, { useRef } from 'react';
import { useAgentWorkingTreeContext } from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { useRelativeFilePath } from '../../hooks/useRelativeFilePath';
import { applyCumulativeEdits, extractEditInfoList } from './applyFileEdits';
import { type DiffResult } from './DiffCount';
import {
  type FileActivityOperation,
  FileActivityRow,
  type FileActivityStatus,
} from './FileActivityRow';
import { diffLines } from './utils';
import {
  readCheckpointFileContent,
  useCheckpointFileContent,
} from './useCheckpointFileContent';

const EMPTY_TREE_MESSAGES: AgentWorkingTreeData['messages'] = [];

export function computeCheckpointDiff(
  beforeContent: string,
  modified: string,
  syncDiff: DiffResult | undefined,
): DiffResult | undefined {
  if (!beforeContent) return undefined;

  const { added, removed } = diffLines(beforeContent, modified);
  return {
    insertions: added.length,
    deletions: removed.length,
    ...(syncDiff?.isDelete ? { isDelete: true } : {}),
  };
}

export interface FileToolBaseProps {
  filePath: string;
  tool: AgentWorkingTreeToolCallMessage<
    'file_edit' | 'file_edit_parallel' | 'apply_patch' | 'file_write'
  >;
  computeDiff: () => DiffResult | undefined;
  original: string;
  modified: string;
  /** Override click on the file event (opens the diff by default). Takes precedence over context. */
  onFileClick?: (
    filePath: string,
    context: { original: string; modified: string; toolId: string },
  ) => void;
  /** Override the secondary action button (opens the source by default). Takes precedence over context. */
  onRevealFile?: (filePath: string) => void;
  /** Custom icon for the action button */
  revealIcon?: React.ReactElement;
  /** Custom tooltip for the action button */
  revealTooltip?: string;
}

export const FileToolBase: React.FC<FileToolBaseProps> = ({
  filePath,
  tool,
  computeDiff,
  original,
  modified,
  onFileClick: onFileClickProp,
  onRevealFile: onRevealFileProp,
  revealIcon: revealIconProp,
  revealTooltip: revealTooltipProp,
}) => {
  useLingui();
  const { project, workspace, session, fileToolActions } = useChatMessageContext();
  const turn = useChatTurnItem();
  const { tree: currentTree } = useAgentWorkingTreeContext();
  const treeMessages =
    currentTree?.messages ?? turn?.agentWorkingTree?.messages ?? EMPTY_TREE_MESSAGES;
  const isLoading = tool.toolStatus === 'streaming' || tool.toolStatus === 'calling';
  const isError = tool.toolStatus === 'error';
  const relativeDisplayPath = useRelativeFilePath(filePath, tool.toolStatus === 'streaming');
  const fileNameShowName = basename(relativeDisplayPath) || relativeDisplayPath;
  const lastCompleteDisplayNameRef = useRef({ toolId: tool.id, value: '' });
  if (lastCompleteDisplayNameRef.current.toolId !== tool.id) {
    lastCompleteDisplayNameRef.current = { toolId: tool.id, value: '' };
  }
  if (fileNameShowName) {
    lastCompleteDisplayNameRef.current.value = fileNameShowName;
  }
  const displayName = fileNameShowName || lastCompleteDisplayNameRef.current.value;

  // Resolve overrides: props > context > default
  const customFileClick = onFileClickProp ?? fileToolActions?.onFileClick;
  const customRevealFile = onRevealFileProp ?? fileToolActions?.onRevealFile;
  const actionIcon = revealIconProp ?? fileToolActions?.revealIcon ?? <OpenFileIcon />;
  const actionTooltip = revealTooltipProp ?? fileToolActions?.revealTooltip ?? t`Open source`;

  const syncDiff = React.useMemo(() => computeDiff(), [computeDiff]);
  const isFileWrite = tool.toolName === 'file_write' && !!modified;
  const isFileDelete = syncDiff?.isDelete === true;
  const workspacePath = workspace.path;
  const toRelativePath = React.useCallback(
    (path: string): string => (workspacePath ? relativePath(workspacePath, path) : path),
    [workspacePath],
  );
  const checkpointContent = useCheckpointFileContent({
    active: isFileWrite || isFileDelete,
    transport: project.transport,
    scopeKey: project.key,
    sessionId: session.id,
    directCheckpointId: turn?.userCheckpointId,
    userMessageId: turn?.userMessageId,
    statusMessageId: turn?.statusMessageId,
    filePath: toRelativePath(filePath),
  });

  // The checkpoint snapshot is immutable. Streaming updates only recompute the
  // diff locally instead of restarting the HTTP/Electron IPC request.
  const asyncDiff = React.useMemo(() => {
    if (checkpointContent === undefined) return undefined;

    const allToolCalls = treeMessages.filter(
      (message): message is AgentWorkingTreeToolCallMessage => message.type === 'toolCall',
    );
    const currentToolIndex = allToolCalls.findIndex(message => message.id === tool.id);
    const previousToolCalls =
      currentToolIndex >= 0 ? allToolCalls.slice(0, currentToolIndex) : [];
    const relativeFilePath = toRelativePath(filePath);
    const previousEdits = previousToolCalls
      .flatMap(extractEditInfoList)
      .filter(edit => toRelativePath(edit.filePath) === relativeFilePath);
    const beforeContent = applyCumulativeEdits(checkpointContent, previousEdits);

    return computeCheckpointDiff(beforeContent, isFileDelete ? '' : modified, syncDiff);
  }, [
    checkpointContent,
    treeMessages,
    tool.id,
    filePath,
    toRelativePath,
    isFileDelete,
    modified,
    syncDiff,
  ]);

  const diff = asyncDiff ?? syncDiff;
  const canOpenDiff = !isLoading && (!!customFileClick || !isError);
  const canOpenSource = !isLoading;
  const operation: FileActivityOperation = diff?.isDelete
    ? 'delete'
    : diff?.isNew || (isLoading && tool.toolName === 'file_write')
      ? 'create'
      : 'edit';
  const activityStatus: FileActivityStatus = isLoading
    ? 'running'
    : isError
      ? 'error'
      : 'completed';

  const handleOpenDiff = async () => {
    if (!canOpenDiff || !filePath) return;

    if (customFileClick) {
      customFileClick(filePath, { original, modified, toolId: tool.id });
      return;
    }

    const sessionId = session.id;
    const fromCheckpointId = turn?.userCheckpointId;
    if (!sessionId) {
      workspace.layout.openFileEditorTab(filePath, undefined, undefined, {
        fileTreeVisible: false,
      });
      return;
    }
    if (!fromCheckpointId) {
      workspace.layout.openIncrementalDiffInEditor(
        {
          filePath,
          original,
          modified,
          uniqueId: `${tool.id}:${filePath}`,
        },
        { fileTreeVisible: false },
      );
      return;
    }

    const relativeFilePath = toRelativePath(filePath);

    try {
      const checkpointContent = await readCheckpointFileContent(
        project.transport,
        project.key,
        sessionId,
        fromCheckpointId,
        relativeFilePath,
      );
      const allToolCalls = treeMessages.filter(
        (message): message is AgentWorkingTreeToolCallMessage => message.type === 'toolCall',
      );
      const currentToolIndex = allToolCalls.findIndex(message => message.id === tool.id);
      const previousToolCalls =
        currentToolIndex >= 0 ? allToolCalls.slice(0, currentToolIndex) : [];
      const previousEdits = previousToolCalls
        .flatMap(extractEditInfoList)
        .filter(edit => toRelativePath(edit.filePath) === relativeFilePath);
      const cumulativeContent = applyCumulativeEdits(checkpointContent, previousEdits);

      // The visible tool may contain merged display-only diff data. Use the
      // original working-tree tool for the final edit so the editor receives
      // real file content rather than the merged display boundary.
      const sourceTool =
        currentToolIndex >= 0 ? (allToolCalls[currentToolIndex] ?? tool) : tool;
      const currentEdits = extractEditInfoList(sourceTool).filter(
        edit => toRelativePath(edit.filePath) === relativeFilePath,
      );
      const fileModified =
        currentEdits.length > 0
          ? applyCumulativeEdits(cumulativeContent, currentEdits)
          : modified;
      const fileOriginal =
        sourceTool === tool ? cumulativeContent || checkpointContent || original : checkpointContent;

      workspace.layout.openIncrementalDiffInEditor(
        {
          filePath,
          original: fileOriginal,
          modified: fileModified || modified,
          uniqueId: `${tool.id}:${filePath}`,
        },
        { fileTreeVisible: false },
      );
    } catch {
      workspace.layout.openFileEditorTab(filePath, undefined, undefined, {
        fileTreeVisible: false,
      });
    }
  };

  const handleSecondaryAction = () => {
    if (!canOpenSource || !filePath) return;
    if (diff?.isDelete) {
      void handleOpenDiff();
      return;
    }
    if (customRevealFile) {
      customRevealFile(filePath);
      return;
    }

    workspace.layout.openFileEditorTab(filePath, undefined, undefined, {
      fileTreeVisible: false,
    });
  };

  return (
    <FileActivityRow
      filePath={filePath}
      displayName={displayName}
      diff={diff}
      operation={operation}
      status={activityStatus}
      onOpen={canOpenDiff ? () => void handleOpenDiff() : undefined}
      onReveal={canOpenSource ? handleSecondaryAction : undefined}
      revealIcon={actionIcon}
      revealLabel={diff?.isDelete ? t`View Diff` : actionTooltip}
    />
  );
};
