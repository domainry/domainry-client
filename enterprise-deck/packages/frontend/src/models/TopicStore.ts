import { makeAutoObservable } from 'mobx';
import type { ChatTurnData } from '@verdent/shared';

export interface QuotedMessage {
  messageId: string;
  alsoMatchMessageId?: string;
  author: string;
  text: string;
  /** 0-based index of the referenced block (paragraph/node) within the user message doc. */
  blockIndex?: number;
  /** When the quoted source is an assistant view-message, its `message.id`. */
  assistantMessageId?: string;
  /** Message id used by the assistant block highlight surface. */
  surfaceMessageId?: number;
  isTopic?: boolean;
  topicSessionId?: string;
  /** When set, this reply uses the in-session parentMsgId threading mode. */
  parentMsgId?: number;
  /** Marks the reply source kind so feed-locate can pick the correct anchor. */
  kind?: 'task';
  /** Task ID associated with the quoted task card, forwarded to agent context. */
  taskId?: string;
}

/** Composite identity key for a thread: messageId + optional kind. */
export function threadKey(msg: Pick<QuotedMessage, 'messageId' | 'kind'>): string {
  return msg.kind ? `${msg.messageId}:${msg.kind}` : msg.messageId;
}

/**
 * Match a turn's persisted `parentAssistantMsgId` against the panel's expected
 * assistant message id with tolerance for legacy / drifted ids.
 *
 * - When `expected` is provided: accept turns whose `parentAssistantMsgId`
 *   equals it, or is missing (legacy data sent before the field existed, or
 *   ids that drifted between the streaming runtime id and the rebuilt
 *   `agent-{dbMsgId}` id on history reload). Also tolerate turns whose
 *   persisted id is a legacy non-stable form (anything not starting with
 *   `agent-`, e.g. raw upstream `text_xxx` content-block ids that were
 *   regenerated as random ids on history reload before the rebuild fix).
 *   In that case `parentMsgId` alone is the source of truth.
 * - When `expected` is absent: require the turn's `parentAssistantMsgId` to
 *   also be absent, preserving the previous behavior for non-block-scoped
 *   threads.
 */
export function matchesAssistantMsgId(
  turnParentAssistantMsgId: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  const a = turnParentAssistantMsgId ?? undefined;
  const b = expected ?? undefined;
  if (b === undefined) return a === undefined;
  if (a === undefined || a === b) return true;
  // Legacy / drifted persisted id: not in the stable `agent-...` namespace.
  // Fall back to parentMsgId-only matching by accepting any value here.
  if (!a.startsWith('agent-')) return true;
  return false;
}

export interface OptimisticMessage {
  id: string;
  text: string;
}

export interface PendingReplyNotification {
  quotedMessage: QuotedMessage;
  snapshotTurnCount: number;
}

export type ManagerChatTab = 'chat' | 'artifacts' | 'topic' | 'task';

export interface ThreadTitleIdentity {
  parentMsgId: number;
  parentMsgKind?: 'task';
  parentAssistantMsgId?: string;
}

function buildThreadTitleKey(identity: ThreadTitleIdentity): string {
  const kind = identity.parentMsgKind ?? '';
  const assistantId = identity.parentAssistantMsgId ?? '';
  if (!kind && !assistantId) return `parent:${identity.parentMsgId}`;
  return `parent:${identity.parentMsgId}|kind:${kind}|assistant:${assistantId}`;
}

