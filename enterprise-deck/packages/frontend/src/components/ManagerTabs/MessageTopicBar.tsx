import { t } from '@lingui/core/macro';
import { ChatInprogressLineIcon, TouxiangColorIcon } from '@verdent/design/icons';
import { type ChatTurnData, type TurnBoundaryId } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { appViewModel } from '@/components/AppViewModel';
import { isNotificationMessage } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseNotification';
import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import { logConvFinish } from '@/components/ChatMessage/components/MessageList/assistant-message/logConvFinish';
import { normalizeAssistantViewText } from '@/components/ChatMessage/components/MessageList/assistant-message/normalizeAssistantViewText';
import { ChannelTypeIcon } from '@/components/HomePage/ChannelTypeIcon';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import type { SessionModel } from '@/models/SessionModel';
import { matchesAssistantMsgId, topicStore } from '@/models/TopicStore';
import { getThreadTurnsBatched } from '@/services/threadTurnsBatch';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';
import {
  consumeMatchingThreadOpenRequest,
  subscribeThreadOpenRequests,
} from './threadOpenRequest';

function resolveTopicBarAgentName(
  turn: ChatTurnData,
  sessionName?: string,
  channelTargetName?: string,
): string {
  // Prefer the IM conversation name over the auto-generated session placeholder
  // / bot name so topic previews match the main feed author label.
  if (channelTargetName?.trim()) return channelTargetName;
  const turnChannelType = turn.metadata?.gateway?.handle?.channelType;
  const channelState = turnChannelType
    ? appController.gateway.channels.find(ch => ch.type === turnChannelType)
    : undefined;
  return channelState?.botName || sessionName || personalizationStore.roleName || 'Manager';
}

function getLatestVisibleAgentText(turn: ChatTurnData): string | null {
  const agentMsgs = turn.agentWorkingTree?.messages ?? [];
  for (let i = agentMsgs.length - 1; i >= 0; i--) {
    const message = agentMsgs[i];
    if (message.type === 'view' && message.textType === 'text') {
      const text = normalizeAssistantViewText(message.text ?? '');
      if (text) return text;
    }
  }
  return null;
}

interface MessageTopicBarProps {
  sessionId: string;
  messageId: TurnBoundaryId | null;
  alsoMatchMessageId?: TurnBoundaryId | null;
  session?: SessionModel;
  messageText?: string;
  messageAuthor?: string;
  align?: 'left' | 'right';
  metadataTopicSessionId?: string;
  /** Reply panel locate-in-feed should highlight the task card, not the message. */
  replyKind?: 'task';
  /** The value of data-assistant-message-id on the DOM element, used for scroll-to-locate. */
  assistantDomId?: string;
  /** Task ID to forward to agent context when replyKind === 'task'. */
  taskId?: string;
}

