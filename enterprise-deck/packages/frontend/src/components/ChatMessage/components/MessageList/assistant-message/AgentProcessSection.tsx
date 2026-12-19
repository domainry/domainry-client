import type { AgentWorkingTreeData, AgentWorkingTreeViewMessage } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Expandable } from '@/components/Expandable';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import {
  type AgentWorkingTreeRenderPolicy,
  FULL_WORKING_TREE_RENDER_POLICY,
} from './AgentWorkingTreeRenderPolicy';
import { AgentWorkingTreeView } from './AgentWorkingTreeView';
import { analyzeAgentProcessTree } from './analyzeAgentProcessTree';
import { logConvFinish } from './logConvFinish';
import { isAssistantViewTextEmpty } from './normalizeAssistantViewText';
import type { ProcessDurationSubject } from './ProcessDurationLabel';
import { ProcessSummary } from './ProcessSummary';
import { StreamingSegmentTimelineProvider } from './StreamingTextSegments';
import { hasRenderableThinkingContent } from './turnRunState';

interface AgentProcessSectionProps {
  tree: AgentWorkingTreeData;
  status: 'running' | 'success' | 'pending' | 'error' | 'stopped';
  startTimestamp?: number;
  turnEndTimestamp?: number;
  onRetry?: () => void;
  hideReplyControls?: boolean;
  onReply?: (message: AgentWorkingTreeViewMessage) => void;
  renderPolicy?: AgentWorkingTreeRenderPolicy;
  subject?: ProcessDurationSubject;
}

interface AgentProcessSegmentProps extends AgentProcessSectionProps {
  completedBySteer?: boolean;
  completionTimestamp?: number;
}

const MAX_FALLBACK_RUNNING_PROCESS_TIMERS = 200;
const RUNNING_PROCESS_TIMER_STORAGE_PREFIX = 'verdent:running-process-timer:';
const fallbackRunningProcessStartTimestamps = new Map<string, number>();

function getStoredRunningProcessStartTimestamp(key: string): number | undefined {
  try {
    const storedValue = sessionStorage.getItem(
      `${RUNNING_PROCESS_TIMER_STORAGE_PREFIX}${key}`,
    );
    if (storedValue == null) return undefined;
    const timestamp = Number(storedValue);
    return Number.isFinite(timestamp) ? timestamp : undefined;
  } catch {
    return undefined;
  }
}

function storeRunningProcessStartTimestamp(key: string, timestamp: number): boolean {
  try {
    sessionStorage.setItem(
      `${RUNNING_PROCESS_TIMER_STORAGE_PREFIX}${key}`,
      String(timestamp),
    );
    return true;
  } catch {
    return false;
  }
}

function deleteRunningProcessStartTimestamp(key: string): void {
  fallbackRunningProcessStartTimestamps.delete(key);
  try {
    sessionStorage.removeItem(`${RUNNING_PROCESS_TIMER_STORAGE_PREFIX}${key}`);
  } catch {
    return;
  }
}

function getOrCreateRunningProcessStartTimestamp(key: string): number {
  const storedTimestamp = getStoredRunningProcessStartTimestamp(key);
  if (storedTimestamp != null) return storedTimestamp;

  const existing = fallbackRunningProcessStartTimestamps.get(key);
  if (existing != null) return existing;

  const startTimestamp = Date.now();
  if (storeRunningProcessStartTimestamp(key, startTimestamp)) {
    return startTimestamp;
  }

  if (
    fallbackRunningProcessStartTimestamps.size >=
    MAX_FALLBACK_RUNNING_PROCESS_TIMERS
  ) {
    const oldestKey = fallbackRunningProcessStartTimestamps.keys().next().value;
    if (oldestKey) fallbackRunningProcessStartTimestamps.delete(oldestKey);
  }

  fallbackRunningProcessStartTimestamps.set(key, startTimestamp);
  return startTimestamp;
}

type AgentProcessTimelineItem =
  | {
      type: 'segment';
      key: string;
      tree: AgentWorkingTreeData;
      completedBySteer: boolean;
      startTimestamp?: number;
      completionTimestamp?: number;
    }
  | {
      type: 'steer';
      key: string;
      tree: AgentWorkingTreeData;
    };

function isRenderableProcessMessage(
  message: AgentWorkingTreeData['messages'][number],
): boolean {
  if (message.type !== 'view') return message.type !== 'userSteer';
  if (message.textType === 'thinking') {
    return hasRenderableThinkingContent(message.text);
  }
  return !isAssistantViewTextEmpty(message.text);
}

function hasRenderableProcessMessages(
  messages: AgentWorkingTreeData['messages'],
): boolean {
  return messages.some(message => {
    if (
      message.type === 'workingInfo' &&
      message.info.type === 'steering' &&
      !message.info.text?.trim()
    ) {
      return false;
    }
    return isRenderableProcessMessage(message);
  });
}