class TopicStore {
  activeTab: ManagerChatTab = 'chat';
  quotedMessage: QuotedMessage | null = null;
  replyPanelMessage: QuotedMessage | null = null;
  replyPanelQuotedMessage: QuotedMessage | null = null;
  pendingReplyNotifications: PendingReplyNotification[] = [];
  /** Reply key (e.g. `${turnKey}-user` | `${turnKey}-agent`) to focus inside the reply panel after open. */
  replyPanelFocusKey: string | null = null;
  /** Increments every time `replyPanelFocusKey` is set so the panel can re-scroll on repeated clicks. */
  replyPanelFocusVersion = 0;
  /**
   * Snapshot of the reply panel that was open when a task was opened from inside
   * a reply thread. Used to restore the reply panel via the back arrow in the
   * embedded task panel header. Cleared when the embedded panel is closed
   * normally or when no longer applicable.
   */
  pendingReplyPanelRestore: QuotedMessage | null = null;
  pendingReplyPanelRestoreFocusKey: string | null = null;
  /**
   * Session id of the embedded task that captured the restore state. Used to
   * invalidate the back-target when a different task is opened via any entry
   * (artifacts, task card, chat tabs, etc.) so we don't restore a reply panel
   * tied to a stale session.
   */
  pendingReplyPanelRestoreForSessionId: string | null = null;
  /**
   * Auto-generated reply-thread titles keyed by full thread identity
   * (parentMsgId + optional kind / assistant block id). Hydrated from persisted
   * anchor-message metadata on load and updated live after the first reply
   * triggers title generation.
   */
  threadTitles: Map<string, string> = new Map();
  /** thread identities whose title is currently being generated (shows Loading). */
  threadTitleGenerating: Set<string> = new Set();
  private messageTopicMap: Map<string, string> = new Map();
  private optimisticMap: Map<string, OptimisticMessage[]> = new Map();
  private onOpenReplyPanelCallback: (() => void) | null = null;
  private onCloseSearchCallback: (() => void) | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  registerOnOpenReplyPanel(cb: () => void) {
    this.onOpenReplyPanelCallback = cb;
  }

  registerOnCloseSearch(cb: () => void) {
    this.onCloseSearchCallback = cb;
    return () => {
      if (this.onCloseSearchCallback === cb) {
        this.onCloseSearchCallback = null;
      }
    };
  }

  closeSearch() {
    this.onCloseSearchCallback?.();
  }

  setActiveTab(tab: ManagerChatTab) {
    if (this.activeTab !== tab) {
      this.closeReplyPanel();
    }
    this.activeTab = tab;
  }

  setQuotedMessage(msg: QuotedMessage | null) {
    this.quotedMessage = msg;
  }

  clearQuotedMessage() {
    this.quotedMessage = null;
  }

  openReplyPanel(msg: QuotedMessage, opts?: { focusKey?: string | null }) {
    this.onOpenReplyPanelCallback?.();
    this.onCloseSearchCallback?.();
    this.replyPanelMessage = msg;
    this.replyPanelQuotedMessage = null;
    this.removePendingReplyNotification(msg.messageId, msg.kind);
    if (opts?.focusKey) {
      this.replyPanelFocusKey = opts.focusKey;
      this.replyPanelFocusVersion += 1;
    } else {
      this.replyPanelFocusKey = null;
    }
  }

  focusReplyPanelItem(focusKey: string) {
    this.replyPanelFocusKey = focusKey;
    this.replyPanelFocusVersion += 1;
  }

  clearReplyPanelFocus() {
    this.replyPanelFocusKey = null;
  }

  closeReplyPanel() {
    this.replyPanelMessage = null;
    this.replyPanelQuotedMessage = null;
    this.replyPanelFocusKey = null;
  }

  /**
   * Save the currently open reply panel so it can be restored later (e.g. when
   * an embedded task panel opened from within the reply thread is dismissed via
   * the back arrow). No-op when no reply panel is open.
   */
  captureReplyPanelForRestore(targetSessionId?: string | null) {
    if (this.replyPanelMessage) {
      this.pendingReplyPanelRestore = this.replyPanelMessage;
      this.pendingReplyPanelRestoreFocusKey = this.replyPanelFocusKey;
      this.pendingReplyPanelRestoreForSessionId = targetSessionId ?? null;
    } else {
      this.pendingReplyPanelRestore = null;
      this.pendingReplyPanelRestoreFocusKey = null;
      this.pendingReplyPanelRestoreForSessionId = null;
    }
  }

  clearReplyPanelRestore() {
    this.pendingReplyPanelRestore = null;
    this.pendingReplyPanelRestoreFocusKey = null;
    this.pendingReplyPanelRestoreForSessionId = null;
  }

  /**
   * Invalidate the captured restore state when a different embedded session is
   * being opened. No-op when the captured target matches or when nothing was
   * captured with a session binding.
   */
  validateReplyPanelRestoreForSession(sessionId: string | null | undefined) {
    const bound = this.pendingReplyPanelRestoreForSessionId;
    if (bound != null && bound !== sessionId) {
      this.clearReplyPanelRestore();
    }
  }

  /** Whether a captured restore target is valid for the given embedded session. */
  canRestoreReplyPanelFor(sessionId: string | null | undefined): boolean {
    if (this.pendingReplyPanelRestore == null) return false;
    const bound = this.pendingReplyPanelRestoreForSessionId;
    return bound == null || bound === sessionId;
  }

