import styled from '@emotion/styled';
import { useLingui } from '@lingui/react';
import { useMemoizedFn } from 'ahooks';
import { useEffect, useState } from 'react';

import { t } from '@lingui/core/macro';
import { Plural, Trans } from '@lingui/react/macro';
import { OpenFileIcon, RollbackLineIcon } from '@verdent/design/icons';
import { Button, IconButton } from '@verdent/design/v2';
import type { DiffStatusMeta } from '@verdent/shared';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';
import { SolidExpandableWithHeader } from '../MessageList/common/SolidExpandableWithHeader';
import {
  DIFF_FILE_ACTION_BUTTON_SIZE,
  DIFF_FILE_ACTION_BUTTON_CLASS_NAME,
  DIFF_FILE_ACTION_ICON_SIZE,
  DIFF_FILE_LINE_CLASS_NAME,
  DiffFileList,
  DiffFileListRow,
} from '../MessageList/tools/file_edit/DiffFileList';
import { FlatFileDiffLine } from '../MessageList/tools/file_edit/FlatFileDiffLine';

interface RestoreCheckpointCardProps {
  sessionId: string;
  checkpointId?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  tips?: string;
  hideDiffFiles?: boolean;
}

type RollbackDiffLoadState =
  | { status: 'skipped' }
  | { status: 'loading'; sessionId: string; checkpointId: string }
  | { status: 'success'; sessionId: string; checkpointId: string; result: DiffStatusMeta }
  | {
      status: 'error';
      sessionId: string;
      checkpointId?: string;
      reason?: 'uncaptured-mutation' | 'load-failed';
    };

