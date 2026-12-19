import { ChatTurnItemProvider } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { MessageTopicBar } from '@/components/ManagerTabs/MessageTopicBar';
import { workbenchModel } from '@/components/Workbench/WorkbenchModel';
import { appController } from '@/models/AppController';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import { personalizationStore } from '@/models/PersonalizationStore';
import { sessionKey } from '@/models/projectSource';
import { topicStore } from '@/models/TopicStore';
import { collectTurnTouchedFilePaths } from '@/utils/agentWorkingTree/touchedFilePaths';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { ChatInprogressLineIcon } from '@verdent/design/icons';
import type { ChatTurnData } from '@verdent/shared';
import { getManagerTaskResponseContextForTurn } from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProjectModel } from '../../../../../models/ProjectModel';
import { AGENT_WORKING_TREE_SCENES } from '../../../context/AgentWorkingTreeContext';
import { AgentWorkingTreeProvider } from '../../../context/AgentWorkingTreeProvider';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { DiffSummaryCard } from '../../cards';
import { LongRunNotificationCard } from '../../cards/LongRunNotificationCard';
import { MyCreationsCard } from '../../cards/MyCreationsCard';
import { collectVisibleMyCreationsForTurn } from '../../cards/MyCreationsCard/collectMyCreations';
import { buildVisibleMarkdownDiffArtifacts } from '../../cards/MyCreationsCard/markdownCreationVisibility';
import {
  type FileCreationItem,
  isFileCreationItem,
} from '../../cards/MyCreationsCard/parseCreationPaths';
import { TaskGroupCard } from '../../cards/TaskGroupCard';
import {
  getTaskNotificationMeta,
  isNotificationMessage,
} from '../../cards/TaskGroupCard/parseNotification';
import { collectTaskCardArtifacts } from '../../cards/TaskGroupCard/taskArtifacts';
import {
  getVisibleTaskCardItems,
  shouldShowTaskCards,
} from '../../cards/TaskGroupCard/taskCardVisibility';
import { buildTaskCardItemFromNotification } from '../../cards/TaskGroupCard/taskNotificationCard';
import type { TaskCardItem, TaskCardViewScope } from '../../cards/TaskGroupCard/types';
import { useHydratedDiffStatus } from '../../cards/useHydratedDiffStatus';
import { MessageErrorTip } from '../../error';
import { NextActionPanel } from '../../NextActionPanel';
import { AssistantTurnModule } from '../common/AssistantTurnModule';
import { ChatDateDivider } from '../common/ChatDateDivider';
import {
  NEW_THREAD_FLOATING_ACTION_CLASS_NAME,
  NEW_THREAD_FLOATING_ACTION_ICON_SIZE,
} from '../common/NewThreadFloatingAction';
import { TurnModelBadge } from '../common/TurnModelBadge';
import { HighlightableSurface } from '../messageHighlight';
import { OpenInBrowserAutoOpenController } from '../tools/open_in_browser/OpenInBrowserAutoOpenController';

import { UserMessageItem } from '../user-message/UserMessageItem';
import { isAssistantContinuationTurn } from '../common/turnStackSpacing';
import { AgentProcessSection } from './AgentProcessSection';
import {
  createDeferredTraceRenderPolicy,
  FULL_WORKING_TREE_RENDER_POLICY,
  shouldUseDeferredTraceRenderPolicy,
} from './AgentWorkingTreeRenderPolicy';
import {
  getTurnForkState,
  isTemplateTurn,
  shouldRenderDiffSummaryCardForTurn,
  shouldShowAssistantMessageOperations,
  shouldUseAgentProcessSectionForTurn,
} from './assistantMessageGuards';
import { AssistantMessageOperationsBar } from './AssistantMessageOperationsBar';
import { AssistantTurnHeader } from './AssistantTurnHeader';
import { CollapsibleWorkingTree } from './CollapsibleWorkingTree';
import { getMarkdownLinkDeduplicationReferences } from './creationCardLinkDeduplication';
import { ForkBoundary } from './ForkBoundary';
import { isAssistantViewTextEmpty, normalizeAssistantViewText } from './normalizeAssistantViewText';
import { StreamingPauseIndicator } from './StreamingPauseIndicator';
import { StreamingSegmentTimelineProvider } from './StreamingTextSegments';
import {
  hasRenderableThinkingContent,
  isTurnActivelyStreaming,
  resolveTurnProcessStatus,
} from './turnRunState';