  /** Restore the previously captured reply panel. Returns true if restored. */
  restoreReplyPanel(): boolean {
    const msg = this.pendingReplyPanelRestore;
    if (!msg) return false;
    const focusKey = this.pendingReplyPanelRestoreFocusKey;
    this.pendingReplyPanelRestore = null;
    this.pendingReplyPanelRestoreFocusKey = null;
    this.pendingReplyPanelRestoreForSessionId = null;
    this.openReplyPanel(msg, focusKey ? { focusKey } : undefined);
    return true;
  }

  addPendingReplyNotification(notification: PendingReplyNotification) {
    const key = threadKey(notification.quotedMessage);
    const exists = this.pendingReplyNotifications.some(
      n => threadKey(n.quotedMessage) === key,
    );
    if (!exists) {
      this.pendingReplyNotifications = [...this.pendingReplyNotifications, notification];
    }
  }

  updatePendingReplyNotificationSnapshot(messageId: string, snapshotTurnCount: number, kind?: 'task') {
    const key = kind ? `${messageId}:${kind}` : messageId;
    this.pendingReplyNotifications = this.pendingReplyNotifications.map(n =>
      threadKey(n.quotedMessage) === key ? { ...n, snapshotTurnCount } : n,
    );
  }

  removePendingReplyNotification(messageId: string, kind?: 'task') {
    const key = kind ? `${messageId}:${kind}` : messageId;
    this.pendingReplyNotifications = this.pendingReplyNotifications.filter(
      n => threadKey(n.quotedMessage) !== key,
    );
  }

  // Clear notifications by parentMsgId. Feed and summary may carry different
  // messageId for the same topic, so messageId-based removal can miss; parentMsgId
  // is stable across both entry points.
  removePendingReplyNotificationByParentMsgId(parentMsgId: number) {
    this.pendingReplyNotifications = this.pendingReplyNotifications.filter(
      n => n.quotedMessage.parentMsgId !== parentMsgId,
    );
  }

  clearAllPendingReplyNotifications() {
    this.pendingReplyNotifications = [];
  }

  setReplyPanelQuotedMessage(msg: QuotedMessage | null) {
    this.replyPanelQuotedMessage = msg;
  }

  clearReplyPanelQuotedMessage() {
    this.replyPanelQuotedMessage = null;
  }

  getTopicSessionId(messageId: string): string | undefined {
    return this.messageTopicMap.get(messageId);
  }

  getMessageIdByTopicSessionId(topicSessionId: string): string | undefined {
    for (const [msgId, sid] of this.messageTopicMap) {
      if (sid === topicSessionId) return msgId;
    }
    return undefined;
  }

  registerTopicSession(messageId: string, sessionId: string) {
    this.messageTopicMap.set(messageId, sessionId);
  }

  // --- reply-thread title helpers (keyed by thread identity) ---

  setThreadTitle(identity: ThreadTitleIdentity, title: string | undefined) {
    const key = buildThreadTitleKey(identity);
    if (title) {
      this.threadTitles.set(key, title);
    } else {
      this.threadTitles.delete(key);
    }
  }

  getThreadTitle(identity: ThreadTitleIdentity): string | undefined {
    return this.threadTitles.get(buildThreadTitleKey(identity));
  }

  setThreadTitleGenerating(identity: ThreadTitleIdentity, generating: boolean) {
    const key = buildThreadTitleKey(identity);
    if (generating) {
      this.threadTitleGenerating.add(key);
    } else {
      this.threadTitleGenerating.delete(key);
    }
  }

  isThreadTitleGenerating(identity: ThreadTitleIdentity): boolean {
    return this.threadTitleGenerating.has(buildThreadTitleKey(identity));
  }

  restoreFromChatTurns(turns: ChatTurnData[]) {
    for (const turn of turns) {
      const topicSessionId = turn.metadata?.topicSessionId;
      if (topicSessionId && turn.statusMessageId != null) {
        const key = String(turn.statusMessageId);
        if (!this.messageTopicMap.has(key)) {
          this.messageTopicMap.set(key, topicSessionId);
        }
      }
      const userTopicSessionId = turn.metadata?.userTopicSessionId;
      if (userTopicSessionId && turn.userMessageId != null) {
        const key = String(turn.userMessageId);
        if (!this.messageTopicMap.has(key)) {
          this.messageTopicMap.set(key, userTopicSessionId);
        }
      }
      const anchorId = turn.statusMessageId ?? turn.userMessageId;
      if (anchorId != null) {
        const parentMsgId = Number(anchorId);
        const threadTitles = turn.metadata?.parentMsgTitles;
        if (threadTitles) {
          for (const value of Object.values(threadTitles)) {
            this.setThreadTitle(
              {
                parentMsgId,
                parentMsgKind: value.parentMsgKind,
                parentAssistantMsgId: value.parentAssistantMsgId,
              },
              value.title,
            );
          }
        }
        const legacyThreadTitle = turn.metadata?.parentMsgTitle;
        if (legacyThreadTitle) {
          this.setThreadTitle({ parentMsgId }, legacyThreadTitle);
        }
      }
    }
  }