export const RestoreCheckpointCard = ({
  sessionId,
  checkpointId,
  onConfirm,
  onCancel,
  tips,
  hideDiffFiles = false,
}: RestoreCheckpointCardProps) => {
  useLingui();
  const defaultTips = t`Review rollback changes: Rolling back will reset your codebase to this point and apply the following changes.`;
  const displayTips = tips || defaultTips;
  const { project, workspace } = useChatMessageContext();
  const projectTransport = project.transport;
  const [diffState, setDiffState] = useState<RollbackDiffLoadState>(() => {
    if (hideDiffFiles) return { status: 'skipped' };
    if (!checkpointId) return { status: 'error', sessionId };
    return { status: 'loading', sessionId, checkpointId };
  });

  useEffect(() => {
    if (hideDiffFiles) {
      setDiffState({ status: 'skipped' });
      return;
    }
    if (!checkpointId) {
      setDiffState({ status: 'error', sessionId });
      return;
    }

    let cancelled = false;
    setDiffState({ status: 'loading', sessionId, checkpointId });

    const fetchRollbackDiff = async () => {
      try {
        const result = await projectTransport.checkpoints.getRollbackDiff(
          sessionId,
          checkpointId,
        );
        if (cancelled) return;
        setDiffState(
          result
            ? { status: 'success', sessionId, checkpointId, result }
            : { status: 'error', sessionId, checkpointId },
        );
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to fetch rollback diff:', error);
        setDiffState({
          status: 'error',
          sessionId,
          checkpointId,
          reason: isUncapturedMutationError(error) ? 'uncaptured-mutation' : 'load-failed',
        });
      }
    };

    void fetchRollbackDiff();

    return () => {
      cancelled = true;
    };
  }, [projectTransport, sessionId, checkpointId, hideDiffFiles]);

  const diffStateMatchesCurrentRequest =
    diffState.status !== 'skipped' &&
    diffState.sessionId === sessionId &&
    diffState.checkpointId === checkpointId;
  const currentDiffState: RollbackDiffLoadState = hideDiffFiles
    ? { status: 'skipped' }
    : !checkpointId
      ? { status: 'error', sessionId }
      : diffStateMatchesCurrentRequest
        ? diffState
        : { status: 'loading', sessionId, checkpointId };
  const canConfirm =
    currentDiffState.status === 'success' || currentDiffState.status === 'skipped';

  const handleConfirm = useMemoizedFn(() => {
    if (!canConfirm) return;
    onConfirm();
  });

  const handleOpenDiff = useMemoizedFn(async (filePath: string) => {
    if (!filePath || !checkpointId) return;
    try {
      const contents = await projectTransport.checkpoints.getRollbackFileContents(
        sessionId,
        checkpointId,
        [filePath],
      );
      if (contents && contents.length > 0) {
        const fileContent = contents[0];
        const fileName = filePath.split('/').pop() || filePath;
        await workspace.layout.openIncrementalDiffInEditor(
          {
            filePath,
            // Swap original and modified to show rollback direction (current → checkpoint)
            original: fileContent.after,
            modified: fileContent.before,
            label: `${fileName} ${t`(Checkpoint ↔ Working Tree)`}`,
            uniqueId: `rollback:${checkpointId}:${filePath}`,
          },
          {
            fileTreeVisible: false,
          },
        );
      }
    } catch (error) {
      console.error('Failed to open diff:', error);
      workspace.layout.openFileEditorTab(filePath, undefined, undefined, {
        fileTreeVisible: false,
      });
    }
  });

  const handleRevealInEditor = useMemoizedFn((filePath: string) => {
    if (!filePath) return;
    workspace.layout.openFileEditorTab(filePath, undefined, undefined, {
      fileTreeVisible: false,
    });
  });

  const diffResult = currentDiffState.status === 'success' ? currentDiffState.result : null;
  const diffFiles = diffResult?.files || [];
  const hasDiffBody = diffFiles.length > 0 || currentDiffState.status === 'error';

  const footerContent = (
    <RestoreFooter>
      <FooterSummary>
        {!hideDiffFiles && currentDiffState.status === 'loading' && (
          <span role='status' aria-live='polite'>
            <Trans>Loading…</Trans>
          </span>
        )}
        {!hideDiffFiles &&
          diffResult?.fileChangesCount != null &&
          diffResult.fileChangesCount > 0 && (
            <Plural
              value={diffResult.fileChangesCount}
              one='# file will be modified'
              other='# files will be modified'
            />
          )}
      </FooterSummary>
      <FooterActions>
        <Button variant='outline' size={28} onPress={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          variant='primary'
          size={28}
          isDisabled={!canConfirm}
          onPress={handleConfirm}
        >
          <Trans>Confirm</Trans>
        </Button>
      </FooterActions>
    </RestoreFooter>
  );

  return (
    <RestoreCard
      className='my-[22px] w-full'
      icon={<RollbackLineIcon size={16} />}
      iconSize={16}
      headerClassName='min-h-[var(--restore-bar-height)] !px-3 !py-1.5'
      labelClassName='!overflow-visible !whitespace-normal !text-clip !text-[14px] !font-[400] !leading-5 !text-black-clear-85-v2'
      label={displayTips}
      hideExpandButton
      isExpanded
      onExpandChange={() => undefined}
      footer={footerContent}
    >
      {hasDiffBody && (
        <RestoreContent data-testid='rollback-diff-body'>
          {currentDiffState.status === 'error' && (
            <DiffStateContainer role='alert' className='text-status-error-error-v2'>
              {currentDiffState.reason === 'uncaptured-mutation' ? (
                <Trans>
                  Some workspace changes were not captured, so this checkpoint cannot be safely
                  restored.
                </Trans>
              ) : (
                <Trans>Failed to load diff</Trans>
              )}
            </DiffStateContainer>
          )}

          {diffFiles.length > 0 && !hideDiffFiles && (
            <DiffFileList
              itemCount={diffFiles.length}
              contentKey={`${checkpointId ?? ''}:${diffFiles.map(file => file.path).join('\u0000')}`}
            >
              {diffFiles.map(file => (
                <DiffFileListRow
                  key={file.path}
                  onActivate={() => handleOpenDiff(file.path)}
                >
                  <FlatFileDiffLine
                    className={DIFF_FILE_LINE_CLASS_NAME}
                    filePath={file.path}
                    displayName={file.path}
                    diff={{
                      insertions: file.additions ?? 0,
                      deletions: file.deletions ?? 0,
                      isNew: file.status === 'A',
                      isDelete: file.status === 'D',
                    }}
                  />
                  <IconButton
                    className={DIFF_FILE_ACTION_BUTTON_CLASS_NAME}
                    tooltip={t`Open in Editor`}
                    icon={<OpenFileIcon size={DIFF_FILE_ACTION_ICON_SIZE} />}
                    size={DIFF_FILE_ACTION_BUTTON_SIZE}
                    onClick={event => {
                      event.stopPropagation();
                      handleRevealInEditor(file.path);
                    }}
                  />
                </DiffFileListRow>
              ))}
              {diffResult?.truncated && (
                <div className='flex w-full items-center justify-center rounded-[8px] px-3 py-2 text-[12px] text-black-clear-45-v2'>
                  <Trans>
                    and {(diffResult.fileChangesCount ?? 0) - diffFiles.length} more files…
                  </Trans>
                </div>
              )}
            </DiffFileList>
          )}
        </RestoreContent>
      )}
    </RestoreCard>
  );
};

function isUncapturedMutationError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('uncaptured mutation');
}

const RestoreCard = styled(SolidExpandableWithHeader)`
  --restore-bar-height: 44px;

  > div {
    border-radius: 12px;
  }
`;

const RestoreContent = styled.div`
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

const RestoreFooter = styled.div`
  display: flex;
  min-height: var(--restore-bar-height);
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
`;

const FooterSummary = styled.span`
  min-width: 0;
  flex: 1;
  color: var(--color-black-clear-45-v2);
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
`;

const FooterActions = styled.div`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
`;

const DiffStateContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  margin: 6px 12px 12px;
  font-size: 14px;
  line-height: 20px;
`;