/** Check if the working tree has any visible renderable content. */
function hasVisibleWorkingTreeContent(messages: readonly unknown[]): boolean {
  for (const msg of messages) {
    if (typeof msg !== 'object' || msg === null) continue;
    const m = msg as { type?: string; textType?: string; text?: string; toolName?: string };
    if (m.type === 'toolCall') return true;
    if (m.type === 'workingInfo') return true;
    if (m.type === 'userSteer') return true;
    if (
      m.type === 'view' &&
      m.textType === 'thinking' &&
      hasRenderableThinkingContent(m.text ?? '')
    ) {
      return true;
    }
    if (m.type === 'view' && m.textType === 'text' && !isAssistantViewTextEmpty(m.text ?? '')) {
      return true;
    }
  }
  return false;
}

interface TurnItemProps {
  turn: ChatTurnData;
  turnIndex: number;
  isFirstTurn: boolean;
  isLastTurn: boolean;
  project: ProjectModel;
  showDiffSummaryCard?: boolean;
  hideAssistantOperations?: boolean;
  /** Cross-day divider label rendered at the top of the turn, when set. */
  dateDividerLabel?: string;
}

const TurnItemInner = observer(({
  turn,
  isFirstTurn,
  isLastTurn,
  project,
  showDiffSummaryCard = true,
  hideAssistantOperations = false,
  dateDividerLabel,
}: TurnItemProps) => {
  useLingui();
  const {
    session,
    workspace,
    managerMode,
    managerSession,
    telemetryPage,
    collectMyCreations,
    openCreationFile,
  } =
    useChatMessageContext();
  const { isForkBoundary, isBeforeForkPoint } = getTurnForkState(turn);
  const hasNewerPendingUserMessage =
    isLastTurn &&
    session.pendingTurns.some(
      pendingTurn => pendingTurn.userMessageId !== turn.userMessageId,
    );
  const taskCardEnabled = shouldShowTaskCards({
    managerMode,
    sessionIsLongRun: session.isLongRunContext,
    turnAgentMode: turn.agentMode,
    turnWip: turn.wip,
  });
  const hasCliAgent =
    !managerMode &&
    !!appController.agentModels?.some(
      model => model.key === turn.agentModel && model.source === 'cli',
    );
  const workingTreeRenderPolicy = useMemo(() => {
    if (!shouldUseDeferredTraceRenderPolicy({ managerMode: !!managerMode, isLastTurn, turn })) {
      return FULL_WORKING_TREE_RENDER_POLICY;
    }
    return createDeferredTraceRenderPolicy(turn.agentWorkingTree);
  }, [managerMode, isLastTurn, turn.turnResult?.statusCode, turn.wip, turn.agentWorkingTree]);
  const turnRunState = {
    turnWip: turn.wip,
    turnResultStatus: turn.turnResult?.statusCode,
    sessionStatus: session.status,
    sessionStopping: session.stopping,
    isActiveTurn: session.activeTurn === turn,
    hasNewerPendingTurn: hasNewerPendingUserMessage,
  };
  const isActivelyStreaming = isTurnActivelyStreaming(turnRunState);
  const processStatus = resolveTurnProcessStatus(turnRunState);
  const hasVisibleProcessContent = hasVisibleWorkingTreeContent(
    turn.agentWorkingTree.messages,
  );
  useEffect(() => {
    const topicSessionId = turn.metadata?.topicSessionId;
    const msgId = turn.statusMessageId != null ? String(turn.statusMessageId) : null;
    if (msgId && topicSessionId && !topicStore.getTopicSessionId(msgId)) {
      topicStore.registerTopicSession(msgId, topicSessionId);
    }
  }, [turn.statusMessageId, turn.metadata?.topicSessionId]);

  const isNewCommand = useMemo(() => {
    if (!managerMode || !turn.userMessage) return false;
    return turn.userMessage.content.some(block =>
      block.content.some(node => node.type === 'command' && node.command === 'new'),
    );
  }, [managerMode, turn.userMessage]);

  const isNotification = useMemo(() => {
    if (!turn.userMessage) return false;
    if (managerMode || session.isLongRunContext || (turn.agentMode as string) === 'longrun') {
      return isNotificationMessage(turn.userMessage);
    }
    return false;
  }, [managerMode, session.isLongRunContext, turn.agentMode, turn.userMessage]);
  const isLongRunNotification = isNotification && !managerMode;
  const hideContinuationHeader =
    !managerMode && !dateDividerLabel && isAssistantContinuationTurn(turn);
  const isManagerTaskUpdateReview =
    Boolean(managerMode) && Boolean(getTaskNotificationMeta(turn.userMessage));
  const shouldUseAgentProcessSection = shouldUseAgentProcessSectionForTurn({
    managerMode: Boolean(managerMode),
    hasCliAgent,
    isNotification,
    agentMode: turn.agentMode,
  });
  const rawMyCreations = useMemo(() => {
    return collectVisibleMyCreationsForTurn(
      turn,
      project.sourceKind,
      collectMyCreations,
      workspace?.path,
    );
  }, [collectMyCreations, project.sourceKind, turn, workspace?.path]);
  const [validFolderPaths, setValidFolderPaths] = useState<Set<string> | null>(null);
  const folderPathsKey = useMemo(
    () =>
      rawMyCreations
        .filter(isFileCreationItem)
        .filter(item => item.isDirectory)
        .map(item => item.path)
        .join('|'),
    [rawMyCreations],
  );

  useEffect(() => {
    const folderPaths = rawMyCreations
      .filter(isFileCreationItem)
      .filter(item => item.isDirectory)
      .map(item => item.path);
    if (!folderPaths.length) {
      setValidFolderPaths(null);
      return;
    }
    let stale = false;
    void (async () => {
      try {
        const stats = await project.transport.file.getFileStatBatch(project.id, folderPaths);
        if (stale) return;
        setValidFolderPaths(new Set(folderPaths.filter((_, index) => stats[index]?.isDirectory)));
      } catch {
        if (!stale) setValidFolderPaths(new Set());
      }
    })();
    return () => {
      stale = true;
    };
  }, [folderPathsKey, project]);

  const diffStatus = useHydratedDiffStatus(turn, session.id);
  // Workspace diff has no session attribution; scope it to this turn's writes.
  const turnTouchedPaths = useMemo(
    () => collectTurnTouchedFilePaths(turn.agentWorkingTree.messages),
    [turn.agentWorkingTree.messages],
  );
  // changes 里的 md 改动统一提到 MyCreationsCard 展示（Documents 分类）。
  const markdownCreations = useMemo<FileCreationItem[]>(() => {
    const files = diffStatus?.files;
    if (!files?.length) return [];
    return buildVisibleMarkdownDiffArtifacts(files, turn.userMessage, turnTouchedPaths);
  }, [diffStatus?.files, turn.userMessage, turnTouchedPaths]);

  const myCreations = useMemo(() => {
    const filtered = rawMyCreations.filter(
      item => !isFileCreationItem(item) || !item.isDirectory || validFolderPaths?.has(item.path),
    );
    if (markdownCreations.length === 0) return filtered;
    const seen = new Set(filtered.filter(isFileCreationItem).map(item => item.path));
    const merged = [...filtered];
    for (const md of markdownCreations) {
      if (seen.has(md.path)) continue;
      seen.add(md.path);
      merged.push(md);
    }
    return merged;
  }, [rawMyCreations, validFolderPaths, markdownCreations]);
  const creationCardReferences = useMemo(() => {
    if (turn.wip) return [];
    return getMarkdownLinkDeduplicationReferences(myCreations);
  }, [myCreations, turn.wip]);
  const shouldHideManagerNotificationTurn = !!managerSession?.shouldHideNotificationTurn(turn);
  const shouldRenderDiffSummaryCard = shouldRenderDiffSummaryCardForTurn({
    enabled: showDiffSummaryCard,
    hasStatusMessage: Boolean(turn.statusMessageId),
    isPending: turn.turnResult?.statusCode === 'pending',
    managerMode: Boolean(managerMode),
  });
  const handleRetry = useCallback(async () => {
    if (
      !session ||
      !turn.userMessage ||
      session.pendingTurns.length > 0 ||
      session.lastTurn !== turn
    ) {
      return false;
    }

    await session.sendMessage(turn.userMessage, [], { source: 'retry', page: telemetryPage ?? 'chat' });
    return true;
  }, [session, telemetryPage, turn]);

  const handleReplyAssistant = useCallback(async () => {
    if (!turn.statusMessageId || !workspace || !session) return;
    let text = '';
    const messages = turn.agentWorkingTree.messages;

    const clarificationMsg = messages.find(
      msg =>
        msg.type === 'toolCall' &&
        msg.toolName?.toLowerCase() === 'clarification_tool' &&
        msg.toolInput,
    );
    if (clarificationMsg && clarificationMsg.type === 'toolCall' && clarificationMsg.toolInput) {
      const questions: string[] = (
        (clarificationMsg.toolInput as { questions?: { question?: string }[] }).questions ?? []
      )
        .map(q => q.question ?? '')
        .filter(Boolean);
      if (questions.length > 0) {
        text = questions.join('\n');
      }
    }

    if (!text) {
      let longest = '';
      for (const msg of messages) {
        if (
          msg.type === 'view' &&
          msg.textType === 'text' &&
          msg.text &&
          msg.text.length > longest.length
        ) {
          longest = msg.text;
        }
      }
      text = longest;
    }
    const msgId = String(turn.statusMessageId);
    const numericMsgId = Number(turn.statusMessageId);

    // Prefer legacy topic sub-session if one already exists for this status
    // message, so historical threads remain reachable. Only fall back to the
    // new parentMsgId mode when no legacy session is found.
    const fromMap = topicStore.getTopicSessionId(msgId);
    const fromMeta = turn.metadata?.topicSessionId;
    const hasLegacyTopicSession = !!fromMap || !!fromMeta;

    if (!hasLegacyTopicSession && !Number.isNaN(numericMsgId)) {
      topicStore.openReplyPanel({
        messageId: msgId,
        author: personalizationStore.roleName || 'Manager',
        text,
        parentMsgId: numericMsgId,
      });
      return;
    }

    // Fallback: legacy topicSession mode
    let topicSessionId: string | undefined = fromMap ?? fromMeta;
    if (!topicSessionId && turn.statusMessageId != null) {
      const numericId = Number(turn.statusMessageId);
      const freshMeta = await project.transport.messages.findMetadata(numericId);
      topicSessionId = freshMeta?.topicSessionId;
    }

    if (topicSessionId) {
      topicStore.registerTopicSession(msgId, topicSessionId);
      const allSessionIds = appController.allSessions.map(s => s.id);
      const projectSessionIds = appController.managerProject?.sessions.map(s => s.id) ?? [];
      const existingSession =
        appController.allSessions.find(s => s.id === topicSessionId) ??
        appController.managerProject?.sessions.find(s => s.id === topicSessionId);
      if (existingSession) {
        await existingSession.reloadHistoryIfNeeded();
        void existingSession.messageQueue.load();
      }
    } else {
      const numericMsgId = turn.statusMessageId != null ? Number(turn.statusMessageId) : NaN;
      if (!Number.isNaN(numericMsgId)) {
        const raceCheckMeta = await project.transport.messages.findMetadata(numericMsgId);
        if (raceCheckMeta?.topicSessionId) {
          topicSessionId = raceCheckMeta.topicSessionId;
          topicStore.registerTopicSession(msgId, raceCheckMeta.topicSessionId);
          const raceSession =
            appController.allSessions.find(s => s.id === topicSessionId) ??
            appController.managerProject?.sessions.find(s => s.id === topicSessionId);
          if (raceSession) {
            await raceSession.reloadHistoryIfNeeded();
            void raceSession.messageQueue.load();
          }
        }
      }
      if (!topicSessionId) {
        const newSession = await workspace.createSession({ parentSessionId: session.id });
        await newSession.initialize();
        void newSession.messageQueue.load();
        topicStore.registerTopicSession(msgId, newSession.id);
        topicSessionId = newSession.id;
        if (!Number.isNaN(numericMsgId)) {
          const latestMeta = await project.transport.messages.findMetadata(numericMsgId);
          if (!latestMeta?.topicSessionId) {
            void project.transport.messages.updateMetadata(numericMsgId, {
              ...latestMeta,
              topicSessionId: newSession.id,
            });
          }
        }
      }
    }
    topicStore.openReplyPanel({
      messageId: msgId,
      author: personalizationStore.roleName || 'Manager',
      text,
      isTopic: true,
      topicSessionId,
    });
  }, [
    turn.statusMessageId,
    turn.userMessageId,
    turn.agentWorkingTree.messages,
    turn.metadata?.topicSessionId,
    workspace,
    session,
    personalizationStore.roleName,
  ]);

  const taskCardViewScope: TaskCardViewScope =
    session?.gatewayChannelId || managerSession?.selectedGatewayChannel ? 'channel' : 'main';

  const taskCardItems = useMemo<TaskCardItem[]>(() => {
    if (!taskCardEnabled) return [];

    const items = collectTaskCardArtifacts(turn.agentWorkingTree.messages, {
      resolveTaskSnapshot: resolveManagerTaskSnapshot,
      viewScope: taskCardViewScope,
    }).map(artifact => ({
      task: artifact.taskSnapshot,
      kind: artifact.kind,
    }));

    const notificationTask = buildTaskCardItemFromNotification({
      userMessage: turn.userMessage,
      enabled: session.isLongRunContext || (turn.agentMode as string) === 'longrun',
      resolveTaskSnapshot: resolveManagerTaskSnapshot,
    });
    if (
      notificationTask &&
      !items.some(item => item.task.taskId === notificationTask.task.taskId)
    ) {
      items.push(notificationTask);
    }

    return items;
  }, [
    session.isLongRunContext,
    taskCardEnabled,
    taskCardViewScope,
    turn.agentMode,
    turn.agentWorkingTree.messages,
    turn.userMessage,
  ]);

  const notificationMeta = useMemo(
    () => getTaskNotificationMeta(turn.userMessage),
    [turn.userMessage],
  );
  const visibleTaskCardItems = useMemo(() => {
    if (!isLongRunNotification || !notificationMeta) return taskCardItems;
    return taskCardItems.filter(item => item.task.taskId !== notificationMeta.taskSessionId);
  }, [isLongRunNotification, notificationMeta, taskCardItems]);

  // Mirror TaskGroupCard's internal visibility filter so the wrapper and the
  // topic bar never render around an empty card. Intentionally computed on
  // every render (not memoized) so MobX keeps tracking the observable reads
  // inside resolveManagerTaskSnapshot.
  const renderableTaskCardItems = getVisibleTaskCardItems(
    visibleTaskCardItems,
    resolveManagerTaskSnapshot,
  );

  const hasAssistantText = useMemo(
    () =>
      turn.agentWorkingTree.messages.some(
        m =>
          m.type === 'view' &&
          m.textType === 'text' &&
          !isAssistantViewTextEmpty((m as { text?: string }).text ?? ''),
      ),
    [turn.agentWorkingTree.messages],
  );
  const hasFollowingAssistantModule =
    renderableTaskCardItems.length > 0 ||
    (!shouldHideManagerNotificationTurn && myCreations.length > 0) ||
    (shouldRenderDiffSummaryCard && Boolean(turn.statusMessageId));

  const hasNonPendingTurnResult = turn.turnResult?.statusCode !== 'pending';
  const hasCompletedVisibleContent =
    isNewCommand ||
    (!!turn.userMessage && !isNotification) ||
    (isLongRunNotification && !!turn.userMessage) ||
    (!shouldHideManagerNotificationTurn &&
      hasVisibleWorkingTreeContent(turn.agentWorkingTree.messages)) ||
    renderableTaskCardItems.length > 0 ||
    (myCreations.length > 0 && !shouldHideManagerNotificationTurn) ||
    !!turn.turnResult ||
    (!!turn.statusMessageId && hasNonPendingTurnResult && !managerMode) ||
    (isLastTurn && !managerMode) ||
    (isForkBoundary && !!session.parentSessionId);

  const handleReplyTask = useCallback(async () => {
    if (!turn.statusMessageId || !workspace || !session) return;
    const text =
      taskCardItems.length === 1
        ? ((resolveManagerTaskSnapshot(taskCardItems[0].task.taskId) ?? taskCardItems[0].task)
            .title ?? '')
        : taskCardItems
            .map(item => (resolveManagerTaskSnapshot(item.task.taskId) ?? item.task).title ?? '')
            .filter(Boolean)
            .join('、');
    const msgId = String(turn.statusMessageId);
    const numericMsgId = Number(turn.statusMessageId);

    // Use parentMsgId mode for in-session threading
    if (!Number.isNaN(numericMsgId)) {
      topicStore.openReplyPanel({
        messageId: msgId,
        author: personalizationStore.roleName || 'Manager',
        text,
        parentMsgId: numericMsgId,
        kind: 'task',
        taskId: taskCardItems[0]?.task.taskId,
      });
      return;
    }

    // Fallback: legacy topicSession mode
    let topicSessionId: string | undefined =
      topicStore.getTopicSessionId(msgId) ?? turn.metadata?.topicSessionId;
    if (!topicSessionId && turn.statusMessageId != null) {
      const freshMeta = await project.transport.messages.findMetadata(Number(turn.statusMessageId));
      topicSessionId = freshMeta?.topicSessionId;
    }
    if (topicSessionId) {
      topicStore.registerTopicSession(msgId, topicSessionId);
      const existingSession =
        appController.allSessions.find(s => s.id === topicSessionId) ??
        appController.managerProject?.sessions.find(s => s.id === topicSessionId);
      if (existingSession) {
        await existingSession.reloadHistoryIfNeeded();
        void existingSession.messageQueue.load();
      }
    } else {
      const numericMsgId2 = turn.statusMessageId != null ? Number(turn.statusMessageId) : NaN;
      if (!Number.isNaN(numericMsgId2)) {
        const raceCheckMeta2 = await project.transport.messages.findMetadata(numericMsgId2);
        if (raceCheckMeta2?.topicSessionId) {
          topicSessionId = raceCheckMeta2.topicSessionId;
          topicStore.registerTopicSession(msgId, raceCheckMeta2.topicSessionId);
          const raceSession2 =
            appController.allSessions.find(s => s.id === topicSessionId) ??
            appController.managerProject?.sessions.find(s => s.id === topicSessionId);
          if (raceSession2) {
            await raceSession2.reloadHistoryIfNeeded();
            void raceSession2.messageQueue.load();
          }
        }
      }
      if (!topicSessionId) {
        const newSession = await workspace.createSession({ parentSessionId: session.id });
        await newSession.initialize();
        void newSession.messageQueue.load();
        topicStore.registerTopicSession(msgId, newSession.id);
        topicSessionId = newSession.id;
        if (!Number.isNaN(numericMsgId2)) {
          const latestMeta2 = await project.transport.messages.findMetadata(numericMsgId2);
          if (!latestMeta2?.topicSessionId) {
            void project.transport.messages.updateMetadata(numericMsgId2, {
              ...latestMeta2,
              topicSessionId: newSession.id,
            });
          }
        }
      }
    }
    topicStore.openReplyPanel({
      messageId: msgId,
      author: personalizationStore.roleName || 'Manager',
      text,
      isTopic: true,
      topicSessionId,
    });
  }, [
    turn.statusMessageId,
    turn.metadata?.topicSessionId,
    taskCardItems,
    workspace,
    session,
    personalizationStore.roleName,
  ]);

  if (!turn.wip && !hasCompletedVisibleContent) {
    return null;
  }

  return (
    <ChatTurnItemProvider turn={turn} creationCardReferences={creationCardReferences}>
      <OpenInBrowserAutoOpenController tree={turn.agentWorkingTree} />

      {dateDividerLabel && <ChatDateDivider label={dateDividerLabel} />}
      <div className='group/turn flex flex-col'>
        {isNewCommand ? (
          <div className='flex items-center gap-2 my-2 text-xs text-black-clear-45-v2 whitespace-nowrap shrink-0'>
            <div className='flex-1 h-px bg-black-clear-6-v2' />
            <Trans>New chat</Trans>
            <div className='flex-1 h-px bg-black-clear-6-v2' />
          </div>
        ) : turn.userMessage && !isNotification ? (
          <div className='flex justify-end'>
            <UserMessageItem turn={turn} disableRollback={!!isBeforeForkPoint} />
          </div>
        ) : null}
        <div className='group/assistant flex flex-col'>
        {!isNewCommand &&
          (turn.userMessage || hasVisibleProcessContent || turn.wip) &&
          !hideContinuationHeader &&
          !shouldHideManagerNotificationTurn && (
          <div
            data-message-id={`${turn.userMessageId}-assistant`}
            className='flex justify-start mb-3'
          >
            <AssistantTurnHeader
              agentModel={turn.agentModel}
              turnWip={turn.wip}
              hasVisibleProcessContent={hasVisibleProcessContent}
            />
          </div>
        )}
        {isLongRunNotification && turn.userMessage && (
          <div className='mb-2'>
            <LongRunNotificationCard userMessage={turn.userMessage} />
          </div>
        )}
        {!isNewCommand && !shouldHideManagerNotificationTurn && (
          <div
            className={`flex justify-start ${hasAssistantText && hasFollowingAssistantModule ? 'mb-2' : ''}`}
          >
            <div className='group relative min-w-0 flex-1'>
              <StreamingSegmentTimelineProvider>
                <AgentWorkingTreeProvider
                  scene={AGENT_WORKING_TREE_SCENES.CHAT_FLOW}
                  tree={turn.agentWorkingTree}
                >
                  {shouldUseAgentProcessSection ? (
                    <AgentProcessSection
                      tree={turn.agentWorkingTree}
                      status={processStatus}
                      renderPolicy={workingTreeRenderPolicy}
                      startTimestamp={turn.userMessageTimestamp}
                      turnEndTimestamp={turn.assistantTimestamp}
                      onRetry={handleRetry}
                      subject={isManagerTaskUpdateReview ? 'task-updates' : undefined}
                    />
                  ) : (
                    <CollapsibleWorkingTree
                      tree={turn.agentWorkingTree}
                      isCompleted={!isActivelyStreaming}
                      collapsible={managerMode}
                      renderPolicy={workingTreeRenderPolicy}
                      startTimestamp={turn.userMessageTimestamp}
                      onRetry={handleRetry}
                    />
                  )}
                </AgentWorkingTreeProvider>
                <StreamingPauseIndicator
                  tree={turn.agentWorkingTree}
                  active={isActivelyStreaming}
                />
              </StreamingSegmentTimelineProvider>
            </div>
          </div>
        )}
        {!isNewCommand &&
          managerMode &&
          turn.statusMessageId &&
          !shouldHideManagerNotificationTurn &&
          !hasAssistantText && (
            <MessageTopicBar
              sessionId={session.id}
              messageId={turn.statusMessageId}
              session={session}
              align='left'
              messageText={(() => {
                const messages = turn.agentWorkingTree.messages;
                for (let i = messages.length - 1; i >= 0; i--) {
                  const msg = messages[i];
                  if (msg.type === 'view' && msg.textType === 'text' && msg.text) {
                    const orchestratorSession = session.orchestratorSessionId
                      ? workspace.findSessionById(session.orchestratorSessionId)
                      : undefined;
                    return normalizeAssistantViewText(
                      msg.text,
                      getManagerTaskResponseContextForTurn(turn.userMessage, {
                        isManagerWorkerSession: Boolean(
                          session.orchestratorSessionId?.trim() &&
                            !session.gatewayChannelId?.trim() &&
                            orchestratorSession?.isLongRunContext !== true,
                        ),
                      }),
                    );
                  }
                }
                return '';
              })()}
              messageAuthor={personalizationStore.roleName || 'Manager'}
              metadataTopicSessionId={turn.metadata?.topicSessionId}
            />
          )}
        {!isNewCommand && renderableTaskCardItems.length > 0 && (
          <AssistantTurnModule
            className='group relative'
            data-task-group-for={turn.statusMessageId ? String(turn.statusMessageId) : undefined}
          >
            {turn.statusMessageId && (
              <div className='absolute bottom-full right-0 z-10 flex items-start pb-[2px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto'>
                <button
                  type='button'
                  onClick={() => void handleReplyTask()}
                  aria-label={t`New thread`}
                  title={t`Discuss details in a new thread`}
                  className={NEW_THREAD_FLOATING_ACTION_CLASS_NAME}
                >
                  <ChatInprogressLineIcon size={NEW_THREAD_FLOATING_ACTION_ICON_SIZE} />
                  <span className='whitespace-nowrap'>{t`New thread`}</span>
                </button>
              </div>
            )}
            <HighlightableSurface
              surface={
                typeof turn.statusMessageId === 'number'
                  ? { type: 'task-card', messageId: turn.statusMessageId }
                  : null
              }
              asChild
            >
              <TaskGroupCard items={renderableTaskCardItems} />
            </HighlightableSurface>
          </AssistantTurnModule>
        )}
        {!isNewCommand && !shouldHideManagerNotificationTurn && myCreations.length > 0 && (
          <AssistantTurnModule>
            <MyCreationsCard
              items={myCreations}
              workspace={workspace}
              openDetail={workbenchModel.openDetail.bind(workbenchModel)}
              onOpenFile={openCreationFile}
            />
          </AssistantTurnModule>
        )}
        {!isNewCommand &&
          managerMode &&
          turn.statusMessageId &&
          !shouldHideManagerNotificationTurn &&
          renderableTaskCardItems.length > 0 && (
            <MessageTopicBar
              sessionId={session.id}
              messageId={turn.statusMessageId}
              session={session}
              align='left'
              messageText={
                renderableTaskCardItems.length === 1
                  ? ((
                      resolveManagerTaskSnapshot(renderableTaskCardItems[0].task.taskId) ??
                      renderableTaskCardItems[0].task
                    ).title ?? '')
                  : renderableTaskCardItems
                      .map(
                        item =>
                          (resolveManagerTaskSnapshot(item.task.taskId) ?? item.task).title ?? '',
                      )
                      .filter(Boolean)
                      .join('、')
              }
              messageAuthor={personalizationStore.roleName || 'Manager'}
              replyKind='task'
              taskId={renderableTaskCardItems[0]?.task.taskId}
            />
          )}
        {!isNewCommand && turn.turnResult && (
          <MessageErrorTip
            code={turn.turnResult.statusCode}
            detail={turn.turnResult.detail}
            isLatestMessage={isLastTurn && session?.pendingTurns.length === 0}
            modelKey={turn.agentModel}
            onRetry={handleRetry}
          />
        )}
        {!isNewCommand &&
          !hideAssistantOperations &&
          !turn.wip &&
          !shouldShowAssistantMessageOperations(turn) &&
          turn.usage?.turnConvIdSeed &&
          turn.userMessageTimestamp != null &&
          session.id !== (managerSession?.session?.id ?? session.orchestratorSessionId ?? undefined) && (
            <div className='mt-2 flex justify-start'>
              {turn.usage.model && (
                <TurnModelBadge
                  model={turn.usage.model}
                  isEcoModel={turn.userMessage?.isEcoMode}
                  className='opacity-0 group-hover/assistant:opacity-100'
                />
              )}

            </div>
          )}
        {shouldRenderDiffSummaryCard && turn.statusMessageId && (
          <DiffSummaryCard
            key={turn.statusMessageId}
            messageId={turn.statusMessageId}
            project={project}
            diffStatus={diffStatus}
            isLatestTurn={isLastTurn}
          />
        )}
        {!isNewCommand &&
          !hideAssistantOperations &&
          shouldShowAssistantMessageOperations(turn) &&
          !shouldHideManagerNotificationTurn && (
            <AssistantMessageOperationsBar
              testIdPrefix={`assistant-reply-operations-${sessionKey({
                source: project.sourceKind,
                projectId: project.id,
                sessionId: session.id,
              })}-${turn.statusMessageId}`}
              sessionId={session.id}
              messageId={turn.statusMessageId}
              workspace={workspace}
              turn={turn}
              isLastTurn={isLastTurn}
              options={{
                feedbackSource: managerMode ? 'manager' : 'project',
                suppressRating: hasNewerPendingUserMessage,
                disableFork: !!isBeforeForkPoint || managerMode || isTemplateTurn(turn),
                managerSessionId:
                  managerSession?.session?.id ?? session.orchestratorSessionId ?? undefined,
              }}
            />
          )}
        {isLastTurn && <NextActionPanel />}
        {isForkBoundary && session.parentSessionId && (
          <ForkBoundary session={session} workspace={workspace} />
        )}
        </div>
      </div>
    </ChatTurnItemProvider>
  );
});

export const TurnItem = React.memo(TurnItemInner);