  // --- parentMsgId threading mode helpers ---

  /**
   * Check if the reply panel is using the in-session parentMsgId mode
   * (as opposed to the legacy topicSession mode).
   */
  get isParentMsgIdMode(): boolean {
    return this.replyPanelMessage?.parentMsgId != null;
  }

  /**
   * Get the parentMsgId for the currently open reply panel.
   */
  get activeParentMsgId(): number | undefined {
    return this.replyPanelMessage?.parentMsgId;
  }

  /**
   * Count replies for a given parent message from chatTurns.
   * Pass `kind` to count only turns belonging to the task thread ('task') or the
   * assistant-bubble thread (undefined / absent).
   * Pass `assistantMessageId` to count only turns for a specific view block.
   */
  getReplyCount(turns: ChatTurnData[], parentMsgId: number, kind?: 'task', assistantMessageId?: string): number {
    return turns.filter(
      t =>
        t.metadata?.parentMsgId === parentMsgId &&
        (kind === 'task'
          ? (t.metadata?.parentMsgKind ?? undefined) === 'task' || (t.metadata?.parentMsgKind ?? undefined) === undefined
          : (t.metadata?.parentMsgKind ?? undefined) === kind) &&
        matchesAssistantMsgId(t.metadata?.parentAssistantMsgId, assistantMessageId),
    ).length;
  }

  /**
   * Filter chatTurns to get only thread messages for a given parentMsgId.
   * Pass `kind` to get only turns belonging to the task thread ('task') or the
   * assistant-bubble thread (undefined / absent).
   * Pass `assistantMessageId` to get only turns for a specific view block.
   */
  getThreadTurns(turns: ChatTurnData[], parentMsgId: number, kind?: 'task', assistantMessageId?: string): ChatTurnData[] {
    return turns.filter(
      t =>
        t.metadata?.parentMsgId === parentMsgId &&
        (kind === 'task'
          ? (t.metadata?.parentMsgKind ?? undefined) === 'task' || (t.metadata?.parentMsgKind ?? undefined) === undefined
          : (t.metadata?.parentMsgKind ?? undefined) === kind) &&
        matchesAssistantMsgId(t.metadata?.parentAssistantMsgId, assistantMessageId),
    );
  }

  /**
   * Filter chatTurns to get only main-line messages (no parentMsgId).
   */
  getMainLineTurns(turns: ChatTurnData[]): ChatTurnData[] {
    return turns.filter(t => t.metadata?.parentMsgId == null);
  }

  // --- optimistic message helpers (support both topic session id and parentMsgId key) ---

  addOptimisticMessage(topicKey: string, msg: OptimisticMessage) {
    const list = this.optimisticMap.get(topicKey) ?? [];
    this.optimisticMap.set(topicKey, [...list, msg]);
  }

  confirmOptimisticMessages(topicKey: string, confirmedTextCounts: Map<string, number>) {
    const list = this.optimisticMap.get(topicKey) ?? [];
    const consumed = new Map<string, number>();
    const pending = list.filter(m => {
      const available = confirmedTextCounts.get(m.text) ?? 0;
      const used = consumed.get(m.text) ?? 0;
      if (used < available) {
        consumed.set(m.text, used + 1);
        return false;
      }
      return true;
    });
    // Skip the observable write when nothing was actually consumed; otherwise
    // mobx fires a reaction on every confirm call (even when the list shape is
    // unchanged), which together with React effects that depend on derived
    // values (e.g. confirmedTextCounts in MessageReplyPanel) causes an
    // infinite update loop.
    if (pending.length === list.length) return;
    this.optimisticMap.set(topicKey, pending);
  }

  getOptimisticMessages(topicKey: string): OptimisticMessage[] {
    return this.optimisticMap.get(topicKey) ?? [];
  }
}

export const topicStore = new TopicStore();
