import { t } from '@lingui/core/macro';
import type { AttachedImage, ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import {
  ChatInprogressLineIcon,
  ClosureIcon,
  ExpandLargeWindowIcon,
  SendIcon,
  SquareEnlargeIcon,
  SquareShrinkIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import type { AgentWorkingTreeViewMessage, ChatTurnData, UserMessageBody } from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appViewModel } from '@/components/AppViewModel';
import { TaskGroupCard } from '@/components/ChatMessage/components/cards/TaskGroupCard';
import { isNotificationMessage } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseNotification';
import { collectTaskCardArtifacts } from '@/components/ChatMessage/components/cards/TaskGroupCard/taskArtifacts';
import { buildTaskCardItemFromNotification } from '@/components/ChatMessage/components/cards/TaskGroupCard/taskNotificationCard';
import { AgentProcessSection } from '@/components/ChatMessage/components/MessageList/assistant-message/AgentProcessSection';
import { AssistantAvatar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import { AssistantMessageOperationsBar } from '@/components/ChatMessage/components/MessageList/assistant-message/AssistantMessageOperationsBar';
import { normalizeAssistantViewText } from '@/components/ChatMessage/components/MessageList/assistant-message/normalizeAssistantViewText';
import { MemoizedMarkdown } from '@/components/ChatMessage/components/MessageList/assistant-message/StreamingMarkdown';
import { ChatDateDivider } from '@/components/ChatMessage/components/MessageList/common/ChatDateDivider';
import {
  NEW_THREAD_FLOATING_ACTION_CLASS_NAME,
  NEW_THREAD_FLOATING_ACTION_ICON_SIZE,
} from '@/components/ChatMessage/components/MessageList/common/NewThreadFloatingAction';
import { UserMessage } from '@/components/ChatMessage/components/MessageList/user-message/UserMessage';
import {
  type ActionItem,
  buildNextActionItems,
} from '@/components/ChatMessage/components/NextActionPanel';
import { AGENT_WORKING_TREE_SCENES } from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { AgentWorkingTreeProvider } from '@/components/ChatMessage/context/AgentWorkingTreeProvider';
import type { ChatMessageContextValue } from '@/components/ChatMessage/context/ChatMessageContext';
import { ChatTurnItemProvider } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { ChatMessageProvider } from '@/components/ChatMessage/providers/ChatMessageProvider';
import ErrorBoundary from '@/components/ErrorBoundary';
import { ChannelTypeIcon } from '@/components/HomePage/ChannelTypeIcon';
import { createMarkdownComponents } from '@/components/MarkdownComponents';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { EditorController } from '@/components/RichTextEditor';
import { useOwnedEditorController } from '@/components/RichTextEditor/useOwnedEditorController';
import type { AvatarColor } from '@/components/SettingsPage/AnimatedAvatar';
import { appController } from '@/models/AppController';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import { personalizationStore } from '@/models/PersonalizationStore';
import { sessionKey } from '@/models/projectSource';
import type { SessionModel } from '@/models/SessionModel';
import { matchesAssistantMsgId, topicStore } from '@/models/TopicStore';
import { ipcService } from '@/services/IPCService';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';
import { formatChatDateDivider, isSameLocalDay } from '@/utils/timestampUtils';
import type { ManagerFeedLocateTarget } from './managerFeedLocate';
import { createManagerReplyLocateTarget } from './managerFeedLocate';

function resolveReplyThreadAgentName(
  turn: ChatTurnData,
  sessionName?: string,
  channelTargetName?: string,
): string {
  // Prefer the IM conversation name (e.g. the Feishu chat title) over the
  // auto-generated session placeholder / bot name, matching the main feed.
  if (channelTargetName?.trim()) return channelTargetName;
  const turnChannelType = turn.metadata?.gateway?.handle?.channelType;
  const channelState = turnChannelType
    ? appController.gateway.channels.find(ch => ch.type === turnChannelType)
    : undefined;
  return channelState?.botName || sessionName || personalizationStore.roleName || 'Manager';
}

function getLatestVisibleReplyAgentText(turn: ChatTurnData): string | null {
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

interface ReplyUserMessageBubbleProps {
  msg: UserMessageBody;
  projectId: number;
  displayName: string;
  turnKey: string;
  onReplyToClick?: () => void;
  onOpenMessageLink: (href: string) => void;
}

const ReplyUserMessageBubble = observer(function ReplyUserMessageBubble({
  msg,
  projectId,
  displayName,
  turnKey,
  onReplyToClick,
  onOpenMessageLink,
}: ReplyUserMessageBubbleProps) {
  // Strip <Gateway> routing headers so reply bubbles only show the user's
  // actual message, not the internal channel metadata.
  const displayMsg = stripGatewayPrefix(msg);
  const editorController = useOwnedEditorController(
    () =>
      new EditorController({
        readonly: true,
        projectId,
        useMessage: displayMsg,
        onOpenMessageLink,
        extensions: {
          slashCommand: { enable: true, getProjectCommandsDir: () => '' },
          mention: {
            enable: true,
            context: { getWorkingDir: () => '', getProjectId: () => undefined },
          },
        },
      }),
    [turnKey, projectId, onOpenMessageLink],
  );

  if (!editorController) return null;

  return (
    <UserMessage
      controller={editorController}
      replyTo={msg.reply_to ?? undefined}
      onReplyToClick={onReplyToClick}
    />
  );
});

interface MessageReplyPanelProps {
  session: SessionModel;
  onLocateInFeed: (target: ManagerFeedLocateTarget) => void | Promise<unknown>;
  onSend?: (data: ChatboxSendData, source: ChatboxSendSource) => Promise<boolean>;
  onNextActionSend?: (item: Extract<ActionItem, { type: 'prompt' }>) => void;
  chatbox?: React.ReactNode;
  headerTrailing?: React.ReactNode;
  /** 受控放大状态（由父级布局控制）。 */
  isEnlarged?: boolean;
  /** 切换放大状态。 */
  onToggleEnlarge?: () => void;
}

export const MessageReplyPanel = observer(function MessageReplyPanel({
  session,
  onLocateInFeed,
  onSend,
  onNextActionSend,
  chatbox,
  headerTrailing,
  isEnlarged: isEnlargedProp,
  onToggleEnlarge,
}: MessageReplyPanelProps) {
  const [inputText, setInputText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isSendingRef = useRef(false);
  const quoted = topicStore.replyPanelMessage;

  const isParentMsgIdMode = !!quoted?.parentMsgId;
  const parentMsgId = quoted?.parentMsgId;

  // Align the manager avatar with the main conversation by resolving the
  // session-specific avatar instead of the global personalization values.
  const sessionAvatar = personalizationStore.getSessionAvatar(session.id);
  const managerAvatarColor = (sessionAvatar?.avatarColor ||
    personalizationStore.avatarColor) as AvatarColor | 'custom';
  const managerCustomAvatar = sessionAvatar?.customAvatar || personalizationStore.customAvatar;

  // Resolve the IM conversation name so reply-thread author labels match the
  // main feed instead of the auto-generated session placeholder.
  const selectedChannel = appController.managerSession.selectedGatewayChannel;
  const sessionChannel = appController.managerSession.getGatewayChannelBySessionId(session.id);
  const replyPanelChannel = selectedChannel ?? sessionChannel;
  const channelTargetName =
    replyPanelChannel?.target ??
    (session.gatewayChannelId ? appController.managerSession.getGatewayTargetForSession(session.id) : undefined);
  const channelIcon = replyPanelChannel ? (
    <ChannelTypeIcon channelType={replyPanelChannel.channelType} className='w-full h-full' />
  ) : undefined;

  const isTopic = !!quoted?.isTopic && !isParentMsgIdMode;
  const topicSessionId = quoted?.topicSessionId;
  const topicSession = topicSessionId
    ? (appController.allSessions.find(s => s.id === topicSessionId) ??
      appController.managerProject?.sessions.find(s => s.id === topicSessionId))
    : undefined;
  const replySession = isTopic ? topicSession : session;

  useEffect(() => {
    if (topicSession) {
      topicSession.resumeStream();
      void topicSession.reloadHistoryIfNeeded();
      void topicSession.messageQueue.load();
      isSendingRef.current = false;
    }
    return () => {
      if (topicSession) {
        topicSession.pauseStream();
      }
    };
  }, [topicSession?.id]);

  const handleLocateInFeed = useCallback(
    (target: ManagerFeedLocateTarget | null) => {
      if (!target) return;
      void onLocateInFeed(target);
    },
    [onLocateInFeed],
  );

  const messageId = quoted?.messageId ?? null;
  const assistantMessageId = quoted?.assistantMessageId;
  const threadTitleIdentity =
    isParentMsgIdMode && parentMsgId != null
      ? {
          parentMsgId,
          ...(quoted?.kind === 'task' ? { parentMsgKind: 'task' as const } : {}),
          ...(assistantMessageId != null ? { parentAssistantMsgId: assistantMessageId } : {}),
        }
      : null;

  // Full thread turns fetched from DB for parentMsgId mode, bypassing the
  // in-memory virtual scroll window which may not contain all reply turns.
  // After fetching, apply the same parentAssistantMsgId filter used by the
  // in-memory path so multi-block threads remain correctly separated.
  const [dbThreadTurns, setDbThreadTurns] = useState<ChatTurnData[]>([]);
  useEffect(() => {
    if (!isParentMsgIdMode || parentMsgId == null) {
      setDbThreadTurns([]);
      return;
    }
    ipcService.sessions.getThreadTurns(session.id, parentMsgId).then(turns => {
      const filtered = turns.filter(
        t =>
          (quoted?.kind === 'task'
            ? (t.metadata?.parentMsgKind ?? undefined) === 'task' ||
              (t.metadata?.parentMsgKind ?? undefined) === undefined
            : (t.metadata?.parentMsgKind ?? undefined) === quoted?.kind) &&
          matchesAssistantMsgId(t.metadata?.parentAssistantMsgId, assistantMessageId),
      );
      setDbThreadTurns(filtered);
    });
  }, [isParentMsgIdMode, parentMsgId, session.id, quoted?.kind, assistantMessageId]);

  // Also keep live turns from the in-memory window so that new replies during
  // the current session appear immediately without waiting for a re-fetch.
  const liveThreadTurns = useMemo(() => {
    if (!isParentMsgIdMode || parentMsgId == null) return [];
    return topicStore.getThreadTurns(
      session.chatTurns,
      parentMsgId,
      quoted?.kind,
      assistantMessageId,
    );
  }, [isParentMsgIdMode, parentMsgId, session.chatTurns, quoted?.kind, assistantMessageId]);

  // Merge: db turns as base, then append any live turns not already present.
  const mergedThreadTurns = useMemo(() => {
    if (!isParentMsgIdMode || parentMsgId == null) return [];
    const dbIds = new Set(dbThreadTurns.map(t => t.userMessageId));
    const extraLive = liveThreadTurns.filter(t => !dbIds.has(t.userMessageId));
    return [...dbThreadTurns, ...extraLive];
  }, [isParentMsgIdMode, parentMsgId, dbThreadTurns, liveThreadTurns]);

  // Compute reply turns based on mode
  const replyTurns =
    isParentMsgIdMode && parentMsgId != null
      ? mergedThreadTurns
      : isTopic
        ? (topicSession?.chatTurns ?? [])
        : messageId
          ? session.chatTurns.filter(turn => {
              const rid = turn.userMessage?.reply_to?.message_id;
              if (rid == null) return false;
              const ridStr = String(rid);
              return (
                ridStr === messageId ||
                (quoted?.alsoMatchMessageId != null && ridStr === quoted.alsoMatchMessageId)
              );
            })
          : [];

  // Cross-day divider labels keyed by reply turn index. Shown for the first
  // reply and whenever a turn crosses a day boundary from the previous one.
  const replyDividerLabels = useMemo(() => {
    const resolveTs = (turn: ChatTurnData): number | undefined =>
      turn.userMessageTimestamp ?? turn.assistantTimestamp ?? undefined;
    const labels: (string | undefined)[] = [];
    let prevTs: number | undefined;
    for (let i = 0; i < replyTurns.length; i++) {
      const curTs = resolveTs(replyTurns[i]);
      if (curTs === undefined) {
        labels.push(undefined);
        continue;
      }
      if (prevTs === undefined || !isSameLocalDay(prevTs, curTs)) {
        labels.push(formatChatDateDivider(curTs));
      } else {
        labels.push(undefined);
      }
      prevTs = curTs;
    }
    return labels;
  }, [replyTurns]);

  // Optimistic messages key: use parentMsgId string (with kind/assistantMessageId suffix) or topicSessionId
  const optimisticKey =
    isParentMsgIdMode && parentMsgId != null
      ? quoted?.kind === 'task'
        ? `parent:${parentMsgId}:task`
        : assistantMessageId != null
          ? `parent:${parentMsgId}:msg:${assistantMessageId}`
          : `parent:${parentMsgId}`
      : (topicSessionId ?? '');

  const quotedMarkdownComponents = useMemo(
    () => createMarkdownComponents({ markdownSource: quoted?.text ?? '' }),
    [quoted?.text],
  );
  const handleReplyToAgentMessage = useCallback(
    (turnKey: string, agentName: string, fallbackText: string) =>
      (message: AgentWorkingTreeViewMessage) => {
        topicStore.setReplyPanelQuotedMessage({
          messageId: `${turnKey}-agent`,
          author: agentName,
          text: message.text || fallbackText,
        });
      },
    [],
  );
  const sessionProject = appController.getProject(session.projectId);
  const workspace =
    appController.managerSession.workspace ??
    sessionProject?.findWorkspaceBySessionId(session.id) ??
    sessionProject?.baseWorkspace;
  const workspaceProject = workspace
    ? appController.getProject(workspace.projectId)
    : undefined;
  const managerProject = appController.managerSession.project ?? undefined;
  const project = workspaceProject ?? managerProject ?? sessionProject;
  const handleOpenMessageLink = useCallback(
    (href: string) => {
      if (!project || !workspace) return;
      openUrlInPreview({
        url: href,
        projectRef: project.ref,
        workspacePath: workspace.path,
      });
    },
    [project?.key, workspace?.path],
  );
  const chatMessageContextValue = useMemo<ChatMessageContextValue | null>(() => {
    if (!project || !workspace) return null;
    return {
      project,
      workspace,
      session,
      chatboxRef: { current: null },
      validatedFiles: new Set<string>(),
      validateFileReference: () => {},
      handleFileClick: (filePath: string, lineNum?: number, lineNumEnd?: number) => {
        appController.managerSession.workspace?.layout.openFileEditorTab(
          filePath,
          lineNum,
          lineNumEnd,
          { fileTreeVisible: false },
        );
      },
      managerMode: true,
      managerSession: appController.managerSession,
      telemetryPage: 'reply',
      openUrlPreview: openUrlInPreview,
    };
  }, [project, workspace, session]);

  const confirmedTextCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const turn of replyTurns) {
      const msg = turn.userMessage;
      if (!msg) continue;
      // Strip <Gateway> routing headers so the extracted text matches the
      // plain optimistic text used by topicStore.addOptimisticMessage.
      const strippedMsg = stripGatewayPrefix(msg);
      const text = strippedMsg.content
        .flatMap(b =>
          b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''),
        )
        .join('');
      counts.set(text, (counts.get(text) ?? 0) + 1);
    }
    return counts;
  }, [replyTurns]);

  useEffect(() => {
    if (optimisticKey) {
      topicStore.confirmOptimisticMessages(optimisticKey, confirmedTextCounts);
    }
  }, [optimisticKey, confirmedTextCounts]);

  // Read optimistic messages outside useMemo so MobX always tracks the
  // observable map access and triggers re-render when new messages are added.
  const allOptimistic = optimisticKey ? topicStore.getOptimisticMessages(optimisticKey) : [];

  const pendingOptimistic = useMemo(() => {
    if (!allOptimistic.length) return [];
    const consumed = new Map<string, number>();
    return allOptimistic.filter(om => {
      const available = confirmedTextCounts.get(om.text) ?? 0;
      const used = consumed.get(om.text) ?? 0;
      if (used < available) {
        consumed.set(om.text, used + 1);
        return false;
      }
      return true;
    });
  }, [allOptimistic, confirmedTextCounts]);

  let textLength = 0;
  for (const t of replyTurns) {
    const msgs = t.agentWorkingTree?.messages ?? [];
    for (const m of msgs) {
      if (m.type === 'view' && m.textType === 'text') {
        const text = normalizeAssistantViewText(m.text ?? '');
        if (text) textLength += text.length;
      }
    }
  }
  const scrollFingerprint = `${replyTurns.length}-${pendingOptimistic.length}-${textLength}`;

  useEffect(() => {
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
    return () => cancelAnimationFrame(raf1);
  }, [scrollFingerprint]);

  // Scroll to and highlight the focused reply item when requested by topic card.
  const focusKey = topicStore.replyPanelFocusKey;
  const focusVersion = topicStore.replyPanelFocusVersion;
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  // 放大状态优先受控于父级布局；未传入时回退本地占位状态。
  const [localEnlarged, setLocalEnlarged] = useState(false);
  const isEnlarged = isEnlargedProp ?? localEnlarged;
  const toggleEnlarge = onToggleEnlarge ?? (() => setLocalEnlarged(prev => !prev));
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!focusKey) return;
    let cancelled = false;
    const tryScroll = (attempt: number) => {
      if (cancelled) return;
      const container = scrollRef.current;
      const target = container?.querySelector<HTMLElement>(`[data-reply-key="${focusKey}"]`);
      if (target && container) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightKey(focusKey);
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = setTimeout(() => {
          setHighlightKey(null);
          highlightTimerRef.current = null;
        }, 1200);
        topicStore.clearReplyPanelFocus();
      } else if (attempt < 8) {
        setTimeout(() => tryScroll(attempt + 1), 60);
      }
    };
    tryScroll(0);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, focusVersion, scrollFingerprint]);
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const email = '';
  const displayName = email.includes('@') ? email.split('@')[0] : email || 'User';
  const initial = displayName.charAt(0).toUpperCase();

  const agentTurnCount = replyTurns.filter(t => getLatestVisibleReplyAgentText(t) !== null).length;
  const userTurnCount = replyTurns.filter(t => !!t.userMessage).length;
  const replyCount =
    isTopic || isParentMsgIdMode
      ? userTurnCount + agentTurnCount + pendingOptimistic.length
      : replyTurns.length;
  const countLabel = `${replyCount} ${replyCount === 1 ? t`reply` : t`replies`}`;

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    });
  };

  const handleSendMessage = async () => {
    const text = inputText.trim();
    if (!text || !quoted) return;

    if (isParentMsgIdMode && parentMsgId != null) {
      // parentMsgId mode: send via the main session with metadata.parentMsgId
      const replyQuoted = topicStore.replyPanelQuotedMessage;
      const msgBody = {
        content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
        mode: 'manager' as const,
        // Compatibility placeholder for UserMessageBody. Manager think level is ignored
        // by callers and normalized at the backend send boundary.
        thinkLevel: 0,
        ...(replyQuoted
          ? {
              reply_to: {
                message_id: replyQuoted.messageId,
                author: replyQuoted.author,
                text: replyQuoted.text,
              },
            }
          : {}),
      };
      const optimisticId = `optimistic-${Date.now()}-${Math.random()}`;
      topicStore.addOptimisticMessage(optimisticKey, { id: optimisticId, text });
      topicStore.clearReplyPanelQuotedMessage();
      setInputText('');
      scrollToBottom();

      if (onSend) {
        const data: ChatboxSendData = {
          message: msgBody,
          attachedImages: [] as AttachedImage[],
          metadata: {
            parentMsgId,
            ...(assistantMessageId != null ? { parentAssistantMsgId: assistantMessageId } : {}),
            ...(quoted?.kind === 'task' ? { parentMsgKind: 'task' as const } : {}),
            ...(quoted?.taskId ? { parentMsgTaskId: quoted.taskId } : {}),
          },
        };
        await onSend(data, 'keyboard');

        // First reply in this (non-task) thread: generate and persist a short
        // title for the Reply Thread header and the summary Recent Progress list.
        const isFirstReply =
          quoted?.kind !== 'task' &&
          userTurnCount === 0 &&
          threadTitleIdentity != null &&
          !topicStore.getThreadTitle(threadTitleIdentity) &&
          !topicStore.isThreadTitleGenerating(threadTitleIdentity);
        if (isFirstReply && threadTitleIdentity != null) {
          topicStore.setThreadTitleGenerating(threadTitleIdentity, true);
          try {
            const modelOptions = appController.user.getConfiguredModelOptions(
              session.chatboxData.agentModel,
            );
            const title = await ipcService.sessions.generateThreadTitle(
              session.id,
              parentMsgId,
              text,
              {
                ...(assistantMessageId != null
                  ? { parentAssistantMsgId: assistantMessageId }
                  : {}),
              },
              modelOptions,
            );
            topicStore.setThreadTitle(threadTitleIdentity, title ?? undefined);
          } catch (error) {
            appViewModel.showErrorToast(t`Failed to generate title`, error);
          } finally {
            topicStore.setThreadTitleGenerating(threadTitleIdentity, false);
          }
        }
      }
    } else if (isTopic && topicSession && topicSessionId) {
      // Legacy topic session mode
      const replyQuoted = topicStore.replyPanelQuotedMessage;
      const msgBody = {
        content: [{ type: 'paragraph' as const, content: [{ type: 'text' as const, text }] }],
        mode: 'manager' as const,
        // Compatibility placeholder for UserMessageBody. Manager think level is ignored
        // by callers and normalized at the backend send boundary.
        thinkLevel: 0,
        ...(replyQuoted
          ? {
              reply_to: {
                message_id: replyQuoted.messageId,
                author: replyQuoted.author,
                text: replyQuoted.text,
              },
            }
          : {}),
      };
      const optimisticId = `optimistic-${Date.now()}-${Math.random()}`;
      topicStore.addOptimisticMessage(topicSessionId, { id: optimisticId, text });
      topicStore.clearReplyPanelQuotedMessage();
      setInputText('');
      scrollToBottom();
      if (
        isSendingRef.current ||
        topicSession.status === 'running' ||
        topicSession.lastTurn?.wip === true
      ) {
        await topicSession.messageQueue.add(msgBody, []);
      } else {
        isSendingRef.current = true;
        await topicSession.sendMessage(msgBody, [], {
          source: 'keyboard',
          page: 'reply',
          alsoSendToChat: 0,
          isQuoteSend: replyQuoted ? 1 : 0,
        });
        isSendingRef.current = false;
      }
    } else if (onSend) {
      // Legacy inline reply mode
      const data: ChatboxSendData = {
        message: {
          content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
          mode: 'manager',
          // Compatibility placeholder for UserMessageBody. Manager think level is ignored
          // by callers and normalized at the backend send boundary.
          thinkLevel: 0,
          reply_to: {
            message_id: quoted.messageId,
            author: quoted.author,
            text: quoted.text,
          },
        },
        attachedImages: [] as AttachedImage[],
      };
      const ok = await onSend(data, 'keyboard');
      if (ok) setInputText('');
    }
  };

  if (!messageId) return null;
  if (!chatMessageContextValue) return null;

  const locateTarget = createManagerReplyLocateTarget({
    threadMessageId: messageId,
    feedAnchorMessageId: parentMsgId,
    parentMsgId,
    replyTurns,
    quotedAuthor: quoted?.author,
    quotedKind: quoted?.kind,
    assistantMessageId,
    surfaceMessageId: quoted?.surfaceMessageId,
  });

  return (
    <div data-reply-panel='true' className='flex h-full flex-col overflow-hidden'>
      <div className='flex h-11 items-center justify-between px-3 border-b border-black-clear-4-v2 shrink-0'>
        <p className='flex-1 min-w-0 text-[13px] font-semibold leading-[20px] text-black-clear-85-v2 truncate'>
          {threadTitleIdentity != null && topicStore.getThreadTitle(threadTitleIdentity)
            ? topicStore.getThreadTitle(threadTitleIdentity)
            : threadTitleIdentity != null && topicStore.isThreadTitleGenerating(threadTitleIdentity)
              ? t`Loading…`
              : t`New thread`}
        </p>
        <div className='flex items-center gap-1 shrink-0'>
          {quoted?.text && !isEnlarged && (
            <IconButton
              icon={<ExpandLargeWindowIcon size={14} />}
              size='sm'
              className='!size-6 rounded-[6px] data-[hover=true]:bg-black-clear-4-v2'
              tooltip={t`Open in conversation`}
              onClick={() => handleLocateInFeed(locateTarget)}
            />
          )}
          <IconButton
            icon={isEnlarged ? <SquareShrinkIcon size={14} /> : <SquareEnlargeIcon size={14} />}
            size='sm'
            className='!size-6 rounded-[6px] data-[hover=true]:bg-black-clear-4-v2'
            tooltip={isEnlarged ? t`Shrink` : t`Enlarge`}
            onClick={toggleEnlarge}
          />
          <IconButton
            icon={<ClosureIcon size={14} />}
            size='sm'
            className='!size-6 rounded-[6px] data-[hover=true]:bg-black-clear-4-v2'
            tooltip={t`Close`}
            onClick={() => topicStore.closeReplyPanel()}
          />
        </div>
      </div>
      <div ref={scrollRef} className='flex-1 overflow-y-auto overflow-x-hidden'>
        {quoted?.text && (
          <div className='px-4 py-3'>
            <div className='text-[13px] leading-[20px] text-black-clear-85-v2 prose prose-sm max-w-none'>
              <ErrorBoundary
                scope='reply-panel-quoted-markdown'
                fallback={
                  <p className='text-[13px] leading-[20px] text-black-clear-65-v2 whitespace-pre-wrap break-words'>
                    {quoted.text}
                  </p>
                }
              >
                <MemoizedMarkdown content={quoted.text} components={quotedMarkdownComponents} />
              </ErrorBoundary>
            </div>
          </div>
        )}
        <div className='flex items-center gap-3 px-4 py-2'>
          <span className='shrink-0 text-[12px] leading-[18px] text-black-clear-35-v2'>
            {countLabel}
          </span>
          <div className='flex-1 h-px bg-black-clear-6-v2' />
        </div>
        {replyTurns.length === 0 && pendingOptimistic.length === 0 ? (
          <div className='flex items-center justify-center py-8 text-[12px] text-black-clear-35-v2'>
            {isTopic && topicSession && (topicSession.loading || !topicSession.hasLoadedHistoryOnce)
              ? t`Loading…`
              : t`No replies yet`}
          </div>
        ) : (
          <div className='flex flex-col min-w-0 w-full'>
            {replyTurns.flatMap((turn, turnIndex) => {
              const items: React.ReactNode[] = [];
              const turnKey = String(turn.userMessageId ?? turn.statusMessageId);

              const dividerLabel = replyDividerLabels[turnIndex];
              if (dividerLabel) {
                items.push(
                  <ChatDateDivider key={`${turnKey}-divider`} label={dividerLabel} />,
                );
              }

              const msg = turn.userMessage;
              const hideUserMessage = !!msg && isNotificationMessage(msg);
              if (msg && !hideUserMessage) {
                const strippedMsg = stripGatewayPrefix(msg);
                const userText = strippedMsg.content
                  .flatMap(b =>
                    b.content
                      .filter(n => n.type === 'text')
                      .map(n => (n as { text?: string }).text ?? ''),
                  )
                  .join('');
                items.push(
                  <div
                    key={`${turnKey}-user`}
                    data-reply-key={`${turnKey}-user`}
                    className={`group relative flex flex-col items-end self-end mr-4 mb-2 max-w-[90%] min-w-0 rounded-[6px] transition-colors ${
                      highlightKey === `${turnKey}-user`
                        ? '[&_.user-message-bubble]:shadow-[0_0_0_8px_var(--color-black-clear-2-v2)]'
                        : ''
                    }`}
                  >
                    <div className='absolute -top-[18px] right-[0px] z-10 flex items-start opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto'>
                      <button
                        type='button'
                        onClick={() =>
                          topicStore.setReplyPanelQuotedMessage({
                            messageId: String(turn.userMessageId ?? turnKey),
                            author: displayName,
                            text: userText,
                          })
                        }
                        title={t`Discuss details in a new thread`}
                        className={NEW_THREAD_FLOATING_ACTION_CLASS_NAME}
                      >
                        <ChatInprogressLineIcon size={NEW_THREAD_FLOATING_ACTION_ICON_SIZE} />
                        <span className='whitespace-nowrap'>{t`New thread`}</span>
                      </button>
                    </div>
                    <ErrorBoundary
                      scope='reply-panel-user-bubble'
                      fallback={
                        <p className='text-[13px] leading-[20px] text-black-clear-85-v2 whitespace-pre-wrap break-words text-left'>
                          {userText}
                        </p>
                      }
                    >
                      <ReplyUserMessageBubble
                        msg={msg}
                        projectId={session.projectId}
                        displayName={displayName}
                        turnKey={turnKey}
                        onOpenMessageLink={handleOpenMessageLink}
                        onReplyToClick={
                          msg.reply_to?.message_id
                            ? () =>
                                handleLocateInFeed(
                                  createManagerReplyLocateTarget({
                                    threadMessageId: String(msg.reply_to!.message_id),
                                    parentMsgId: null,
                                    replyTurns: [],
                                  }),
                                )
                            : undefined
                        }
                      />
                    </ErrorBoundary>
                  </div>,
                );
              }

              let assistantText = '';
              const agentMsgs = turn.agentWorkingTree?.messages ?? [];
              for (let i = agentMsgs.length - 1; i >= 0; i--) {
                const m = agentMsgs[i];
                if (m.type === 'view' && m.textType === 'text') {
                  const text = normalizeAssistantViewText(m.text ?? '');
                  if (!text) continue;
                  assistantText = text;
                  break;
                }
              }

              const taskCardItems = (() => {
                const artifacts = collectTaskCardArtifacts(agentMsgs, {
                  resolveTaskSnapshot: resolveManagerTaskSnapshot,
                  viewScope: 'main',
                }).map(a => ({ task: a.taskSnapshot, kind: a.kind }));
                const notificationTask = buildTaskCardItemFromNotification({
                  userMessage: turn.userMessage,
                  enabled: session.isLongRunContext || (turn.agentMode as string) === 'longrun',
                  resolveTaskSnapshot: resolveManagerTaskSnapshot,
                });
                if (
                  notificationTask &&
                  !artifacts.some(a => a.task.taskId === notificationTask.task.taskId)
                ) {
                  artifacts.push(notificationTask);
                }
                return artifacts;
              })();
              const isLatestReplyTurn = turn === replyTurns[replyTurns.length - 1];
              const shouldShowNextActions =
                isLatestReplyTurn &&
                pendingOptimistic.length === 0 &&
                turn.turnResult?.statusCode === 'success';
              const nextActionItems = shouldShowNextActions
                ? buildNextActionItems(turn.nextActions ?? [], {
                    managerMode: true,
                    plannerEnabled: appController.isPlannerEnabled,
                  })
                : [];

              if ((isTopic || isParentMsgIdMode) && (assistantText || turn.wip)) {
                const agentName = resolveReplyThreadAgentName(
                  turn,
                  session.name,
                  channelTargetName,
                );
                items.push(
                  <div
                    key={`${turnKey}-agent`}
                    data-reply-key={`${turnKey}-agent`}
                    className={`group group/assistant relative flex flex-col gap-[6px] py-3 mx-4 mt-4 mb-2 min-w-0 rounded-[6px] [&_[data-assistant-message-id]>div:before]:transition-colors ${
                      highlightKey === `${turnKey}-agent`
                        ? '[&_[data-assistant-message-id]>div:before]:border-black-clear-2-v2 [&_[data-assistant-message-id]>div:before]:bg-black-clear-2-v2'
                        : ''
                    }`}
                  >
                    <div className='flex items-center gap-2'>
                      <AssistantAvatar
                        name={agentName}
                        avatarColor={managerAvatarColor}
                        customAvatar={managerCustomAvatar}
                        channelIcon={channelIcon}
                        size={24}
                        showName={false}
                        useWebp
                      />
                      <span className='text-[13px] font-semibold leading-[20px] text-black-clear-85-v2'>
                        {agentName}
                      </span>
                    </div>
                    <ChatTurnItemProvider turn={turn}>
                      <ChatMessageProvider value={chatMessageContextValue}>
                        <AgentWorkingTreeProvider
                          scene={AGENT_WORKING_TREE_SCENES.CHAT_FLOW}
                          tree={turn.agentWorkingTree}
                        >
                          <ErrorBoundary
                            scope='reply-panel-agent-turn'
                            fallback={
                              <p className='text-[13px] leading-[20px] text-black-clear-65-v2 whitespace-pre-wrap break-words'>
                                {assistantText}
                              </p>
                            }
                          >
                            <AgentProcessSection
                              tree={turn.agentWorkingTree}
                              status={
                                turn.wip
                                  ? 'running'
                                  : turn.turnResult?.statusCode === 'success'
                                    ? 'success'
                                    : turn.turnResult?.statusCode === 'pending'
                                      ? 'pending'
                                      : turn.turnResult?.statusCode === 'stop' ||
                                          turn.turnResult?.statusCode === 'interrupt'
                                        ? 'stopped'
                                        : 'error'
                              }
                              startTimestamp={turn.userMessageTimestamp}
                              turnEndTimestamp={turn.assistantTimestamp}
                              onReply={handleReplyToAgentMessage(turnKey, agentName, assistantText)}
                            />
                          </ErrorBoundary>
                        </AgentWorkingTreeProvider>
                      </ChatMessageProvider>
                    </ChatTurnItemProvider>
                    {replySession &&
                      workspace?.findSessionById(replySession.id) &&
                      turn.statusMessageId && (
                      <AssistantMessageOperationsBar
                        testIdPrefix={`assistant-reply-operations-${sessionKey({
                          source: project?.sourceKind ?? workspace.runtime.source,
                          projectId: project?.id ?? workspace.projectId,
                          sessionId: replySession.id,
                        })}-${turn.statusMessageId}`}
                        sessionId={replySession.id}
                        messageId={turn.statusMessageId}
                        workspace={workspace}
                        turn={turn}
                        isLastTurn={isLatestReplyTurn}
                        options={{
                          feedbackSource: 'manager',
                          disableFork: true,
                          hideCredits: true,
                          hideHandoff: true,
                        }}
                      />
                    )}
                    {taskCardItems.length > 0 && (
                      <div className='mt-1'>
                        <TaskGroupCard items={taskCardItems} fromReplyThread logDisplay={false} />
                      </div>
                    )}
                    {nextActionItems.length > 0 && (
                      <div className='flex flex-col items-start gap-2 pt-2 mt-1 border-t border-black-clear-10-v2'>
                        {nextActionItems.map((item, index) => {
                          const label =
                            item.type === 'prompt'
                              ? item.prompt
                              : item.type === 'skill'
                                ? t`Use skill ${item.data.skill_name}`
                                : item.type === 'task_changes'
                                  ? t`view all changes`
                                  : t`Code review`;
                          return (
                            <button
                              key={index}
                              type='button'
                              disabled={item.type !== 'prompt'}
                              onClick={() => {
                                if (item.type === 'prompt') onNextActionSend?.(item);
                              }}
                              className='flex items-center gap-[10px] px-[10px] py-1 bg-background-feed-AI-background-v2 border-[0.5px] border-border-clear-10-6-v2 rounded-[6px] text-[13px] leading-5 text-black-clear-85-v2 hover:bg-background-feed-AI-background-hover-v2 disabled:hover:bg-background-feed-AI-background-v2 disabled:cursor-default transition-colors cursor-pointer'
                            >
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>,
                );
              } else if (
                (isTopic || isParentMsgIdMode) &&
                (taskCardItems.length > 0 || nextActionItems.length > 0)
              ) {
                const agentName = resolveReplyThreadAgentName(
                  turn,
                  session.name,
                  channelTargetName,
                );
                items.push(
                  <div
                    key={`${turnKey}-agent`}
                    data-reply-key={`${turnKey}-agent`}
                    className={`flex flex-col gap-[6px] px-4 py-3 mx-4 mt-4 mb-2 min-w-0 rounded-[6px] ${
                      highlightKey === `${turnKey}-agent` ? 'bg-black-clear-2-v2 rounded-[8px]' : ''
                    }`}
                  >
                    <div className='flex items-center gap-2'>
                      <AssistantAvatar
                        name={agentName}
                        avatarColor={managerAvatarColor}
                        customAvatar={managerCustomAvatar}
                        channelIcon={channelIcon}
                        size={24}
                        showName={false}
                        useWebp
                      />
                      <span className='text-[13px] font-semibold leading-[20px] text-black-clear-85-v2'>
                        {agentName}
                      </span>
                    </div>
                    {taskCardItems.length > 0 && (
                      <TaskGroupCard items={taskCardItems} fromReplyThread logDisplay={false} />
                    )}
                    {nextActionItems.length > 0 && (
                      <div className='flex flex-col items-start gap-2 pt-2 mt-1 border-t border-black-clear-10-v2'>
                        {nextActionItems.map((item, index) => {
                          const label =
                            item.type === 'prompt'
                              ? item.prompt
                              : item.type === 'skill'
                                ? t`Use skill ${item.data.skill_name}`
                                : item.type === 'task_changes'
                                  ? t`view all changes`
                                  : t`Code review`;
                          return (
                            <button
                              key={index}
                              type='button'
                              disabled={item.type !== 'prompt'}
                              onClick={() => {
                                if (item.type === 'prompt') onNextActionSend?.(item);
                              }}
                              className='flex items-center gap-[10px] px-[10px] py-1 bg-background-feed-AI-background-v2 border-[0.5px] border-border-clear-10-6-v2 rounded-[6px] text-[13px] leading-5 text-black-clear-85-v2 hover:bg-background-feed-AI-background-hover-v2 disabled:hover:bg-background-feed-AI-background-v2 disabled:cursor-default transition-colors cursor-pointer'
                            >
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>,
                );
              }

              return items;
            })}
            {pendingOptimistic.map(om => (
              <div
                key={om.id}
                className='flex flex-col gap-[2px] px-[8px] py-[6px] ml-auto mr-3 mb-2 rounded-tl-[6px] rounded-bl-[6px] rounded-br-[6px] bg-background-feed-user-background-v2 border-[0.5px] border-border-clear-15-10-v2 drop-shadow-[0px_2px_2px_rgba(0,0,0,0.04)] w-fit max-w-[80%]'
              >
                <p className='text-[13px] leading-[20px] text-black-clear-85-v2 whitespace-pre-wrap break-words text-left'>
                  {om.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
      {chatbox ? (
        <div className='shrink-0 px-4 py-3 pb-4'>
          {chatbox}
        </div>
      ) : (
        (onSend || (isTopic && topicSession)) && (
          <div className='shrink-0 px-4 py-3 pb-4'>
            <div className='flex items-end gap-2 rounded-lg bg-black-clear-4-v2 px-3 py-2'>
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                rows={1}
                placeholder={t`Reply…`}
                className='flex-1 resize-none bg-transparent text-[13px] leading-[20px] text-black-clear-85-v2 placeholder:text-black-clear-35-v2 outline-none max-h-[120px] overflow-y-auto'
                style={{ scrollbarWidth: 'none' }}
              />
              <button
                type='button'
                disabled={!inputText.trim()}
                onClick={() => void handleSendMessage()}
                className='flex items-center justify-center w-6 h-6 rounded text-blue-500 hover:text-blue-600 disabled:text-black-clear-25-v2 shrink-0 cursor-pointer disabled:cursor-default'
              >
                <SendIcon size={14} />
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
});
