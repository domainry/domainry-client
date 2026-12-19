import type { ConversationSearchItem } from '../../services/ConversationSearch/ConversationSearchService';

export type GlobalSearchFeedLocateTarget =
  | {
      kind: 'feed';
      anchorMessageId: number;
    }
  | {
      kind: 'thread';
      anchorMessageId: number;
    }
  | {
      kind: 'task-card';
      anchorMessageId: number;
      surfaceHint?: 'task-card';
      taskSessionId?: string;
      matchMessageId: number;
    }
  | { kind: 'unsupported' };

export function resolveGlobalSearchFeedLocateTarget(
  item: ConversationSearchItem,
): GlobalSearchFeedLocateTarget {
  if (item.isThread && item.parentMsgId != null) {
    return { kind: 'thread', anchorMessageId: item.parentMsgId };
  }

  if (item.managerAnchorMsgId != null) {
    return {
      kind: 'task-card',
      anchorMessageId: item.managerAnchorMsgId,
      surfaceHint: item.managerAnchorSurface ?? undefined,
      taskSessionId:
        item.managerAnchorSurface === 'task-card' ? (item.taskSessionId ?? undefined) : undefined,
      matchMessageId: item.msgId,
    };
  }

  if (item.feedAnchorMsgId == null) {
    return { kind: 'unsupported' };
  }

  return {
    kind: 'feed',
    anchorMessageId: item.feedAnchorMsgId,
  };
}