function buildAgentProcessTimeline(tree: AgentWorkingTreeData): AgentProcessTimelineItem[] {
  const items: AgentProcessTimelineItem[] = [];
  let segmentMessages: AgentWorkingTreeData['messages'] = [];
  let previousSteerId = 'start';
  let segmentStartTimestamp: number | undefined;

  for (const message of tree.messages) {
    if (message.type !== 'userSteer') {
      segmentMessages.push(message);
      continue;
    }

    if (hasRenderableProcessMessages(segmentMessages)) {
      items.push({
        type: 'segment',
        key: `segment:${previousSteerId}:${message.id}`,
        tree: {
          ...tree,
          id: `${tree.id}:segment:${previousSteerId}`,
          messages: segmentMessages,
        },
        completedBySteer: true,
        startTimestamp: segmentStartTimestamp,
        completionTimestamp: message.timestamp,
      });
    }

    items.push({
      type: 'steer',
      key: `steer:${message.id}`,
      tree: {
        ...tree,
        id: `${tree.id}:steer:${message.id}`,
        messages: [message],
      },
    });
    segmentMessages = [];
    previousSteerId = message.id;
    segmentStartTimestamp = message.timestamp;
  }

  if (hasRenderableProcessMessages(segmentMessages)) {
    items.push({
      type: 'segment',
      key: `segment:${previousSteerId}:active`,
      tree: {
        ...tree,
        id: `${tree.id}:segment:${previousSteerId}`,
        messages: segmentMessages,
      },
      completedBySteer: false,
      startTimestamp: segmentStartTimestamp,
    });
  }

  return items;
}

const AgentProcessSegment = observer(
  ({
    tree,
    status,
    startTimestamp,
    turnEndTimestamp,
    onRetry,
    hideReplyControls,
    onReply,
    renderPolicy,
    subject,
    completedBySteer = false,
    completionTimestamp,
  }: AgentProcessSegmentProps) => {
    const analysis = useMemo(
      () => analyzeAgentProcessTree(tree, status === 'success' && !completedBySteer),
      [tree, status, completedBySteer],
    );
    const hasFinalMessage = analysis.finalMessageId !== null;
    const hasFeedbackMessages = analysis.feedbackTree.messages.length > 0;
    const hasRenderableProcessMessages = analysis.processTree.messages.some(
      isRenderableProcessMessage,
    );
    const showTaskUpdateReviewSummary = subject === 'task-updates';
    const processTimerKey = `${tree.id}:${startTimestamp ?? 'unknown'}`;
    const processStatus =
      status === 'error' || status === 'stopped'
        ? status
        : completedBySteer ||
            hasFinalMessage ||
            hasFeedbackMessages ||
            status === 'pending'
          ? 'success'
          : status;
    const feedbackMessageKey = analysis.feedbackTree.messages.map(message => message.id).join('|');
    const processStartTimestampRef = useRef<number | undefined>(undefined);
    if (
      (hasRenderableProcessMessages || showTaskUpdateReviewSummary) &&
      processStartTimestampRef.current == null
    ) {
      processStartTimestampRef.current =
        processStatus === 'running'
          ? getOrCreateRunningProcessStartTimestamp(processTimerKey)
          : (analysis.processStartTimestamp ?? startTimestamp);
    }
    const [isCollapsed, setIsCollapsed] = useState(
      completedBySteer || hasFinalMessage,
    );
    const previousFinalMessageIdRef = useRef(analysis.finalMessageId);
    const previousFeedbackMessageKeyRef = useRef(feedbackMessageKey);
    const [finalizedEndTimestamp, setFinalizedEndTimestamp] = useState<number | null>(
      analysis.endTimestamp,
    );

    useEffect(() => {
      if (processStatus !== 'running') {
        deleteRunningProcessStartTimestamp(processTimerKey);
      }
    }, [processStatus, processTimerKey]);

    useEffect(() => {
      if (
        analysis.finalMessageId &&
        analysis.finalMessageId !== previousFinalMessageIdRef.current
      ) {
        setIsCollapsed(true);
        setFinalizedEndTimestamp(analysis.endTimestamp ?? Date.now());
      }
      previousFinalMessageIdRef.current = analysis.finalMessageId;
    }, [analysis.endTimestamp, analysis.finalMessageId]);

    useEffect(() => {
      if (
        feedbackMessageKey &&
        feedbackMessageKey !== previousFeedbackMessageKeyRef.current
      ) {
        setIsCollapsed(false);
        setFinalizedEndTimestamp(Date.now());
      }
      previousFeedbackMessageKeyRef.current = feedbackMessageKey;
    }, [feedbackMessageKey]);

    useEffect(() => {
      if (completedBySteer) {
        setIsCollapsed(true);
      } else if (
        status === 'pending' ||
        status === 'error' ||
        status === 'stopped'
      ) {
        setIsCollapsed(false);
      }
    }, [completedBySteer, status]);

    const showSummary = hasRenderableProcessMessages || showTaskUpdateReviewSummary;
    const { session, project, workspace } = useChatMessageContext();

    const handleToggle = () => {
      setIsCollapsed(collapsed => {
        if (collapsed) {
          void logConvFinish('thinking_process', { session, project, workspace });
        }
        return !collapsed;
      });
    };

    return (
      <StreamingSegmentTimelineProvider>
        <div className='flex-1 min-w-0 w-full'>
          {showSummary && (
            <ProcessSummary
              startTimestamp={processStartTimestampRef.current}
              endTimestamp={
                completionTimestamp ?? finalizedEndTimestamp ?? turnEndTimestamp ?? null
              }
              status={processStatus}
              isCollapsed={isCollapsed}
              canToggle={hasRenderableProcessMessages}
              onToggle={handleToggle}
              subject={subject}
            />
          )}
          {hasRenderableProcessMessages && (
            <Expandable
              isExpanded={!isCollapsed}
              duration={0.2}
              animateOnMount={false}
              className='agent-process-expandable w-full'
            >
              <div className={showSummary ? 'pt-3' : undefined}>
                <AgentWorkingTreeView
                  tree={analysis.processTree}
                  renderPolicy={renderPolicy}
                  autoCollapse={false}
                  live={processStatus === 'running'}
                  onRetry={onRetry}
                  hideReplyControls={hideReplyControls}
                  onReply={onReply}
                />
              </div>
            </Expandable>
          )}
          {hasFeedbackMessages && (
            <div className={showSummary ? 'pt-4' : undefined}>
              <AgentWorkingTreeView
                tree={analysis.feedbackTree}
                layout='content'
                renderPolicy={FULL_WORKING_TREE_RENDER_POLICY}
                autoCollapse={false}
                onRetry={onRetry}
                hideReplyControls={hideReplyControls}
                onReply={onReply}
              />
            </div>
          )}
          {analysis.finalTree.messages.length > 0 && (
            <div
              className={showSummary || hasFeedbackMessages ? 'pt-4' : undefined}
            >
              <AgentWorkingTreeView
                tree={analysis.finalTree}
                layout='content'
                renderPolicy={FULL_WORKING_TREE_RENDER_POLICY}
                autoCollapse={false}
                onRetry={onRetry}
                hideReplyControls={hideReplyControls}
                onReply={onReply}
              />
            </div>
          )}
        </div>
      </StreamingSegmentTimelineProvider>
    );
  },
);