export const MessageTopicBar = observer(function MessageTopicBar({
  sessionId: _sessionId,
  messageId,
  alsoMatchMessageId,
  session,
  messageText = '',
  messageAuthor = '',
  align = 'right',
  metadataTopicSessionId,
  replyKind,
  assistantDomId,
  taskId,
}: MessageTopicBarProps) {
  const id = messageId != null ? String(messageId) : null;
  const alsoId = alsoMatchMessageId != null ? String(alsoMatchMessageId) : null;

  // Prefer the in-memory map; fall back to persisted metadata so the topic
  // card is visible even before the map is re-populated after a restart.
  const topicSessionId =
    (id ? topicStore.getTopicSessionId(id) : undefined) ?? metadataTopicSessionId;

  // Keep the in-memory map in sync whenever we resolved via metadata fallback.
  useEffect(() => {
    if (id && topicSessionId && !topicStore.getTopicSessionId(id)) {
      topicStore.registerTopicSession(id, topicSessionId);
    }
  }, [id, topicSessionId]);

  const topicSession = topicSessionId
    ? (appController.allSessions.find(s => s.id === topicSessionId) ??
      appController.managerProject?.sessions.find(s => s.id === topicSessionId))
    : undefined;

  // Align the manager avatar with the main conversation by resolving the
  // session-specific avatar instead of the global personalization values.
  const sessionAvatar = session ? personalizationStore.getSessionAvatar(session.id) : undefined;
  const managerAvatarColor = (sessionAvatar?.avatarColor ||
    personalizationStore.avatarColor) as AvatarColor | 'custom';
  const managerCustomAvatar = sessionAvatar?.customAvatar || personalizationStore.customAvatar;

  const logRepliesTop = useCallback(() => {
    if (!session) return;
    const project = appController.getProject(session.projectId);
    const workspace = project?.findWorkspaceBySessionId(session.id);
    void logConvFinish('replies_top', { session, project, workspace });
  }, [session]);

  // If the topic session exists but has not loaded its history yet, trigger
  // initialization so the reply count and preview appear without requiring the
  // user to explicitly open the reply panel first.
  useEffect(() => {
    if (topicSession) {
      void topicSession.reloadHistoryIfNeeded();
    }
  }, [topicSession]);

  const numericMsgId = typeof messageId === 'number' ? messageId : null;

  // Fetch full thread turns from DB so the count is not limited by the
  // in-memory virtual scroll window.
  const [dbParentMsgIdTurns, setDbParentMsgIdTurns] = useState<ChatTurnData[]>([]);
  useEffect(() => {
    if (numericMsgId == null || !session) {
      setDbParentMsgIdTurns([]);
      return;
    }
    getThreadTurnsBatched(session.id, numericMsgId).then(turns => {
      const filtered = turns.filter(
        t =>
          (replyKind === 'task'
            ? (t.metadata?.parentMsgKind ?? undefined) === 'task' ||
              (t.metadata?.parentMsgKind ?? undefined) === undefined
            : (t.metadata?.parentMsgKind ?? undefined) === replyKind) &&
          matchesAssistantMsgId(t.metadata?.parentAssistantMsgId, assistantDomId),
      );
      setDbParentMsgIdTurns(filtered);
    });
  }, [numericMsgId, session?.id, replyKind, assistantDomId]);

  // Merge DB turns with live in-memory turns to include optimistic/in-flight turns.
  const parentMsgIdThreadTurns = useMemo(() => {
    if (numericMsgId == null || !session) return [];
    const dbIds = new Set(dbParentMsgIdTurns.map(t => t.userMessageId));
    const liveTurns = session.chatTurns.filter(t => {
      if (t.metadata?.parentMsgId !== numericMsgId) return false;
      const turnKind = t.metadata?.parentMsgKind ?? undefined;
      const kindOk =
        replyKind === 'task' ? turnKind === 'task' || turnKind === undefined : turnKind === replyKind;
      if (!kindOk) return false;
      return matchesAssistantMsgId(t.metadata?.parentAssistantMsgId, assistantDomId);
    });
    const extraLive = liveTurns.filter(t => !dbIds.has(t.userMessageId));
    return [...dbParentMsgIdTurns, ...extraLive];
  }, [numericMsgId, session?.chatTurns, dbParentMsgIdTurns, replyKind, assistantDomId]);

  const openParentMsgIdReplyPanel = useCallback((focusKey?: string) => {
    if (numericMsgId == null || !id) return;
    logRepliesTop();
    appViewModel.setActiveRightPanel(null, { persist: false });
    appController.managerSession.embeddedSessionPane.close();
    topicStore.openReplyPanel(
      {
        messageId: id,
        alsoMatchMessageId: alsoId ?? undefined,
        author: messageAuthor,
        text: messageText,
        parentMsgId: numericMsgId,
        kind: replyKind,
        ...(assistantDomId != null ? { assistantMessageId: assistantDomId } : {}),
        ...(taskId ? { taskId } : {}),
      },
      focusKey ? { focusKey } : undefined,
    );
  }, [
    numericMsgId,
    id,
    alsoId,
    messageAuthor,
    messageText,
    replyKind,
    assistantDomId,
    taskId,
    logRepliesTop,
  ]);

  useEffect(() => {
    if (numericMsgId == null || !id || !session?.id) return;
    const sessionId = session.id;
    const tryConsumeRequest = () => {
      const request = consumeMatchingThreadOpenRequest({
        sessionId,
        parentMsgId: numericMsgId,
        parentMsgKind: replyKind,
        parentAssistantMsgId: assistantDomId,
      });
      if (!request) return;
      openParentMsgIdReplyPanel(request.focusKey);
    };
    tryConsumeRequest();
    return subscribeThreadOpenRequests(tryConsumeRequest);
  }, [numericMsgId, id, session?.id, replyKind, assistantDomId, openParentMsgIdReplyPanel]);

  if (!messageId || !id) return null;

  // --- parentMsgId mode ---
  const parentMsgIdUserTurnCount = parentMsgIdThreadTurns.filter(t => !!t.userMessage).length;
  const parentMsgIdAgentTurnCount = parentMsgIdThreadTurns.filter(t => getLatestVisibleAgentText(t) !== null).length;
  const parentMsgIdReplyCount = parentMsgIdUserTurnCount + parentMsgIdAgentTurnCount;

  // Pending optimistic replies that haven't materialized into chatTurns yet
  // (e.g. queued while the agent is still running). They are tracked in
  // TopicStore under the `parent:<id>` or `parent:<id>:task` key by
  // ManagerSessionPanel.handleTopicSend and confirmed/cleared by
  // MessageReplyPanel as turns arrive.
  const optimisticKey =
    numericMsgId != null
      ? replyKind === 'task'
        ? `parent:${numericMsgId}:task`
        : assistantDomId != null
          ? `parent:${numericMsgId}:msg:${assistantDomId}`
          : `parent:${numericMsgId}`
      : null;
  const parentMsgIdOptimisticAll =
    optimisticKey != null ? topicStore.getOptimisticMessages(optimisticKey) : [];
  const parentMsgIdConfirmedTextCounts = new Map<string, number>();
  for (const turn of parentMsgIdThreadTurns) {
    const msg = turn.userMessage;
    if (!msg) continue;
    const strippedMsg = stripGatewayPrefix(msg);
    const text = strippedMsg.content
      .flatMap(b =>
        b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''),
      )
      .join('');
    parentMsgIdConfirmedTextCounts.set(text, (parentMsgIdConfirmedTextCounts.get(text) ?? 0) + 1);
  }
  const parentMsgIdPendingOptimistic = (() => {
    const consumed = new Map<string, number>();
    return parentMsgIdOptimisticAll.filter(om => {
      const available = parentMsgIdConfirmedTextCounts.get(om.text) ?? 0;
      const used = consumed.get(om.text) ?? 0;
      if (used < available) {
        consumed.set(om.text, used + 1);
        return false;
      }
      return true;
    });
  })();
  const parentMsgIdTotalCount = parentMsgIdReplyCount + parentMsgIdPendingOptimistic.length;

  // --- Legacy inline reply mode: count turns whose reply_to.message_id matches ---
  const replyCount = session
    ? session.chatTurns.filter(t => {
        const rid = t.userMessage?.reply_to?.message_id;
        if (rid == null) return false;
        const ridStr = String(rid);
        return ridStr === id || (alsoId !== null && ridStr === alsoId);
      }).length
    : 0;

  // --- Legacy topic session mode ---
  const hasTopicSession = !!topicSessionId;
  const topicTurns = topicSession?.chatTurns ?? [];
  const optimisticMessages = topicSessionId ? topicStore.getOptimisticMessages(topicSessionId) : [];
  const confirmedTextCounts = new Map<string, number>();
  for (const turn of topicTurns) {
    const msg = turn.userMessage;
    if (!msg) continue;
    const strippedMsg = stripGatewayPrefix(msg);
    const text = strippedMsg.content
      .flatMap(b =>
        b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''),
      )
      .join('');
    confirmedTextCounts.set(text, (confirmedTextCounts.get(text) ?? 0) + 1);
  }
  const pendingOptimistic = (() => {
    const consumed = new Map<string, number>();
    return optimisticMessages.filter(om => {
      const available = confirmedTextCounts.get(om.text) ?? 0;
      const used = consumed.get(om.text) ?? 0;
      if (used < available) {
        consumed.set(om.text, used + 1);
        return false;
      }
      return true;
    });
  })();
  const topicAgentCount = topicTurns.filter(t => getLatestVisibleAgentText(t) !== null).length;
  const topicReplyCount =
    topicTurns.filter(t => !!t.userMessage).length + topicAgentCount + pendingOptimistic.length;

  const topicLoaded = topicSession ? topicSession.hasLoadedHistoryOnce : false;
  const showTopicCard = hasTopicSession && (!topicLoaded || topicReplyCount > 0);

  // Nothing to show if no replies in any mode (legacy inline reply mode is hidden)
  if (parentMsgIdTotalCount === 0 && !showTopicCard) return null;

  const handleReplyClick = () => {
    logRepliesTop();
    appViewModel.setActiveRightPanel(null, { persist: false });
    appController.managerSession.embeddedSessionPane.close();
    topicStore.openReplyPanel({
      messageId: id,
      alsoMatchMessageId: alsoId ?? undefined,
      author: messageAuthor,
      text: messageText,
      kind: replyKind,
    });
  };

  const handleParentMsgIdReplyClick = () => {
    openParentMsgIdReplyPanel();
  };

  const handleTopicClick = () => {
    logRepliesTop();
    appViewModel.setActiveRightPanel(null, { persist: false });
    appController.managerSession.embeddedSessionPane.close();
    if (!topicSessionId && numericMsgId != null) {
      topicStore.openReplyPanel({
        messageId: id,
        alsoMatchMessageId: alsoId ?? undefined,
        author: messageAuthor,
        text: messageText,
        parentMsgId: numericMsgId,
        kind: replyKind,
        ...(assistantDomId != null ? { assistantMessageId: assistantDomId } : {}),
        ...(taskId ? { taskId } : {}),
      });
      return;
    }
    topicStore.openReplyPanel({
      messageId: id,
      alsoMatchMessageId: alsoId ?? undefined,
      author: messageAuthor,
      text: messageText,
      isTopic: true,
      topicSessionId,
      kind: replyKind,
    });
  };

  const email = '';
  const displayName = email.includes('@') ? email.split('@')[0] : email || 'User';
  const userInitial = displayName.charAt(0).toUpperCase();

  // Resolve the IM conversation name so topic preview author labels match the
  // main feed instead of the auto-generated session placeholder.
  const selectedChannel = appController.managerSession.selectedGatewayChannel;
  const sessionChannel = session
    ? appController.managerSession.getGatewayChannelBySessionId(session.id)
    : undefined;
  const topicBarChannel = selectedChannel ?? sessionChannel;
  const channelTargetName =
    topicBarChannel?.target ??
    (session?.gatewayChannelId ? appController.managerSession.getGatewayTargetForSession(session.id) : undefined);
  const channelIcon = topicBarChannel ? (
    <ChannelTypeIcon channelType={topicBarChannel.channelType} className='w-full h-full' />
  ) : undefined;

  type PreviewItem = { key: string; name: string; initial: string; text: string; isAgent: boolean };

  // --- parentMsgId mode preview items: from DB-backed parentMsgIdThreadTurns ---
  const parentMsgIdPreviewItems: PreviewItem[] = [];
  if (numericMsgId != null && session) {
    for (const turn of parentMsgIdThreadTurns.slice(-5)) {
      const turnKey = String(turn.userMessageId ?? turn.statusMessageId);
      const msg = turn.userMessage;
      if (msg && !isNotificationMessage(msg)) {
        const strippedMsg = stripGatewayPrefix(msg);
        const userText = strippedMsg.content
          .flatMap(b =>
            b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''),
          )
          .join('')
          .slice(0, 60);
        parentMsgIdPreviewItems.push({
          key: `${turnKey}-user`,
          name: displayName,
          initial: userInitial,
          text: userText,
          isAgent: false,
        });
      }
      const agentMsgs = turn.agentWorkingTree?.messages ?? [];
      for (let i = agentMsgs.length - 1; i >= 0; i--) {
        const m = agentMsgs[i];
        if (m.type === 'view' && m.textType === 'text') {
          const text = normalizeAssistantViewText(m.text ?? '');
          if (!text) continue;
          const agentName = resolveTopicBarAgentName(turn, session?.name, channelTargetName);
          parentMsgIdPreviewItems.push({
            key: `${turnKey}-agent`,
            name: agentName,
            initial: agentName.charAt(0).toUpperCase(),
            text: text.slice(0, 60),
            isAgent: true,
          });
          break;
        }
      }
    }
  }
  // Append pending optimistic replies (queued, not yet echoed) so the user sees
  // the messages they just sent immediately in the topic card preview.
  for (const om of parentMsgIdPendingOptimistic) {
    parentMsgIdPreviewItems.push({
      key: `parent-optimistic-${om.id}`,
      name: displayName,
      initial: userInitial,
      text: om.text.slice(0, 60),
      isAgent: false,
    });
  }

  // --- Legacy topic session mode preview items ---
  const allPreviewItems: PreviewItem[] = [];
  for (const turn of topicTurns) {
    const turnKey = String(turn.userMessageId ?? turn.statusMessageId);
    const msg = turn.userMessage;
    if (msg && !isNotificationMessage(msg)) {
      const strippedMsg = stripGatewayPrefix(msg);
      const userText = strippedMsg.content
        .flatMap(b =>
          b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''),
        )
        .join('')
        .slice(0, 60);
      allPreviewItems.push({
        key: `${turnKey}-user`,
        name: displayName,
        initial: userInitial,
        text: userText,
        isAgent: false,
      });
    }
    const agentMsgs = turn.agentWorkingTree?.messages ?? [];
    for (let i = agentMsgs.length - 1; i >= 0; i--) {
      const m = agentMsgs[i];
      if (m.type === 'view' && m.textType === 'text') {
        const text = normalizeAssistantViewText(m.text ?? '');
        if (!text) continue;
        const agentName = resolveTopicBarAgentName(turn, session?.name, channelTargetName);
        allPreviewItems.push({
          key: `${turnKey}-agent`,
          name: agentName,
          initial: agentName.charAt(0).toUpperCase(),
          text: text.slice(0, 60),
          isAgent: true,
        });
        break;
      }
    }
  }
  const pendingPreviewItems: PreviewItem[] = pendingOptimistic.map(om => ({
    key: `optimistic-${om.id}`,
    name: displayName,
    initial: userInitial,
    text: om.text.slice(0, 60),
    isAgent: false,
  }));
  const finalPreviewItems = [...allPreviewItems, ...pendingPreviewItems].slice(-5);

  // Shared card renderer
  const renderTopicCard = (
    count: number,
    items: PreviewItem[],
    onClick: () => void,
    onItemClick?: (item: PreviewItem) => void,
    title?: string,
  ) => (
    <div
      role='button'
      tabIndex={0}
      className='relative flex flex-col gap-[6px] text-left w-full rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-[8px] cursor-pointer'
      onClick={onClick}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <span
        aria-hidden='true'
        className={`absolute -top-[4px] size-[8px] rotate-45 rounded-tl-[3px] bg-background-deck-module-background-v2 border-l border-t border-border-clear-10-6-v2 [clip-path:polygon(0_0,100%_0,0_100%)] ${
          align === 'left' ? 'left-5' : 'right-5'
        }`}
      />
      <div className='flex items-center gap-[6px] w-full pb-[8px] border-b border-black-clear-4-v2'>
        <ChatInprogressLineIcon className='shrink-0 size-[14px] text-black-clear-45-v2' />
        <span className='flex-1 min-w-0 truncate text-[13px] font-semibold leading-[1.5] text-black-clear-85-v2'>
          {title || `${count} ${count === 1 ? t`Reply` : t`Replies`}`}
        </span>
        <span className='shrink-0 text-[13px] leading-[1.5] text-black-clear-45-v2'>
          {t`Reply`}
        </span>
      </div>
      {items.length > 0 && (
        <div className='flex flex-col gap-[8px] py-[8px] w-full'>
          {items.map(item => (
            <div
              key={item.key}
              role={onItemClick ? 'button' : undefined}
              tabIndex={onItemClick ? 0 : undefined}
              className={`flex items-center gap-[6px] w-full rounded-[4px] px-1 py-[2px] ${
                onItemClick ? 'cursor-pointer hover:bg-black-clear-6-v2 transition-colors' : ''
              }`}
              onClick={
                onItemClick
                  ? e => {
                      e.stopPropagation();
                      onItemClick(item);
                    }
                  : undefined
              }
              onKeyDown={
                onItemClick
                  ? e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        onItemClick(item);
                      }
                    }
                  : undefined
              }
            >
              <div className='flex items-center gap-[4px] shrink-0'>
                {item.isAgent ? (
                  <AssistantAvatar
                    name={item.name}
                    avatarColor={managerAvatarColor}
                    customAvatar={managerCustomAvatar}
                    channelIcon={channelIcon}
                    size={16}
                    showName={false}
                    useWebp
                  />
                ) : (
                  <TouxiangColorIcon size={16} className='shrink-0' />
                )}
                <span className='text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
                  {item.name}
                </span>
              </div>
              <span className='flex-1 min-w-0 text-[13px] leading-[1.5] text-black-clear-45-v2 truncate'>
                {item.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`flex flex-col mt-[4px] w-full ${align === 'left' ? 'items-start' : 'items-end'}`}
    >
      {/* parentMsgId mode: topic card */}
      {parentMsgIdTotalCount > 0 &&
        renderTopicCard(
          parentMsgIdTotalCount,
          parentMsgIdPreviewItems.slice(-5),
          handleParentMsgIdReplyClick,
          item => {
            if (numericMsgId == null) return;
            openParentMsgIdReplyPanel(item.key);
          },
          numericMsgId != null
            ? topicStore.getThreadTitle({
                parentMsgId: numericMsgId,
                ...(replyKind === 'task' ? { parentMsgKind: 'task' as const } : {}),
                ...(assistantDomId != null ? { parentAssistantMsgId: assistantDomId } : {}),
              })
            : undefined,
        )}
      {/* Legacy inline reply mode: hidden */}
      {/* Legacy topic session mode: topic card */}
      {showTopicCard && (
        <div
          role='button'
          tabIndex={0}
          className='relative flex flex-col gap-[6px] text-left w-full rounded-[8px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-[8px] cursor-pointer'
          onClick={handleTopicClick}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTopicClick();
            }
          }}
        >
          <span
            aria-hidden='true'
            className={`absolute -top-[4px] size-[8px] rotate-45 rounded-tl-[3px] bg-background-deck-module-background-v2 border-l border-t border-border-clear-10-6-v2 [clip-path:polygon(0_0,100%_0,0_100%)] ${
              align === 'left' ? 'left-5' : 'right-5'
            }`}
          />
          <div className='flex items-center gap-[6px] w-full pb-[8px] border-b border-black-clear-4-v2'>
            <ChatInprogressLineIcon className='shrink-0 size-[14px] text-black-clear-45-v2' />
            <span className='flex-1 min-w-0 truncate text-[13px] font-semibold leading-[1.5] text-black-clear-85-v2'>
              {topicSession && (topicSession.loading || !topicSession.hasLoadedHistoryOnce)
                ? '…'
                : topicReplyCount > 0
                  ? `${topicReplyCount} ${topicReplyCount === 1 ? t`Reply` : t`Replies`}`
                  : t`Replies`}
            </span>
            <span className='shrink-0 text-[13px] leading-[1.5] text-black-clear-45-v2'>
              {t`Reply`}
            </span>
          </div>
          <div className='flex flex-col gap-[8px] py-[8px] w-full'>
            {finalPreviewItems.map(item => (
              <div
                key={item.key}
                role='button'
                tabIndex={0}
                className='flex items-center gap-[6px] w-full rounded-[4px] -mx-1 px-1 py-[2px] cursor-pointer hover:bg-black-clear-6-v2 transition-colors'
                onClick={e => {
                  e.stopPropagation();
                  logRepliesTop();
                  appViewModel.setActiveRightPanel(null, { persist: false });
                  appController.managerSession.embeddedSessionPane.close();
                  topicStore.openReplyPanel(
                    {
                      messageId: id,
                      alsoMatchMessageId: alsoId ?? undefined,
                      author: messageAuthor,
                      text: messageText,
                      isTopic: true,
                      topicSessionId,
                      kind: replyKind,
                    },
                    { focusKey: item.key },
                  );
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    logRepliesTop();
                    appViewModel.setActiveRightPanel(null, { persist: false });
                    appController.managerSession.embeddedSessionPane.close();
                    topicStore.openReplyPanel(
                      {
                        messageId: id,
                        alsoMatchMessageId: alsoId ?? undefined,
                        author: messageAuthor,
                        text: messageText,
                        isTopic: true,
                        topicSessionId,
                      },
                      { focusKey: item.key },
                    );
                  }
                }}
              >
                <div className='flex items-center gap-[4px] shrink-0'>
                  {item.isAgent ? (
                    <AssistantAvatar
                      name={item.name}
                      avatarColor={managerAvatarColor}
                      customAvatar={managerCustomAvatar}
                      channelIcon={channelIcon}
                      size={16}
                      showName={false}
                      useWebp
                    />
                  ) : (
                    <TouxiangColorIcon size={16} className='shrink-0' />
                  )}
                  <span className='text-[12px] font-semibold leading-[18px] text-black-clear-85-v2 whitespace-nowrap'>
                    {item.name}
                  </span>
                </div>
                <span className='flex-1 min-w-0 text-[13px] leading-[1.5] text-black-clear-45-v2 truncate'>
                  {item.text}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
