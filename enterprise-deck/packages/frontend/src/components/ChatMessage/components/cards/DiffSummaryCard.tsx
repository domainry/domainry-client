import { workspaceContainerRegistry } from '@/services/WorkspaceContainerRegistry';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Tooltip } from '@verdent/design';
import {
  ArrowDownAIcon,
  ArrowUpAIcon,
  CircularPauseIcon,
  Collapse2Icon,
  DiffIcon,
  Expand2Icon,
  ExpandLargeWindowIcon,
  MoreIcon,
  OpenFileIcon,
  RollbackLineIcon,
  WarnLineIcon,
} from '@verdent/design/icons';
import { Button, ButtonGroup, IconButton, ShinyText } from '@verdent/design/v2';
import type {
  ChatTurnData,
  ConversationMessageMetadata,
  DiffStatusMeta,
  TurnBoundaryId,
} from '@verdent/shared';
import {
  CODE_REVIEW_FIX_DETAILS_MARKER,
  CODE_REVIEW_FIX_REQUEST_ID_PREFIX,
  extractCodeReviewFixRequestId,
  isCodeReviewFixRequestText,
  isLegacyTurnBoundaryId,
  messageSerializer,
} from '@verdent/shared/functions';
import debug from 'debug';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appViewModel } from '@/components/AppViewModel';
import { SubtleBadge } from '@/components/common/SubtleBadge';
import { Expandable } from '@/components/Expandable';
import { logEditorPanelClick } from '@/components/MonacoDiffViewer/logEditorPanel';
import {
  ReviewModelDropdown,
  type ReviewSource,
} from '@/components/ReviewModelDropdown/ReviewModelDropdown';
import { appController } from '@/models/AppController';
import { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import { ipcService } from '@/services/IPCService';

import { createTabContextFromProject } from '@/utils/createTabContext';
import { AGENT_WORKING_TREE_SCENES } from '../../context/AgentWorkingTreeContext';
import { useChatTurnItem } from '../../context/ChatTurnItemContenxt';
import { useChatMessageContext } from '../../hooks/useChatMessageContext';
import { generateChangesDisplayName } from '../../utils/fileClickHandler';
import { ProcessDurationLabel } from '../MessageList/assistant-message/ProcessDurationLabel';
import { AssistantTurnModule } from '../MessageList/common/AssistantTurnModule';
import {
  CodeReviewActions,
  type CodeReviewFixStatus,
  type CodeReviewIssue,
  CodeReviewResult,
  type Severity,
} from '../MessageList/tools/code_review_agent/components';
import { WorkingTreeStream } from '../MessageList/tools/code_review_agent/components/WorkingTreeStream';
import {
  DIFF_FILE_ACTION_BUTTON_CLASS_NAME,
  DIFF_FILE_ACTION_BUTTON_SIZE,
  DIFF_FILE_ACTION_ICON_SIZE,
  DIFF_FILE_LINE_CLASS_NAME,
  DIFF_FILE_LIST_CLASS_NAME,
  DIFF_FILE_LIST_FADE_HEIGHT_CLASS_NAME,
  DIFF_FILE_LIST_FADE_STYLE,
  DiffFileList,
  DiffFileListRow,
  isDiffFileListAtBottom,
  shouldFadeDiffFileList,
} from '../MessageList/tools/file_edit/DiffFileList';
import { FlatFileDiffLine } from '../MessageList/tools/file_edit/FlatFileDiffLine';
import { DiffSummaryViewModel } from './DiffSummaryViewModel';
import { logCodeClick } from './logCode';
import {
  createReviewChangesLogContext,
  logReviewChangesClick,
  logReviewChangesDisplay,
  logReviewChangesError,
  ReviewChangesLogContext,
} from './logReviewChanges';
import { parseReviewerReport } from './parseReviewerReport';
import { useOwnedDiffSummaryViewModel } from './useOwnedDiffSummaryViewModel';

const PRIORITY_SEVERITY_MAP: Record<number, Severity> = { 0: 'P0', 1: 'P1', 2: 'P2' };
const stepChangesLog = debug('verdent:step-changes');
const EMPTY_SELECTED_ISSUE_IDS: string[] = [];
const loggedDisplaysBySession = new WeakMap<SessionModel, Set<TurnBoundaryId>>();

export { CODE_REVIEW_FIX_DETAILS_MARKER };

function markDisplayLogged(session: SessionModel, messageId: TurnBoundaryId): boolean {
  let messageIds = loggedDisplaysBySession.get(session);
  if (!messageIds) {
    messageIds = new Set();
    loggedDisplaysBySession.set(session, messageIds);
  }
  if (messageIds.has(messageId)) return false;
  messageIds.add(messageId);
  return true;
}

export const DIFF_SUMMARY_HEADER_CLASS_NAME =
  'group/diff flex min-h-[52px] items-center gap-2 px-3 py-2 transition-colors hover:bg-black-clear-2-v2';
export const DIFF_SUMMARY_ICON_SIZE = 20;
export const DIFF_SUMMARY_ACTION_BUTTON_SIZE = 24 as const;
export const DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME = DIFF_FILE_ACTION_BUTTON_CLASS_NAME;
export const DIFF_SUMMARY_EXPAND_ICON_CLASS_NAME = '[&>path]:fill-opacity-100';
export const DIFF_SUMMARY_TOGGLE_ICON_CLASS_NAME = 'shrink-0 text-black-clear-85-v2';
export const DIFF_SUMMARY_FILE_LIST_CLASS_NAME = DIFF_FILE_LIST_CLASS_NAME;
export const DIFF_SUMMARY_FILE_LINE_CLASS_NAME = DIFF_FILE_LINE_CLASS_NAME;
export const DIFF_SUMMARY_FILE_LIST_OVERFLOW_CLASS_NAME =
  DIFF_FILE_LIST_FADE_HEIGHT_CLASS_NAME;
export const DIFF_SUMMARY_FILE_LIST_FADE_STYLE = DIFF_FILE_LIST_FADE_STYLE;
export const DIFF_SUMMARY_STATS_CLASS_NAME =
  'flex items-center gap-1 font-jetbrains-mono text-[11px] font-[500] leading-4';
export const DIFF_SUMMARY_REVIEWER_BUTTON_SIZE = 28 as const;
export const DIFF_SUMMARY_REVIEWER_CLASS_NAME =
  'flex w-fit max-w-full min-w-0 shrink [&>button:first-child]:min-w-0 [&>button:first-child]:flex-1 [&>button:first-child]:overflow-hidden [&>*:last-child]:shrink-0 [&>button:not(:first-child)]:!border-l-0';
export const DIFF_SUMMARY_REVIEWER_BUTTON_CLASS_NAME =
  '!min-w-0 flex-1 overflow-hidden !font-normal [&_*]:!font-normal';
export const DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME =
  'block w-full min-w-0 overflow-hidden whitespace-nowrap leading-none';
export const DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME =
  'block w-full min-w-0 overflow-hidden whitespace-nowrap leading-none !text-inherit';
export const DIFF_SUMMARY_REVIEWER_STOP_ICON_SIZE = 13;
export const DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME =
  'text-[14px] leading-[22px] text-black-clear-45-v2';
export const DIFF_SUMMARY_REVIEW_SECTION_CLASS_NAME =
  'border-t-[0.5px] border-border-clear-10-6-v2 px-3';
export const DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME =
  'flex min-h-10 items-center justify-between gap-2 px-1 py-2';
export const DIFF_SUMMARY_REVIEW_STATUS_BUTTON_CLASS_NAME =
  'min-w-0 flex-1 text-left enabled:cursor-pointer';
export const DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME =
  'min-w-0 truncate text-[14px] font-normal leading-[22px] text-black-clear-45-v2';
export const DIFF_SUMMARY_REVIEW_CONTENT_MAX_HEIGHT = 400;
export const DIFF_SUMMARY_REVIEW_TOGGLE_BUTTON_SIZE = 24 as const;
export const DIFF_SUMMARY_REVIEW_TOGGLE_ICON_SIZE = 14;
export const DIFF_SUMMARY_REVIEW_TOGGLE_ICON_CLASS_NAME = 'text-black-clear-65-v2';

export function getCodeReviewErrorReason(detail: string | null): string {
  const normalizedDetail = detail?.trim() ?? '';
  if (/overloaded_error|\boverloaded\b/i.test(normalizedDetail)) {
    return t`The selected review model is temporarily overloaded. Please try again.`;
  }
  if (/did not return any progress|initial_content_timeout/i.test(normalizedDetail)) {
    return t`The Reviewer did not return any progress. Please try again.`;
  }
  if (/without producing a review report|empty_review_output/i.test(normalizedDetail)) {
    return t`The Reviewer finished without producing a review report. Please try again.`;
  }
  if (/rate.?limit|too many requests|LLM_RATE_LIMIT_EXCEEDED|\b429\b/i.test(normalizedDetail)) {
    return t`The selected review model has reached its rate limit. Please try again.`;
  }
  if (!normalizedDetail || /^code review failed(?:\s*\([^)]*\))?$/i.test(normalizedDetail)) {
    return t`The review could not be completed. Please try again.`;
  }

  const nestedMessage = normalizedDetail.match(/"message"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/i)?.[1];
  const reason = nestedMessage ?? normalizedDetail.split('\n', 1)[0];
  return reason.replace(/\\n/g, ' ').replace(/\\"/g, '"').replace(/\s+/g, ' ').trim();
}

export type DiffSummaryFixStatus = CodeReviewFixStatus;
export type DiffSummaryFixRunStatus =
  | 'not-started'
  | 'running'
  | 'stopped'
  | 'succeeded'
  | 'failed';

type PersistCodeReviewSelection = (
  selectedIssueIds: string[],
  status: 'pending' | 'done' | 'stopped' | null,
  fixRequestedAt?: number,
  fixRequestId?: string,
) => Promise<void>;

function settleCodeReviewFixRun({
  fixRunStatus,
  isFixing,
  selectedIssueIds,
  persistedFixRequestId,
  sessionId,
  logContext,
  persistSelection,
  setFixStatus,
}: {
  fixRunStatus: DiffSummaryFixRunStatus;
  isFixing: boolean;
  selectedIssueIds: string[];
  persistedFixRequestId?: string;
  sessionId: string;
  logContext: ReviewChangesLogContext;
  persistSelection: PersistCodeReviewSelection;
  setFixStatus: React.Dispatch<React.SetStateAction<DiffSummaryFixStatus>>;
}) {
  if (!isFixing || fixRunStatus === 'not-started' || fixRunStatus === 'running') return;

  let persistence: Promise<void>;
  if (fixRunStatus === 'succeeded') {
    setFixStatus('fixed');
    persistence = persistSelection(
      selectedIssueIds,
      'done',
      undefined,
      persistedFixRequestId,
    );
  } else if (fixRunStatus === 'stopped') {
    setFixStatus('stopped');
    persistence = persistSelection(
      selectedIssueIds,
      'stopped',
      undefined,
      persistedFixRequestId,
    );
  } else {
    setFixStatus('pending');
    persistence = persistSelection(selectedIssueIds, null);
  }

  void persistence.catch(error => {
    logReviewChangesError(logContext, 'codereview_fix', error, {
      session_id: sessionId,
      issues_count: selectedIssueIds.length,
    });
  });
}

interface CodeReviewFixSummaryLabels {
  fix: string;
  selectedIssues: string;
}

const DEFAULT_CODE_REVIEW_FIX_SUMMARY_LABELS: CodeReviewFixSummaryLabels = {
  fix: 'Fix',
  selectedIssues: 'selected issues',
};

function compactCodeReviewFixTitle(title: string): string {
  return title
    .replace(/^\s*(?:\[P[0-2]\]|P[0-2]\s*[:：-])\s*/i, '')
    .replace(
      /^(?:fix|repair|resolve|correct|prevent|avoid|restore|improve|preserve|remove|add|update|handle|ensure)(?:\s+|[:：-]\s*)/i,
      '',
    )
    .replace(
      /^(?:修复|解决|纠正|防止|避免|恢复|改进|保留|删除|添加|更新|处理|确保)\s*[:：-]?\s*/,
      '',
    )
    .replace(/\s+/g, ' ')
    .replace(/[\s,，;；。]+$/u, '')
    .trim();
}

export function buildCodeReviewFixDisplayText(
  selectedIssues: Pick<CodeReviewIssue, 'severity' | 'title'>[],
  labels: CodeReviewFixSummaryLabels = DEFAULT_CODE_REVIEW_FIX_SUMMARY_LABELS,
): string {
  const severityCounts: Record<Severity, number> = { P0: 0, P1: 0, P2: 0 };
  for (const issue of selectedIssues) severityCounts[issue.severity]++;

  const severitySummary = (['P0', 'P1', 'P2'] as const)
    .filter(severity => severityCounts[severity] > 0)
    .map(severity => `${severity}: ${severityCounts[severity]}`)
    .join(' · ');
  const issueLines = (['P0', 'P1', 'P2'] as const)
    .flatMap(severity => selectedIssues.filter(issue => issue.severity === severity))
    .map(issue => compactCodeReviewFixTitle(issue.title))
    .filter(Boolean)
    .map(title => `${labels.fix} ${title}`);
  const issueSummary =
    issueLines.length > 0 ? issueLines.join('\n') : `${labels.fix} ${labels.selectedIssues}`;

  return [severitySummary, issueSummary].filter(Boolean).join('\n');
}

export function getDiffSummaryFixStatus(
  hasFixContent: boolean,
  status: DiffSummaryFixStatus,
): DiffSummaryFixStatus | null {
  if (!hasFixContent) return null;
  return status;
}

export function buildCodeReviewSelectionMetadata(
  metadata: ConversationMessageMetadata | null | undefined,
  selectedIssueIds: string[],
  status: 'pending' | 'done' | 'stopped' | null,
  fixRequestedAt?: number,
  fixRequestId?: string,
): ConversationMessageMetadata | null {
  if (!metadata?.stepChangesCodeReview) return null;
  const {
    userPendingStatus: _userPendingStatus,
    fixRequestedAt: _fixRequestedAt,
    fixRequestId: _fixRequestId,
    ...codeReviewMetadata
  } = metadata.stepChangesCodeReview;

  return {
    ...metadata,
    stepChangesCodeReview: {
      ...codeReviewMetadata,
      selectedIssueIds: [...selectedIssueIds],
      ...(status ? { userPendingStatus: status } : {}),
      ...(status === 'pending' && fixRequestedAt !== undefined ? { fixRequestedAt } : {}),
      ...(status && fixRequestId ? { fixRequestId } : {}),
    },
  };
}

export function buildCodeReviewFixRequest(
  displayText: string,
  issueDetails: string,
  fixRequestId?: string,
): string {
  const requestIdentity = fixRequestId
    ? `\n${CODE_REVIEW_FIX_REQUEST_ID_PREFIX} ${fixRequestId}`
    : '';
  return `${displayText}\n---\n${CODE_REVIEW_FIX_DETAILS_MARKER}${requestIdentity}\nFix the following selected code review issues:\n\n${issueDetails}`;
}

function isCodeReviewFixTurn(turn: ChatTurnData, fixRequestId?: string): boolean {
  if (!turn.userMessage) return false;
  const text = messageSerializer.userMessageToText(turn.userMessage);
  if (!isCodeReviewFixRequestText(text)) return false;
  return !fixRequestId || extractCodeReviewFixRequestId(text) === fixRequestId;
}

export function getDiffSummaryFixRunStatus(
  turns: ChatTurnData[],
  reviewStatusMessageId: TurnBoundaryId | null | undefined,
  fixRequestedAt: number | undefined,
  fixRequestId?: string,
): DiffSummaryFixRunStatus {
  if (
    reviewStatusMessageId == null ||
    (fixRequestedAt === undefined && fixRequestId === undefined)
  ) {
    return 'not-started';
  }

  const reviewTurnIndex = turns.findIndex(
    currentTurn => currentTurn.statusMessageId === reviewStatusMessageId,
  );
  if (reviewTurnIndex === -1) return 'not-started';

  let fixTurn: ChatTurnData | undefined;
  for (let index = turns.length - 1; index > reviewTurnIndex; index--) {
    const candidate = turns[index];
    if (
      candidate &&
      (fixRequestedAt === undefined ||
        (candidate.userMessageTimestamp ?? 0) >= fixRequestedAt) &&
      isCodeReviewFixTurn(candidate, fixRequestId)
    ) {
      fixTurn = candidate;
      break;
    }
  }
  if (!fixTurn) return 'not-started';
  if (fixTurn.wip || fixTurn.turnResult?.statusCode === 'pending') return 'running';
  if (
    fixTurn.turnResult?.statusCode === 'stop' ||
    fixTurn.turnResult?.statusCode === 'interrupt'
  ) {
    return 'stopped';
  }
  return fixTurn.turnResult?.statusCode === 'success' ? 'succeeded' : 'failed';
}

export function groupDiffFiles<T extends { path: string }>(files: T[]) {
  return files.reduce<{ markdownFiles: T[]; otherFiles: T[] }>(
    (groups, file) => {
      if (/\.md$/i.test(file.path)) {
        groups.markdownFiles.push(file);
      } else {
        groups.otherFiles.push(file);
      }
      return groups;
    },
    { markdownFiles: [], otherFiles: [] },
  );
}

export function getDiscardableDiffFilePaths(
  files: Array<{ path: string; mixedOwnership?: boolean }>,
) {
  return groupDiffFiles(files)
    .otherFiles.filter(file => !file.mixedOwnership)
    .map(file => file.path);
}

export function getRollbackFilePathExt(filePaths: string[]) {
  return filePaths.join(',');
}

export function getDiffFileTotals(
  files: Array<{ additions?: number; deletions?: number }>,
) {
  return files.reduce<{ additions: number; deletions: number }>(
    (totals, file) => ({
      additions: totals.additions + (file.additions ?? 0),
      deletions: totals.deletions + (file.deletions ?? 0),
    }),
    { additions: 0, deletions: 0 },
  );
}

export function getDiffSummaryReviewerLabel(
  multiModel: boolean,
  labels: { single: string; multi: string },
): string {
  return multiModel ? labels.multi : labels.single;
}

export function shouldFadeDiffSummaryFileList(fileCount: number): boolean {
  return shouldFadeDiffFileList(fileCount);
}

export function isDiffSummaryFileListAtBottom(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
): boolean {
  return isDiffFileListAtBottom(scrollTop, clientHeight, scrollHeight);
}

interface DiffSummaryCardProps {
  messageId: TurnBoundaryId;
  project: ProjectModel;
  diffStatus: DiffStatusMeta | null;
  isLatestTurn: boolean;
}

export const DiffSummaryCard = observer((props: DiffSummaryCardProps) => {
  const { session, project } = useChatMessageContext();
  const turn = useChatTurnItem();
  const statusMessageId = turn?.statusMessageId ?? null;
  const userMessageId = turn?.userMessageId ?? null;
  const viewModel = useOwnedDiffSummaryViewModel(
    () =>
      new DiffSummaryViewModel(
        session,
        project,
        statusMessageId,
        userMessageId,
        turn?.metadata,
      ),
    [session, project, statusMessageId, userMessageId, props.diffStatus?.fileChangesCount],
  );

  if (!viewModel) return null;

  return <DiffSummaryCardContent {...props} viewModel={viewModel} />;
});

const DiffSummaryCardContent = observer(({
  messageId,
  project,
  diffStatus,
  isLatestTurn,
  viewModel,
}: DiffSummaryCardProps & { viewModel: DiffSummaryViewModel }) => {
  useLingui();
  const { session, workspace } = useChatMessageContext();
  const reviewerEnabled = window.praxisReview?.available() || appController.isReviewerEnabled;
  const turn = useChatTurnItem();
  const userMessageId = turn?.userMessageId;
  const statusMessageId = turn?.statusMessageId;

  const { userModels, defaultModels, multiModel: configuredMulti, useDefault } = appController.reviewerConfig;
  const multiModel = !window.praxisReview?.available() && configuredMulti;
  useEffect(() => {
    setReviewSource(useDefault ? 'default' : 'user');
  }, [useDefault]);
  const [reviewSource, setReviewSource] = useState<ReviewSource>(useDefault ? 'default' : 'user');
  const currentModels = reviewSource === 'user' ? userModels : defaultModels;
  viewModel.reviewModelOverride = multiModel ? currentModels.join(',') : (currentModels[0] ?? '');

  const logContext = useMemo(
    () => createReviewChangesLogContext(session, project, workspace),
    [session, project, workspace],
  );

  const nodeId = `diff-summary-card-${messageId}-codeReview`;

  const subSessionId = turn?.metadata?.stepChangesCodeReview?.subSessionId;

  useEffect(() => {
    if (subSessionId) {
      viewModel.restoreFromHistory(subSessionId);
    }
  }, [viewModel, subSessionId]);

  const handleDiffClick = async (targetFile?: string) => {
    const sessionId = session.id;
    const layout = project.activeSessionLayout;
    if (!sessionId || !layout) return;
    let fromCheckpointId = turn?.userCheckpointId;
    let toCheckpointId = turn?.statusCheckpointId;
    stepChangesLog('[card-click] %o', {
      sessionId,
      projectId: project.id,
      workspaceId: project.activeWorkspace?.id,
      messageId,
      userMessageId,
      statusMessageId,
      fromCheckpointId,
      toCheckpointId,
      targetFile,
      diffStatusFileChangesCount: diffStatus?.fileChangesCount,
      diffStatusFilesCount: diffStatus?.files?.length,
    });
    // turn 上的 checkpointId 可能因 race（checkpoint 事件与 snapshot 交错）暂时缺失。
    // 此时回退到后端按 userMessageId/statusMessageId 从 DB 精确解析，避免用户必须
    // 刷新会话才能点开 diff。
    if ((!fromCheckpointId || !toCheckpointId) && userMessageId && statusMessageId) {
      try {
        stepChangesLog('[resolve-checkpoints:start] %o', {
          sessionId,
          userMessageId,
          statusMessageId,
        });
        const resolved = await project.transport.sessions.getTurnCheckpointIds(
          sessionId,
          userMessageId,
          statusMessageId,
        );
        stepChangesLog('[resolve-checkpoints:done] %o', {
          sessionId,
          userMessageId,
          statusMessageId,
          resolved,
        });
        if (resolved) {
          fromCheckpointId = fromCheckpointId ?? resolved.fromCheckpointId;
          toCheckpointId = toCheckpointId ?? resolved.toCheckpointId;
        }
      } catch (error) {
        stepChangesLog('[resolve-checkpoints:error] %o', {
          sessionId,
          userMessageId,
          statusMessageId,
          error,
        });
        console.error('Failed to resolve turn checkpoint ids:', error);
      }
    }
    if (fromCheckpointId && toCheckpointId) {
      logEditorPanelClick({ page: 'step_changes', target: 'open_in_editor' });
      logCodeClick(logContext, 'open_in_editor');
      const displayName = generateChangesDisplayName(messageId, project);
      const context = createTabContextFromProject(project);
      stepChangesLog('[open-editor] %o', {
        sessionId,
        projectId: context.projectId,
        workspaceId: project.activeWorkspace?.id,
        fromCheckpointId,
        toCheckpointId,
        targetFile,
        displayName,
      });
      layout.openChangesInEditor(
        sessionId,
        context,
        fromCheckpointId,
        toCheckpointId,
        targetFile,
        undefined,
        displayName,
        undefined,
        { fileTreeVisible: false },
      );
    } else {
      stepChangesLog('[open-editor:missing-checkpoints] %o', {
        sessionId,
        messageId,
        userMessageId,
        statusMessageId,
        fromCheckpointId,
        toCheckpointId,
      });
    }
  };

  const handleOpenSourceFile = (filePath: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!filePath) return;
    const anchorWs = project.activeWorkspace;
    if (!anchorWs) return;
    const layout = anchorWs.layout;

    if (workspace.id !== anchorWs.id) {
      layout.openPanelByType('detailPanel', { fileTreeVisible: false });
      layout.setDetailPanelActiveTab('editor');
      const services = workspaceContainerRegistry.get(anchorWs.key);
      const editorService = services?.editorService;
      if (editorService) {
        const absolutePath = `${workspace.path}/${filePath}`;
        editorService.openExternalFile(absolutePath);
      }
      return;
    }

    // This row action always opens the working-tree source file. Diff and preview
    // navigation are handled by the file row and dedicated preview actions.
    layout.openFileEditorTab(filePath, undefined, undefined, {
      fileTreeVisible: false,
    });
  };

  const handleWorkingTreeToggle = useCallback(async () => {
    const workingTree = viewModel.workingTree;
    const toolReqId = viewModel.workingTreeToolReqId;
    if (!workingTree || !toolReqId) return;

    const anchorWorkspace = project.activeWorkspace;
    if (!anchorWorkspace) return;
    const layout = anchorWorkspace.layout;

    await layout.openSubagentEditorTab(
      {
        toolReqId,
        sessionId: session.id,
        subagentName: 'Code Reviewer',
        workingTree,
        scene: AGENT_WORKING_TREE_SCENES.CODE_REVIEW,
      },
      { fileTreeVisible: false },
    );
  }, [
    project,
    session.id,
    viewModel.workingTree,
    viewModel.workingTreeToolReqId,
  ]);

  const submitReviewData = viewModel.submitReviewData;
  const submitReviewInput = submitReviewData?.toolInput;
  const codeReviewSummary = submitReviewInput?.overall_explanation ?? '';
  const fallbackReviewerReport = submitReviewData ? '' : viewModel.reviewerReport;
  const parsedReviewerReport = useMemo(
    () =>
      fallbackReviewerReport
        ? parseReviewerReport(fallbackReviewerReport)
        : { summary: '', issues: [] },
    [fallbackReviewerReport],
  );
  const displayedReviewSummary =
    codeReviewSummary ||
    parsedReviewerReport.summary ||
    (parsedReviewerReport.issues.length === 0 ? fallbackReviewerReport : '');
  const findings = submitReviewInput?.findings;

  const codeReviewIssues: CodeReviewIssue[] = useMemo(() => {
    if (!Array.isArray(findings)) {
      return parsedReviewerReport.issues.map(issue => ({
        ...issue,
        filePath:
          issue.filePath && !/^(?:[A-Za-z]:[\\/]|\/)/.test(issue.filePath)
            ? `${workspace.path.replace(/[\\/]$/, '')}/${issue.filePath}`
            : issue.filePath,
      }));
    }
    return findings.map((finding, index) => ({
      id: `finding-${index}`,
      severity: PRIORITY_SEVERITY_MAP[finding.priority] ?? 'P2',
      title: finding.title,
      description: finding.body,
      file: finding.code_location?.absolute_file_path?.split('/').pop() ?? '',
      filePath: finding.code_location?.absolute_file_path ?? '',
      lineRange: finding.code_location?.line_range
        ? `${finding.code_location.line_range.start}-${finding.code_location.line_range.end}`
        : '',
      confidenceScore: finding.confidence_score,
    }));
  }, [findings, parsedReviewerReport.issues, workspace.path]);

  const persistedSelectedIssueIds =
    turn?.metadata?.stepChangesCodeReview?.selectedIssueIds ?? EMPTY_SELECTED_ISSUE_IDS;
  const [checkedIds, setCheckedIds] = useState<Set<string>>(
    () => new Set(persistedSelectedIssueIds),
  );
  const [isCodeReviewCollapsed, setIsCodeReviewCollapsed] = useState(() => !isLatestTurn);
  const [areOtherFilesExpanded, setAreOtherFilesExpanded] = useState(false);
  const [areOtherFilesDiscarded, setAreOtherFilesDiscarded] = useState(false);
  const groupedDiffFiles = useMemo(() => {
    const groupedFiles = groupDiffFiles(diffStatus?.files ?? []);
    return areOtherFilesDiscarded
      ? {
          ...groupedFiles,
          otherFiles: groupedFiles.otherFiles.filter(file => file.mixedOwnership),
        }
      : groupedFiles;
  }, [areOtherFilesDiscarded, diffStatus?.files]);
  const diffTotals = useMemo(
    () => getDiffFileTotals(groupedDiffFiles.otherFiles),
    [groupedDiffFiles.otherFiles],
  );
  const discardableDiffFilePaths = useMemo(
    () => getDiscardableDiffFilePaths(diffStatus?.files ?? []),
    [diffStatus?.files],
  );
  const discardTurnFiles = useCallback(
    async (filePaths: string[]): Promise<boolean> => {
      let fromCheckpointId = turn?.userCheckpointId;
      let toCheckpointId = turn?.statusCheckpointId;
      if ((!fromCheckpointId || !toCheckpointId) && userMessageId && statusMessageId) {
        const resolved = await project.transport.sessions.getTurnCheckpointIds(
          session.id,
          userMessageId,
          statusMessageId,
        );
        fromCheckpointId = resolved?.fromCheckpointId;
        toCheckpointId = resolved?.toCheckpointId;
      }
      if (!fromCheckpointId || !toCheckpointId || !statusMessageId) {
        appViewModel.showErrorToast(
          'Failed to discard turn changes',
          new Error('Checkpoint range is unavailable for this turn'),
        );
        return false;
      }
      try {
        await project.transport.checkpoints.restoreCheckpoint(
          session.id,
          fromCheckpointId,
          statusMessageId,
          {
            mode: 'selected-files',
            expectedCheckpointId: toCheckpointId,
            filePaths,
          },
        );
        return true;
      } catch (error) {
        appViewModel.showErrorToast('Failed to discard turn changes', error);
        return false;
      }
    },
    [
      project,
      session.id,
      statusMessageId,
      turn?.statusCheckpointId,
      turn?.userCheckpointId,
      userMessageId,
    ],
  );
  const displayedFileCount = diffStatus?.files
    ? groupedDiffFiles.otherFiles.length
    : (diffStatus?.fileChangesCount ?? 0);
  const canExpandChanges =
    groupedDiffFiles.otherFiles.length > 0 || Boolean(diffStatus?.truncated);
  const handleDiscardOtherFiles = useCallback(async () => {
    const files = discardableDiffFilePaths;
    if (files.length === 0) return;
    logReviewChangesClick(logContext, 'codereview_rollback', {
      message_id: messageId,
      roll_back_filepath: getRollbackFilePathExt(files),
    });
    const confirmed = await ipcService.fileExplorer.confirmDiscardChanges(files.length);
    if (!confirmed) return;
    if (!(await discardTurnFiles(files))) return;
    if (isLegacyTurnBoundaryId(statusMessageId)) {
      const latestMetadata = await project.transport.messages.findMetadata(statusMessageId);
      const checkpoint = latestMetadata?.checkpoint ?? diffStatus;
      if (checkpoint) {
        const discardedPaths = new Set(files);
        const nextMetadata = {
          ...latestMetadata,
          checkpoint: {
            ...checkpoint,
            files: checkpoint.files?.filter(file => !discardedPaths.has(file.path)),
            fileChangesCount: Math.max(0, checkpoint.fileChangesCount - files.length),
          },
        };
        await project.transport.messages.updateMetadata(statusMessageId, nextMetadata);
        session.updateTurnMetadataByStatusMessageId(statusMessageId, nextMetadata);
      }
    }
    setAreOtherFilesDiscarded(true);
  }, [diffStatus, discardableDiffFilePaths, discardTurnFiles, session, statusMessageId]);

  const handleDiscardSingleFile = useCallback(
    async (filePath: string) => {
      if (
        diffStatus?.files?.some(file => file.path === filePath && file.mixedOwnership)
      ) {
        return;
      }
      logReviewChangesClick(logContext, 'codereview_rollback', {
        message_id: messageId,
        roll_back_filepath: filePath,
      });
      const confirmed = await ipcService.fileExplorer.confirmDiscardChanges(1);
      if (!confirmed) return;
      if (!(await discardTurnFiles([filePath]))) return;
      if (isLegacyTurnBoundaryId(statusMessageId)) {
        const latestMetadata = await project.transport.messages.findMetadata(statusMessageId);
        const checkpoint = latestMetadata?.checkpoint ?? diffStatus;
        if (checkpoint) {
          const nextMetadata = {
            ...latestMetadata,
            checkpoint: {
              ...checkpoint,
              files: checkpoint.files?.filter(file => file.path !== filePath),
              fileChangesCount: Math.max(0, checkpoint.fileChangesCount - 1),
            },
          };
          await project.transport.messages.updateMetadata(statusMessageId, nextMetadata);
          session.updateTurnMetadataByStatusMessageId(statusMessageId, nextMetadata);
        }
      }
    },
    [diffStatus, discardTurnFiles, session, statusMessageId],
  );

  const handleToggleCheck = useCallback((id: string) => {
    setCheckedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const severityCounts = useMemo(() => {
    const counts = { P0: 0, P1: 0, P2: 0 };
    codeReviewIssues.forEach(issue => {
      counts[issue.severity]++;
    });
    return counts;
  }, [codeReviewIssues]);

  // CodeReviewResult internal isGenerating: submitReviewData exists but issues/summary not yet available
  const isResultGenerating =
    submitReviewData &&
    !displayedReviewSummary &&
    codeReviewIssues.length === 0 &&
    (submitReviewData.toolStatus === 'streaming' || submitReviewData.toolStatus === 'calling');
  const hasReviewResult = Boolean(
    codeReviewIssues.length > 0 || displayedReviewSummary,
  );
  const shouldRenderReviewWorkStatus = Boolean(
    viewModel.workingTree || (!viewModel.isGenerating && hasReviewResult),
  );
  const shouldRenderCompletedReviewWorkStatus =
    shouldRenderReviewWorkStatus && !viewModel.isGenerating;
  const shouldRenderReviewResult = Boolean(
    !viewModel.isGenerating && (hasReviewResult || shouldRenderCompletedReviewWorkStatus),
  );
  const shouldRenderReviewActions = Boolean(
    !viewModel.isGenerating && codeReviewIssues.length > 0,
  );
  const hasExpandedReviewContent = Boolean(
    viewModel.workingTree || shouldRenderReviewResult,
  );
  const hasLiveReviewContent = Boolean(
    viewModel.isGenerating && viewModel.workingTree,
  );

  const submitReviewToolId = submitReviewData?.id;
  const persistedFixStatus = turn?.metadata?.stepChangesCodeReview?.userPendingStatus;
  const persistedFixRequestedAt = turn?.metadata?.stepChangesCodeReview?.fixRequestedAt;
  const persistedFixRequestId = turn?.metadata?.stepChangesCodeReview?.fixRequestId;
  const [fixStatus, setFixStatus] = useState<DiffSummaryFixStatus>(() =>
    persistedFixStatus === 'done'
      ? 'fixed'
      : persistedFixStatus === 'stopped'
        ? 'stopped'
      : persistedFixStatus === 'pending'
        ? 'fixing'
        : 'pending',
  );
  const isFixing = fixStatus === 'fixing';
  const isFixDone = fixStatus === 'fixed';
  const previousReviewIdRef = useRef(subSessionId);
  const previousHasLiveReviewContentRef = useRef(false);

  useEffect(() => {
    setIsCodeReviewCollapsed(!isLatestTurn);
  }, [isLatestTurn]);

  useEffect(() => {
    if (!previousHasLiveReviewContentRef.current && hasLiveReviewContent) {
      setIsCodeReviewCollapsed(false);
    }
    previousHasLiveReviewContentRef.current = hasLiveReviewContent;
  }, [hasLiveReviewContent]);

  useEffect(() => {
    if (persistedSelectedIssueIds.length > 0) {
      setCheckedIds(new Set(persistedSelectedIssueIds));
    }
    setFixStatus(
      persistedFixStatus === 'done'
        ? 'fixed'
        : persistedFixStatus === 'stopped'
          ? 'stopped'
        : persistedFixStatus === 'pending'
          ? 'fixing'
          : 'pending',
    );
  }, [persistedFixStatus, persistedSelectedIssueIds]);

  useEffect(() => {
    if (previousReviewIdRef.current === subSessionId) return;
    previousReviewIdRef.current = subSessionId;
    setCheckedIds(new Set(persistedSelectedIssueIds));
    setFixStatus(
      persistedFixStatus === 'done'
        ? 'fixed'
        : persistedFixStatus === 'stopped'
          ? 'stopped'
        : persistedFixStatus === 'pending'
          ? 'fixing'
          : 'pending',
    );
  }, [persistedFixStatus, persistedSelectedIssueIds, subSessionId]);

  const persistCodeReviewSelection = useCallback(
    async (
      selectedIssueIds: string[],
      status: 'pending' | 'done' | 'stopped' | null,
      fixRequestedAt?: number,
      fixRequestId?: string,
    ) => {
      const currentStatusMessageId = turn?.statusMessageId;
      if (currentStatusMessageId == null) {
        throw new Error('Missing status message for code review selection');
      }

      const liveMetadata = isLegacyTurnBoundaryId(currentStatusMessageId)
        ? ((await project.transport.messages.findMetadata(currentStatusMessageId)) ??
          turn?.metadata)
        : (session.chatTurns.find(
            currentTurn => currentTurn.statusMessageId === currentStatusMessageId,
          )?.metadata ?? turn?.metadata);
      const nextMetadata = buildCodeReviewSelectionMetadata(
        liveMetadata,
        selectedIssueIds,
        status,
        fixRequestedAt,
        fixRequestId,
      );
      if (!nextMetadata) {
        throw new Error('Missing code review metadata for selection');
      }

      if (isLegacyTurnBoundaryId(currentStatusMessageId)) {
        await project.transport.messages.updateMetadata(currentStatusMessageId, nextMetadata);
      }
      session.updateTurnMetadataByStatusMessageId(currentStatusMessageId, nextMetadata);
    },
    [project, session, turn?.metadata, turn?.statusMessageId],
  );

  const fixRunStatus = isFixing
    ? getDiffSummaryFixRunStatus(
        session.chatTurns,
        turn?.statusMessageId,
        persistedFixRequestedAt,
        persistedFixRequestId,
      )
    : 'not-started';

  const displayedFixStatus: DiffSummaryFixStatus =
    fixStatus === 'fixing' && session.stopping
      ? 'stopping'
      : fixStatus === 'fixing' && fixRunStatus === 'stopped'
        ? 'stopped'
        : fixStatus;

  useEffect(() => {
    settleCodeReviewFixRun({
      fixRunStatus,
      isFixing,
      selectedIssueIds: [...persistedSelectedIssueIds],
      persistedFixRequestId,
      sessionId: session.id,
      logContext,
      persistSelection: persistCodeReviewSelection,
      setFixStatus,
    });
  }, [
    fixRunStatus,
    isFixing,
    logContext,
    persistCodeReviewSelection,
    persistedFixRequestId,
    persistedSelectedIssueIds,
    session.id,
  ]);

  const handleToggleAll = useCallback(() => {
    setCheckedIds(prev => {
      if (prev.size === codeReviewIssues.length) {
        return new Set();
      }
      return new Set(codeReviewIssues.map(i => i.id));
    });
  }, [codeReviewIssues]);

  const handleFix = useCallback(async () => {
    if (
      !session ||
      checkedIds.size === 0 ||
      isFixing ||
      isFixDone ||
      session.stopping
    ) {
      return;
    }
    logReviewChangesClick(logContext, 'codereview_fix');

    const selectedIssues = codeReviewIssues.filter(issue => checkedIds.has(issue.id));
    const selectedIssueIds = selectedIssues.map(issue => issue.id);
    const displayText = buildCodeReviewFixDisplayText(selectedIssues, {
      fix: t`Fix`,
      selectedIssues: t`selected issues`,
    });
    const issueDetails = selectedIssues
      .map(
        issue =>
          `Title: ${issue.title}\nFile: ${issue.filePath}\nLines: ${issue.lineRange}\nIssue: ${issue.description}`,
      )
      .join('\n\n---\n\n');
    const fixRequestedAt = Date.now();
    const fixRequestId = globalThis.crypto.randomUUID();
    const fixContent = buildCodeReviewFixRequest(displayText, issueDetails, fixRequestId);

    try {
      setFixStatus('fixing');
      await persistCodeReviewSelection(
        selectedIssueIds,
        'pending',
        fixRequestedAt,
        fixRequestId,
      );
      if (submitReviewToolId) {
        await session.approveFix(submitReviewToolId, fixContent);
      } else {
        await session.requestReviewFix(fixContent);
      }
    } catch (error) {
      setFixStatus('pending');
      try {
        await persistCodeReviewSelection(selectedIssueIds, null);
      } catch (cleanupError) {
        logReviewChangesError(logContext, 'codereview_fix', cleanupError, {
          session_id: session.id,
          issues_count: checkedIds.size,
        });
      }
      logReviewChangesError(logContext, 'codereview_fix', error, {
        session_id: session.id,
        issues_count: checkedIds.size,
      });
      appViewModel.showErrorToast(t`Failed to fix issues`, error);
    }
  }, [
    session,
    checkedIds,
    codeReviewIssues,
    submitReviewToolId,
    isFixing,
    isFixDone,
    persistCodeReviewSelection,
    session.stopping,
  ]);

  const handleFileLocationClick = useCallback(
    async (filePath: string, lineRange: string) => {
      if (!filePath) return;

      const anchorWs = project.activeWorkspace;
      if (!anchorWs) return;
      const layout = anchorWs.layout;

      layout.openPanelByType('detailPanel', { fileTreeVisible: false });
      layout.setDetailPanelActiveTab('editor');

      const services = workspaceContainerRegistry.get(anchorWs.key);
      if (!services) return;

      const { editorService } = services;

      const lineParts = lineRange.split('-');
      const lineNumber = lineParts[0] ? parseInt(lineParts[0], 10) : undefined;
      const lineNumberEnd = lineParts[1] ? parseInt(lineParts[1], 10) : undefined;

      await editorService.openFile(filePath, 'default', {
        lineNumber,
        lineNumberEnd,
      });
    },
    [workspace],
  );

  // md 文件已改为在 MyCreationsCard 中展示，Changes 卡片只负责非 md 改动。
  // 因此当本 turn 只有 md 改动（且未截断）时，不再显示 Changes 卡片。
  const hasNonMarkdownChanges =
    diffStatus?.files == null ||
    groupDiffFiles(diffStatus.files).otherFiles.length > 0 ||
    !!diffStatus.truncated;
  const shouldDisplayCard = Boolean(diffStatus?.fileChangesCount) && hasNonMarkdownChanges;
  useEffect(() => {
    if (!shouldDisplayCard || !markDisplayLogged(session, messageId)) return;
    void logReviewChangesDisplay(logContext, 'codereview', {
      message_id: messageId,
      file_changes_count: diffStatus?.fileChangesCount,
    });
  }, [diffStatus?.fileChangesCount, logContext, messageId, session, shouldDisplayCard]);

  if (!shouldDisplayCard) return null;

  return (
    <AssistantTurnModule
      data-code-review-fix-request-id={persistedFixRequestId}
      className='overflow-hidden rounded-[12px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2'
    >
      <div className={DIFF_SUMMARY_HEADER_CLASS_NAME}>
        <button
          type='button'
          className='flex min-w-[120px] flex-1 items-center gap-2 overflow-hidden text-left text-black-clear-85-v2'
          aria-expanded={canExpandChanges ? areOtherFilesExpanded : undefined}
          onClick={() => {
            if (canExpandChanges) {
              setAreOtherFilesExpanded(prev => !prev);
              return;
            }
            void handleDiffClick();
          }}
        >
          <span className='flex size-7 shrink-0 items-center justify-center text-black-clear-65-v2'>
            <DiffIcon size={DIFF_SUMMARY_ICON_SIZE} />
          </span>
          <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
            <span className='flex min-w-0 items-center gap-1'>
              <span className='min-w-0 truncate text-[14px] font-[400] leading-5'>
                <Trans>{displayedFileCount} files changed</Trans>
              </span>
              {canExpandChanges && (
                <span className={DIFF_SUMMARY_TOGGLE_ICON_CLASS_NAME}>
                  {areOtherFilesExpanded ? (
                    <Collapse2Icon size={12} />
                  ) : (
                    <Expand2Icon size={12} />
                  )}
                </span>
              )}
            </span>
            {diffStatus?.files && (
              <span className={DIFF_SUMMARY_STATS_CLASS_NAME}>
                <span className='flex items-center gap-1 group-hover/diff:hidden'>
                  <span className='text-status-success-success-v2'>+{diffTotals.additions}</span>
                  <span className='text-status-error-error-v2'>-{diffTotals.deletions}</span>
                </span>
                <span className='hidden font-sans text-[12px] font-normal leading-4 text-black-clear-45-v2 group-hover/diff:inline'>
                  {areOtherFilesExpanded ? t`Collapse details` : t`Expand details`}
                </span>
              </span>
            )}
          </span>
        </button>
        {discardableDiffFilePaths.length > 0 && (
          <IconButton
            className={DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME}
            tooltip={t`Discard Changes`}
            icon={<RollbackLineIcon />}
            size={DIFF_SUMMARY_ACTION_BUTTON_SIZE}
            onPress={() => void handleDiscardOtherFiles()}
          />
        )}
        <IconButton
          className={DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME}
          icon={
            <ExpandLargeWindowIcon className={DIFF_SUMMARY_EXPAND_ICON_CLASS_NAME} />
          }
          size={DIFF_SUMMARY_ACTION_BUTTON_SIZE}
          tooltip={t`Step Changes`}
          onPress={() => {
            logReviewChangesClick(logContext, 'codereview_fullwindow', {
              message_id: messageId,
            });
            handleDiffClick();
          }}
        />
        <DiffSummaryReviewerControl
          viewModel={viewModel}
          logContext={logContext}
          reviewSource={reviewSource}
          onReviewSourceChange={setReviewSource}
          reviewerEnabled={reviewerEnabled}
          multiModel={multiModel}
        />
      </div>
      <Expandable isExpanded={areOtherFilesExpanded && canExpandChanges}>
        <div className='relative border-t-[0.5px] border-border-clear-10-6-v2'>
          <DiffFileList
            itemCount={groupedDiffFiles.otherFiles.length}
            contentKey={`${areOtherFilesExpanded}:${groupedDiffFiles.otherFiles
              .map(file => file.path)
              .join('\u0000')}`}
          >
            {groupedDiffFiles.otherFiles.map(file => (
              <DiffFileListRow
                key={file.path}
                onActivate={() => {
                  logReviewChangesClick(logContext, 'step_changes', {
                    message_id: messageId,
                    file_path: file.path,
                  });
                  logCodeClick(logContext, 'open_filelink_changes');
                  handleDiffClick(file.path);
                }}
              >
                <FlatFileDiffLine
                  className={DIFF_SUMMARY_FILE_LINE_CLASS_NAME}
                  filePath={file.path}
                  displayName={file.path}
                  diff={{
                    insertions: file.additions ?? 0,
                    deletions: file.deletions ?? 0,
                    isNew: file.status === 'A',
                    isDelete: file.status === 'D',
                  }}
                />
                {file.mixedOwnership && (
                  <span
                    className='shrink-0 rounded bg-status-warning-warning-v2/10 px-1.5 py-0.5 text-[11px] leading-4 text-status-warning-warning-v2'
                    title={t`This file also contains changes from another concurrent conversation`}
                  >
                    <Trans>Concurrent</Trans>
                  </span>
                )}
                <IconButton
                  className={DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME}
                  tooltip={
                    file.mixedOwnership
                      ? t`Concurrent changes cannot be discarded safely`
                      : t`Discard changes`
                  }
                  icon={<RollbackLineIcon size={DIFF_FILE_ACTION_ICON_SIZE} />}
                  size={DIFF_FILE_ACTION_BUTTON_SIZE}
                  onClick={e => {
                    e.stopPropagation();
                    void handleDiscardSingleFile(file.path);
                  }}
                  disabled={file.mixedOwnership}
                />
                <IconButton
                  className={DIFF_SUMMARY_ACTION_BUTTON_CLASS_NAME}
                  tooltip={t`Open source file`}
                  icon={<OpenFileIcon size={DIFF_FILE_ACTION_ICON_SIZE} />}
                  size={DIFF_FILE_ACTION_BUTTON_SIZE}
                  onClick={e => {
                    logReviewChangesClick(logContext, 'open_in_editor', {
                      message_id: messageId,
                      file_path: file.path,
                    });
                    logCodeClick(logContext, 'open_in_editor_by_eye');
                    handleOpenSourceFile(file.path, e as unknown as React.MouseEvent);
                  }}
                  disabled={file.status === 'D'}
                />
              </DiffFileListRow>
            ))}
            {diffStatus?.truncated && (
              <button
                type='button'
                onClick={() => {
                  logReviewChangesClick(logContext, 'codereview_view', {
                    message_id: messageId,
                  });
                  handleDiffClick();
                }}
                className='flex w-full items-center justify-center rounded-[8px] px-3 py-2 text-[12px] text-black-clear-45-v2 transition-colors duration-150 hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
              >
                <Trans>View all step changes</Trans>
              </button>
            )}
          </DiffFileList>
        </div>
      </Expandable>
      <DiffSummaryFooter
        viewModel={viewModel}
        logContext={logContext}
        hasContentBelow={hasExpandedReviewContent}
        hasFixContent={shouldRenderReviewActions}
        fixStatus={displayedFixStatus}
        isCollapsed={isCodeReviewCollapsed}
        onToggleCollapse={() => setIsCodeReviewCollapsed(prev => !prev)}
      />
      <Expandable isExpanded={!isCodeReviewCollapsed}>
        {viewModel.workingTree && viewModel.isGenerating && (
          <WorkingTreeStream
            tree={viewModel.workingTree}
            isLoading
            maxHeight={DIFF_SUMMARY_REVIEW_CONTENT_MAX_HEIGHT}
          />
        )}
        {shouldRenderReviewResult && (
          <CodeReviewResult
            isGenerating={!!isResultGenerating}
            summary={displayedReviewSummary}
            summaryIsMarkdown={Boolean(fallbackReviewerReport)}
            maxHeight={DIFF_SUMMARY_REVIEW_CONTENT_MAX_HEIGHT}
            issues={codeReviewIssues}
            workStatus={
              shouldRenderCompletedReviewWorkStatus ? (
                <WorkingTreeStream
                  tree={viewModel.workingTree ?? undefined}
                  isLoading={false}
                  onToggleWorkingTree={
                    viewModel.workingTree ? handleWorkingTreeToggle : undefined
                  }
                  embedded
                  showBottomDivider={hasReviewResult}
                  isStopped={viewModel.wasStoppedByUser}
                />
              ) : undefined
            }
            severityCounts={severityCounts}
            checkedIds={checkedIds}
            isFixDone={
              displayedFixStatus === 'fixing' ||
              displayedFixStatus === 'stopping' ||
              isFixDone
            }
            onToggleCheck={handleToggleCheck}
            onFileLocationClick={handleFileLocationClick}
          />
        )}
        {shouldRenderReviewActions && (
          <CodeReviewActions
            issues={codeReviewIssues}
            severityCounts={severityCounts}
            checkedIds={checkedIds}
            fixStatus={isFixDone ? 'fixed' : displayedFixStatus}
            isExpanded={true}
            session={session}
            onToggleCheck={handleToggleCheck}
            onToggleAll={handleToggleAll}
            onFix={handleFix}
          />
        )}
      </Expandable>
    </AssistantTurnModule>
  );
});

const DiffSummaryFooter = observer(
  ({
    viewModel,
    logContext,
    hasContentBelow,
    hasFixContent,
    fixStatus,
    isCollapsed,
    onToggleCollapse,
  }: {
    viewModel: DiffSummaryViewModel;
    logContext: ReviewChangesLogContext;
    hasContentBelow: boolean;
    hasFixContent: boolean;
    fixStatus: DiffSummaryFixStatus;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
  }) => {
    useLingui();
    if (!hasContentBelow && viewModel.reviewProcessStatus === 'idle') return null;
    const visibleFixStatus = getDiffSummaryFixStatus(hasFixContent, fixStatus);
    const durationStatus =
      viewModel.reviewProcessStatus === 'idle' ? 'success' : viewModel.reviewProcessStatus;
    const errorReason =
      durationStatus === 'error' ? getCodeReviewErrorReason(viewModel.reviewErrorDetail) : null;

    const handleToggle = () => {
      logReviewChangesClick(logContext, 'codereview_expand');
      onToggleCollapse();
    };

    return (
      <div className={DIFF_SUMMARY_REVIEW_SECTION_CLASS_NAME}>
        <div className={DIFF_SUMMARY_REVIEW_STATUS_CLASS_NAME}>
          <button
            type='button'
            data-code-review-expand-toggle
            className={DIFF_SUMMARY_REVIEW_STATUS_BUTTON_CLASS_NAME}
            aria-expanded={hasContentBelow ? !isCollapsed : undefined}
            disabled={!hasContentBelow}
            onClick={handleToggle}
          >
            <span className='flex min-w-0 items-center gap-2'>
              {durationStatus === 'error' ? (
                <span className='flex min-w-0 items-start gap-1.5'>
                  <WarnLineIcon
                    size={16}
                    className='mt-[3px] size-4 shrink-0 text-black-clear-65-v2'
                  />
                  <span className='min-w-0'>
                    <span className='block text-[14px] font-medium leading-[22px] text-black-clear-85-v2'>
                      <Trans>Review failed</Trans>
                    </span>
                    <span
                      className='block truncate text-[12px] font-normal leading-[18px] text-black-clear-45-v2'
                      title={errorReason ?? undefined}
                    >
                      {errorReason}
                    </span>
                  </span>
                </span>
              ) : (
                <span
                  className={
                    durationStatus === 'running'
                      ? DIFF_SUMMARY_REVIEWER_GENERATING_CLASS_NAME
                      : DIFF_SUMMARY_REVIEW_TITLE_CLASS_NAME
                  }
                >
                  <ProcessDurationLabel
                    startTimestamp={viewModel.reviewStartTimestamp ?? undefined}
                    endTimestamp={viewModel.reviewEndTimestamp}
                    status={durationStatus}
                    animateWhileRunning
                    subject='review'
                  />
                </span>
              )}
              {visibleFixStatus && (
                <SubtleBadge>
                  {visibleFixStatus === 'fixed' ? (
                    <Trans>Fixed</Trans>
                  ) : visibleFixStatus === 'stopping' ? (
                    <Trans>Stopping…</Trans>
                  ) : visibleFixStatus === 'stopped' ? (
                    <Trans>Fix stopped</Trans>
                  ) : visibleFixStatus === 'fixing' ? (
                    <Trans>Fixing…</Trans>
                  ) : (
                    <Trans>Pending fix</Trans>
                  )}
                </SubtleBadge>
              )}
            </span>
          </button>
          {hasContentBelow && (
            <IconButton
              size={DIFF_SUMMARY_REVIEW_TOGGLE_BUTTON_SIZE}
              icon={
                isCollapsed ? (
                  <ArrowDownAIcon size={DIFF_SUMMARY_REVIEW_TOGGLE_ICON_SIZE} />
                ) : (
                  <ArrowUpAIcon size={DIFF_SUMMARY_REVIEW_TOGGLE_ICON_SIZE} />
                )
              }
              className={`shrink-0 ${DIFF_SUMMARY_REVIEW_TOGGLE_ICON_CLASS_NAME}`}
              tooltip={isCollapsed ? t`Expand review results` : t`Collapse review results`}
              placement='top'
              onPress={handleToggle}
            />
          )}
        </div>
      </div>
    );
  },
);

const DiffSummaryReviewerControl = observer(
  ({
    viewModel,
    logContext,
    reviewSource,
    onReviewSourceChange,
    reviewerEnabled,
    multiModel,
  }: {
    viewModel: DiffSummaryViewModel;
    logContext: ReviewChangesLogContext;
    reviewSource: ReviewSource;
    onReviewSourceChange: (source: ReviewSource) => void;
    reviewerEnabled: boolean;
    multiModel: boolean;
  }) => {
    useLingui();

    if (!reviewerEnabled) return null;

    const reviewerLabel = getDiffSummaryReviewerLabel(multiModel, {
      single: t`Reviewer`,
      multi: t`Multi-Model Reviewer`,
    });
    const displayedReviewerLabel = viewModel.isGenerating ? t`Reviewing` : reviewerLabel;
    const reviewerActionLabel = viewModel.isGenerating ? t`Stop code review` : t`Code Review`;

    return (
      <ButtonGroup
        variant='outline'
        size={DIFF_SUMMARY_REVIEWER_BUTTON_SIZE}
        className={DIFF_SUMMARY_REVIEWER_CLASS_NAME}
      >
        <Button
          className={DIFF_SUMMARY_REVIEWER_BUTTON_CLASS_NAME}
          aria-label={reviewerActionLabel}
          onPress={() => {
            const target = viewModel.isGenerating
              ? 'codereview_stop'
              : viewModel.workingTree
                ? 'codereview_refresh'
                : 'codereview';
            logReviewChangesClick(logContext, target);
            viewModel.handleClick();
          }}
        >
          <Tooltip
            content={
              viewModel.isGenerating
                ? t`Stop code review`
                : t`Review code for errors, edge cases, and risks, with suggested fixes.`
            }
            placement='top'
            triggerClassName='inline-flex w-full min-w-0 overflow-hidden'
          >
            <ShinyText
              animated={false}
              className={DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME}
              contentClassName={DIFF_SUMMARY_REVIEWER_TEXT_CLASS_NAME}
              glowClassName={DIFF_SUMMARY_REVIEWER_SHINY_CLASS_NAME}
            >
              <span className='flex w-full min-w-0 items-center gap-1 overflow-hidden'>
                {viewModel.isGenerating && (
                  <CircularPauseIcon size={DIFF_SUMMARY_REVIEWER_STOP_ICON_SIZE} />
                )}
                <span className='block min-w-0 flex-1 truncate'>
                  {displayedReviewerLabel}
                </span>
              </span>
            </ShinyText>
          </Tooltip>
        </Button>
        {!window.praxisReview?.available() && <ReviewModelDropdown
          selectedSource={reviewSource}
          onSourceChange={onReviewSourceChange}
          onModelClick={() => logReviewChangesClick(logContext, 'codereview_model_click')}
        >
          <Button
            className='!size-7 !min-w-0 !px-0 font-normal'
            aria-label={t`Select review model`}
          >
            <Tooltip
              content={t`Select review model`}
              placement='top'
              triggerClassName='inline-flex size-full items-center justify-center'
            >
              <MoreIcon />
            </Tooltip>
          </Button>
        </ReviewModelDropdown>}
      </ButtonGroup>
    );
  },
);