export const AgentProcessSection = observer(
  ({
    tree,
    status,
    startTimestamp,
    turnEndTimestamp,
    onRetry,
    hideReplyControls,
    onReply,
    renderPolicy,
    subject,
  }: AgentProcessSectionProps) => {
    const hasSteerMessages = tree.messages.some(message => message.type === 'userSteer');
    if (!hasSteerMessages) {
      return (
        <AgentProcessSegment
          tree={tree}
          status={status}
          startTimestamp={startTimestamp}
          turnEndTimestamp={turnEndTimestamp}
          onRetry={onRetry}
          hideReplyControls={hideReplyControls}
          onReply={onReply}
          renderPolicy={renderPolicy}
          subject={subject}
        />
      );
    }

    const timeline = buildAgentProcessTimeline(tree);
    return (
      <div className='flex-1 min-w-0 w-full'>
        {timeline.map((item, index) => {
          if (item.type === 'steer') {
            return (
              <div key={item.key} className={index > 0 ? 'pt-4' : undefined}>
                <AgentWorkingTreeView
                  tree={item.tree}
                  layout='content'
                  renderPolicy={FULL_WORKING_TREE_RENDER_POLICY}
                  autoCollapse={false}
                  showTrailingSteerLoading={
                    status === 'running' && index === timeline.length - 1
                  }
                  onRetry={onRetry}
                  hideReplyControls={hideReplyControls}
                  onReply={onReply}
                />
              </div>
            );
          }

          return (
            <div key={item.key} className={index > 0 ? 'pt-4' : undefined}>
              <AgentProcessSegment
                tree={item.tree}
                status={item.completedBySteer ? 'success' : status}
                startTimestamp={item.startTimestamp ?? startTimestamp}
                turnEndTimestamp={turnEndTimestamp}
                onRetry={onRetry}
                hideReplyControls={hideReplyControls}
                onReply={onReply}
                renderPolicy={renderPolicy}
                subject={subject}
                completedBySteer={item.completedBySteer}
                completionTimestamp={item.completionTimestamp}
              />
            </div>
          );
        })}
      </div>
    );
  },
);
