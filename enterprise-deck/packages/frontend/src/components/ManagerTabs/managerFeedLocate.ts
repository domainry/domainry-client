import type { ChatTurnData } from '@verdent/shared';
import {
  resolveManagerFeedLocateIndex,
  resolveVisibleTurnIndex,
  toNumericMessageId,
  type ManagerFeedLocateWindow,
} from '@/models/managerFeedLocateWindow';
import type { MessageFeedLocateRequest } from '../ChatMessage/components/MessageList';
import type { FeedLocateResult } from '../ConversationSearch/feedLocate';
import type { MessageHighlightRequest } from '../ChatMessage/components/MessageList/messageHighlight';

export { resolveManagerFeedLocateIndex, resolveVisibleTurnIndex, toNumericMessageId };
export type { ManagerFeedLocateWindow };

export type ManagerFeedLocateSource = 'route' | 'reply' | 'search';
export type ManagerFeedLocateSurfaceHint = 'turn' | 'user-bubble' | 'assistant-block' | 'task-card';

export interface ManagerFeedLocateHighlight {
  source: ManagerFeedLocateSource;
  surfaceHint?: ManagerFeedLocateSurfaceHint;
  assistantMessageId?: string;
  surfaceMessageId?: number;
}

export interface ManagerFeedLocateSearchMatch {
  messageId: number;
  role: 'user' | 'assistant';
  query: string;
  occurrenceIndex: number;
}

export interface ManagerFeedLocateTarget {
  messageId: number;
  highlight?: ManagerFeedLocateHighlight;
  searchMatch?: ManagerFeedLocateSearchMatch;
  historyStrategy?: 'current-or-around' | 'around-message';
}

interface ManagerFeedLocateRequestInput {
  key: number;
  index: number;
  target: ManagerFeedLocateTarget;
  onComplete?: (result: FeedLocateResult) => void;
  onFailed?: (result: FeedLocateResult) => void;
}

interface ManagerReplyLocateTargetInput {
  threadMessageId: string | number | null | undefined;
  feedAnchorMessageId?: number | null;
  parentMsgId?: number | null;
  replyTurns: readonly ChatTurnData[];
  quotedAuthor?: string | null;
  quotedKind?: string | null;
  assistantMessageId?: string | null;
  surfaceMessageId?: number | null;
}

export function createManagerRouteLocateTarget(messageId: number): ManagerFeedLocateTarget {
  return {
    messageId,
    highlight: { source: 'route' },
  };
}

export function createManagerSearchLocateTarget(
  messageId: number,
  options?: {
    surfaceHint?: ManagerFeedLocateSurfaceHint;
    searchMatch?: ManagerFeedLocateSearchMatch;
    messageHighlight?: boolean;
    historyStrategy?: ManagerFeedLocateTarget['historyStrategy'];
  },
): ManagerFeedLocateTarget {
  const shouldHighlightMessage = options?.messageHighlight ?? !options?.searchMatch;
  return {
    messageId,
    historyStrategy: options?.historyStrategy,
    highlight: shouldHighlightMessage
      ? { source: 'search', surfaceHint: options?.surfaceHint }
      : undefined,
    searchMatch: options?.searchMatch,
  };
}

export function createManagerReplyLocateTarget(
  input: ManagerReplyLocateTargetInput,
): ManagerFeedLocateTarget | null {
  const anchorMessageId = resolveReplyFeedAnchorMessageId(input);
  if (anchorMessageId === null) return null;

  return {
    messageId: anchorMessageId,
    highlight: {
      source: 'reply',
      surfaceHint: resolveReplyHighlightSurfaceHint(input),
      assistantMessageId: input.assistantMessageId ?? undefined,
      surfaceMessageId: input.surfaceMessageId ?? undefined,
    },
  };
}

export function toMessageHighlightRequest(
  target: ManagerFeedLocateTarget,
): MessageHighlightRequest | undefined {
  const highlight = target.highlight;
  if (!highlight) return undefined;

  return {
    surface: toMessageHighlightSurface(target.messageId, highlight),
    style: highlight.source,
    durationMs: highlight.source === 'route' ? 2200 : 800,
  };
}

export function createManagerFeedLocateRequest({
  key,
  index,
  target,
  onComplete,
  onFailed,
}: ManagerFeedLocateRequestInput): MessageFeedLocateRequest {
  const baseRequest = {
    key,
    index,
    scroll: { offset: 120 },
    messageId: target.messageId,
    highlightTarget: toMessageHighlightRequest(target),
    onComplete,
    onFailed,
  };

  if (target.searchMatch) {
    return {
      ...baseRequest,
      kind: 'occurrence',
      searchMatch: {
        ...target.searchMatch,
      },
    };
  }

  return {
    ...baseRequest,
    kind: 'turn',
  };
}

function resolveReplyHighlightSurfaceHint(
  input: ManagerReplyLocateTargetInput,
): ManagerFeedLocateSurfaceHint {
  if (input.quotedKind === 'task') return 'task-card';
  if (input.assistantMessageId) return 'assistant-block';
  if (input.quotedAuthor === 'You') return 'user-bubble';
  return 'turn';
}

function resolveReplyFeedAnchorMessageId(input: ManagerReplyLocateTargetInput): number | null {
  if (
    typeof input.feedAnchorMessageId === 'number' &&
    Number.isFinite(input.feedAnchorMessageId)
  ) {
    return input.feedAnchorMessageId;
  }

  if (typeof input.parentMsgId === 'number' && Number.isFinite(input.parentMsgId)) {
    return input.parentMsgId;
  }

  const replyParentMsgId = input.replyTurns.find(
    turn => typeof turn.metadata?.parentMsgId === 'number' && Number.isFinite(turn.metadata.parentMsgId),
  )?.metadata?.parentMsgId;
  if (typeof replyParentMsgId === 'number') return replyParentMsgId;

  return null;
}

function toMessageHighlightSurface(
  messageId: number,
  highlight: ManagerFeedLocateHighlight,
): MessageHighlightRequest['surface'] {
  if (highlight.surfaceHint === 'assistant-block' && highlight.assistantMessageId) {
    return {
      type: 'assistant-block',
      messageId: highlight.surfaceMessageId ?? messageId,
      assistantMessageId: highlight.assistantMessageId,
    };
  }

  if (highlight.surfaceHint === 'task-card') {
    return { type: 'task-card', messageId };
  }

  if (highlight.surfaceHint === 'user-bubble') {
    return { type: 'user-bubble', messageId };
  }

  return { type: 'turn', messageId };
}
