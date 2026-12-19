import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import type { AgentWorkingTreeData } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import ShinyText from '@/components/ShinyText';
import { groupConsecutiveReadonlyTools } from './groupConsecutiveReadonlyTools';
import { mergeDuplicateFileEditTools } from './mergeDuplicateFileEditTools';
import { mergeDuplicateTodoTools } from './mergeDuplicateTodoTools';
import { useStreamingSegmentPendingDelayMs } from './StreamingTextSegments';
import { STREAMING_PAUSE_DELAY_MS } from './streamingPauseTiming';
import { hasRenderableThinkingContent } from './turnRunState';

export { STREAMING_PAUSE_DELAY_MS } from './streamingPauseTiming';

const ACTIVE_WORKING_INFO_TYPES = new Set([
  'compact_start',
  'retry_by_err',
  'retry_by_network',
  'compressing',
  'retrying',
  'steering',
]);

const TODO_TOOL_NAMES = new Set(['todowrite', 'todo_update', 'tool_todo_update']);
const TODO_STREAMING_PAUSE_DELAY_MS = 1_200;

function visibleMessages(tree: AgentWorkingTreeData): AgentWorkingTreeData['messages'] {
  return mergeDuplicateTodoTools(
    mergeDuplicateFileEditTools(tree.messages),
    tree.todos ?? [],
  );
}

function resolvePauseDelayMs(tree: AgentWorkingTreeData): number {
  const latestMessage = visibleMessages(tree).at(-1);
  if (
    latestMessage?.type === 'toolCall' &&
    TODO_TOOL_NAMES.has(latestMessage.toolName.toLowerCase())
  ) {
    // A Todo row describes the chosen step, but it does not describe the work
    // currently happening after that step. Use a shorter handoff delay so the
    // feed does not sit visibly empty while waiting for the next real tool.
    return TODO_STREAMING_PAUSE_DELAY_MS;
  }
  return STREAMING_PAUSE_DELAY_MS;
}

/**
 * The generic pause hint is a fallback, not a second loading indicator.
 * Thinking, an in-flight tool (including subagents), and runtime working-info
 * rows already explain the active state and therefore take precedence.
 */
export function hasActiveInlineLoadingFeedback(tree: AgentWorkingTreeData): boolean {
  const messages = visibleMessages(tree);
  // A live steer renders the shared assistant header in its generating state.
  // Treat it as inline feedback so the generic pause hint is not duplicated below it.
  if (messages.at(-1)?.type === 'userSteer') return true;

  const renderItems = groupConsecutiveReadonlyTools(messages, { liveTail: true });
  const hasForcedLoadingRow = renderItems.some(
    item => item.kind === 'single' && item.forceLoading,
  );
  if (hasForcedLoadingRow) return true;

  return messages.some((message, index) => {
    if (message.type === 'view') {
      return (
        message.textType === 'thinking' &&
        message.status === 'streaming' &&
        hasRenderableThinkingContent(message.text)
      );
    }

    if (message.type === 'toolCall') {
      const toolIsLoading =
        message.toolStatus === 'streaming' || message.toolStatus === 'calling';
      const toolOwnsVisibleLoading =
        toolIsLoading && !TODO_TOOL_NAMES.has(message.toolName.toLowerCase());
      return (
        toolOwnsVisibleLoading ||
        (message.childTree ? hasActiveInlineLoadingFeedback(message.childTree) : false)
      );
    }

    if (message.type === 'workingInfo') {
      // Working-info events are appended rather than updated in place. Only
      // the live tail represents current progress; an older retry/compact row
      // must not suppress the fallback after newer output has arrived.
      return (
        index === tree.messages.length - 1 &&
        ACTIVE_WORKING_INFO_TYPES.has(message.info.type)
      );
    }

    return false;
  });
}

export function hasEmbeddedPauseFeedback(tree: AgentWorkingTreeData): boolean {
  const renderItems = groupConsecutiveReadonlyTools(visibleMessages(tree), { liveTail: true });
  return renderItems.at(-1)?.kind === 'liveReadonlyGroup';
}

function serializeActivity(value: unknown): string {
  try {
    const serialized = JSON.stringify(value) ?? '';
    return `${serialized.length}:${serialized.slice(-64)}`;
  } catch {
    return '';
  }
}

function getTreeActivitySignature(tree: AgentWorkingTreeData): string {
  const messages = tree.messages.map(message => {
    if (message.type === 'view') {
      return `${message.id}:view:${message.status}:${message.text.length}:${message.text.slice(-64)}`;
    }

    if (message.type === 'toolCall') {
      const imageSignature =
        message.toolResultImages
          ?.map(image => `${image.mimeType}:${image.data.length}`)
          .join(',') ?? '';
      return [
        message.id,
        'tool',
        message.toolStatus,
        message.userPendingStatus ?? '',
        serializeActivity(message.toolInput),
        serializeActivity(message.toolResult),
        imageSignature,
        message.childTree ? getTreeActivitySignature(message.childTree) : '',
      ].join(':');
    }

    if (message.type === 'workingInfo') {
      return `${message.id}:working:${serializeActivity(message.info)}`;
    }

    return `${message.id}:steer:${serializeActivity(message.message)}`;
  });
  return `${messages.join('|')}::todos:${serializeActivity(tree.todos ?? [])}`;
}

interface StreamingPauseIndicatorProps {
  tree: AgentWorkingTreeData;
  active: boolean;
}

export const StreamingPauseIndicator = observer(
  ({ tree, active }: StreamingPauseIndicatorProps) => {
    useLingui();
    const hasActivity = tree.messages.length > 0;
    const hasInlineLoadingFeedback = hasActiveInlineLoadingFeedback(tree);
    const hasEmbeddedLoadingFeedback = hasEmbeddedPauseFeedback(tree);
    const activitySignature = getTreeActivitySignature(tree);
    const pauseDelayMs = resolvePauseDelayMs(tree);
    const streamingSegmentPendingDelayMs = useStreamingSegmentPendingDelayMs();
    const [stalledSignature, setStalledSignature] = useState<string | null>(null);

    useEffect(() => {
      if (
        !active ||
        !hasActivity ||
        hasInlineLoadingFeedback ||
        hasEmbeddedLoadingFeedback
      ) {
        setStalledSignature(null);
        return;
      }

      const signatureAtSchedule = activitySignature;
      const timeout = window.setTimeout(() => {
        setStalledSignature(signatureAtSchedule);
      }, pauseDelayMs + streamingSegmentPendingDelayMs);
      return () => window.clearTimeout(timeout);
    }, [
      active,
      activitySignature,
      hasActivity,
      hasEmbeddedLoadingFeedback,
      hasInlineLoadingFeedback,
      pauseDelayMs,
      streamingSegmentPendingDelayMs,
    ]);

    const visible =
      active &&
      hasActivity &&
      !hasInlineLoadingFeedback &&
      !hasEmbeddedLoadingFeedback &&
      stalledSignature === activitySignature;
    if (!visible) return null;

    return (
      <div
        role='status'
        aria-live='polite'
        data-testid='streaming-pause-indicator'
        className='streaming-segment-fade mt-1 min-h-5 text-sm leading-5'
      >
        <ShinyText brightness={0.5} pixelsPerSecond={140}>
          {t`Generating`}
        </ShinyText>
      </div>
    );
  },
);
