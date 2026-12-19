import { t } from '@lingui/core/macro';
import type { ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import { Button } from '@verdent/design';
import { BackIcon } from '@verdent/design/icons';
import type { QueuedMessage } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appViewModel } from '@/components/AppViewModel';
import { Chatbox, type ChatboxProps } from '@/components/Chatbox';
import { useQueueSteerTelemetry } from '@/components/Chatbox/MessageQueue/logQueueSteer';
import { MessageQueuePanel } from '@/components/Chatbox/MessageQueue/MessageQueuePanel';
import type { MessageFeedLocateRequest } from '@/components/ChatMessage/components/MessageList';
import { InlineMessageQueue } from '@/components/ChatMessage/components/MessageList/InlineMessageQueue';
import { MessageList } from '@/components/ChatMessage/containers';
import type {
  ChatMessageContextValue,
  FileToolActions,
  TelemetryPage,
} from '@/components/ChatMessage/context/ChatMessageContext';
import { ChatMessageProvider } from '@/components/ChatMessage/providers/ChatMessageProvider';
import { ComposioDailyLimitBanner } from '@/components/ComposioDailyLimitBanner/ComposioDailyLimitBanner';
import {
  FeedConversationSearchBar,
  type FeedSearchOccurrenceContext,
  useFeedConversationSearch,
} from '@/components/ConversationSearch';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { NextPromptPluginAuthorizationBanner } from '@/components/NextPromptPluginAuthorization/NextPromptPluginAuthorizationBanner';
import { NewTaskConversationQuickActions } from '@/components/QuickActions/NewTaskQuickActions';
import type { InitialNavigationIntent, ViewportPublicState } from '@/components/VirtualScroll';
import { appController } from '@/models/AppController';
import { MessageQueueModel } from '@/models/MessageQueueModel';
import { getVisibleQueueMessages } from '@/models/messageQueueVisibility';
import type { ProjectModel } from '@/models/ProjectModel';
import { sessionKey } from '@/models/projectSource';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { isLongRunManagedChildSession } from '@/models/workspaceSessionHierarchy';
import { LogEntry } from '@/services/LogEntry';
import { telemetryService } from '@/services/TelemetryService';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';
import type { ChatboxController } from './Chatbox/ChatboxController';

const QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS = 120;
const INTERACTIVE_FEED_TARGET_SELECTOR =
  'button, a[href], input, textarea, select, summary, [role="button"], [role="link"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
const READ_ONLY_FEED_INTERACTION_SELECTOR = '[data-readonly-feed-interaction="allow"]';

function isInteractiveFeedTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE_FEED_TARGET_SELECTOR) !== null;
}

function isAllowedReadOnlyFeedInteraction(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(READ_ONLY_FEED_INTERACTION_SELECTOR) !== null;
}

function formatDeckSessionId(sessionId: string): string {
  return sessionId.startsWith('session_') ? sessionId : `session_${sessionId}`;
}

function truncateQueueRenderMessagePreview(message: string): string {
  if (message.length <= QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS) return message;
  return `${message.slice(0, QUEUE_RENDER_MESSAGE_PREVIEW_MAX_CHARS)}...`;
}

function isGatewayQueueMessage(message: QueuedMessage): boolean {
  return (
    message.runtimePayload?.type === 'gateway' ||
    Boolean(message.metadata?.channel_chat_id) ||
    Boolean(message.metadata?.gateway?.conversationId)
  );
}

function describeQueueMessageForRenderLog(message: QueuedMessage) {
  const messageText = messageSerializer.userMessageToText(stripGatewayPrefix(message.message));
  return {
    messageId: message.id,
    status: message.status,
    manager: message.manager === true,
    urgent: message.urgent === true,
    imageCount: message.images.length,
    messageLength: messageText.length,
    messagePreview: truncateQueueRenderMessagePreview(messageText),
    metadata: {
      queueMessageId: message.metadata?.queueMessageId,
      channelChatId: message.metadata?.channel_chat_id,
      gatewayConversationId: message.metadata?.gateway?.conversationId,
      parentMsgId: message.metadata?.parentMsgId,
      showInMainFeed: message.metadata?.showInMainFeed,
    },
    runtimePayload: message.runtimePayload
      ? {
          type: message.runtimePayload.type,
          channelType: message.runtimePayload.channelType,
          conversationId: message.runtimePayload.conversationId,
          originalMessageId: message.runtimePayload.originalMessageId,
          targetId: message.runtimePayload.targetId,
          threadId: message.runtimePayload.threadId,
          originatingChannel: message.runtimePayload.originatingChannel,
          originatingTarget: message.runtimePayload.originatingTarget,
        }
      : { type: 'ui' },
  };
}

function buildQueueRenderTelemetryExt({
  sessionId,
  selectedChannel,
  rawQueue,
  visibleQueue,
  visibleTurnQueueMessageIds,
  managerMode,
  gatewayChannelId,
}: {
  sessionId: string;
  selectedChannel: ReturnType<typeof describeSelectedGatewayChannelForLog>;
  rawQueue: ReturnType<typeof describeQueueMessageForRenderLog>[];
  visibleQueue: ReturnType<typeof describeQueueMessageForRenderLog>[];
  visibleTurnQueueMessageIds: string[];
  managerMode: boolean;
  gatewayChannelId?: string | null;
}) {
  return {
    session_id: sessionId,
    deck_session_id: formatDeckSessionId(sessionId),
    manager_mode: managerMode,
    gateway_channel_id: gatewayChannelId ?? null,
    selected_channel: selectedChannel,
    raw_queue_count: rawQueue.length,
    visible_queue_count: visibleQueue.length,
    raw_queue: rawQueue,
    visible_queue: visibleQueue,
    visible_turn_queue_message_ids: visibleTurnQueueMessageIds,
  };
}

function describeSelectedGatewayChannelForLog(
  selectedChannel:
    | {
        channelId: string;
        conversationId: string;
        channelType: string;
        target?: string | null;
      }
    | null
    | undefined,
) {
  return selectedChannel
    ? {
        channelId: selectedChannel.channelId,
        conversationId: selectedChannel.conversationId,
        channelType: selectedChannel.channelType,
        target: selectedChannel.target,
      }
    : null;
}

interface SessionConversationSurfaceProps {
  session: SessionModel;
  project: ProjectModel;
  workspace: WorkspaceModel;
  chatboxRef: React.RefObject<ChatboxController | null>;
  onChatboxControllerChange?: (controller: ChatboxController | null) => void;
  onSend: (data: ChatboxSendData, source: ChatboxSendSource) => Promise<boolean>;
  onBeforeSend?: (
    data: ChatboxSendData,
    source: ChatboxSendSource,
  ) => Promise<'continue' | 'blocked'> | 'continue' | 'blocked';
  onStop?: () => void;
  btnType: 'send' | 'stop' | 'loading';
  chatboxData: SessionModel['chatboxData'];
  cacheKey: string;
  placeholder?: string;
  managerMode?: boolean;
  onSkillsClick?: () => void;
  managerSession?: ChatMessageContextValue['managerSession'];
  sessionRoleName?: string;
  sessionAvatarColor?: string;
  sessionCustomAvatar?: string;
  messageProject?: ProjectModel;
  messageWorkspace?: WorkspaceModel;
  header?: React.ReactNode;
  footerContentBeforeChatbox?: React.ReactNode;
  footerContentAfterChatbox?: React.ReactNode;
  hideChatQuickActions?: boolean;
  editorTopContent?: React.ReactNode;
  messageListTrailingContent?: React.ReactNode;
  messageListTrailingContentKey?: string | null;
  managerFeedLocateRequest?: MessageFeedLocateRequest;
  managerInitialNavigation?: InitialNavigationIntent;
  onLocateFeedSearchOccurrence?: (
    context: FeedSearchOccurrenceContext,
  ) => void | Promise<void | { status: 'completed' | 'failed' }>;
  className?: string;
  bodyClassName?: string;
  footerClassName?: string;
  hideChatbox?: boolean;
  /** Prevent actions inside the feed while keeping its content scrollable and readable. */
  readOnlyFeed?: boolean;
  /** Content to render in place of the Chatbox footer (used when hideChatbox is true) */
  chatboxReplacement?: React.ReactNode;
  chatboxAppearance?: ChatboxProps['appearance'];
  chatboxClassNames?: ChatboxProps['classNames'];
  scrollerId: string;
  managerScrollToBottomRequestKey?: number;
  onScrollToBottomIntent?: () => void;
  onManagerRollbackHistoryReset?: ChatMessageContextValue['onManagerRollbackHistoryReset'];
  leadingMessageListContent?: React.ReactNode;
  /** Custom actions for FileToolBase (file_edit / file_write / apply_patch cards) */
  fileToolActions?: FileToolActions;
  /** Telemetry page identifier for distinguishing UI surfaces */
  telemetryPage?: TelemetryPage;
}

export const SessionConversationSurface = observer(function SessionConversationSurface({
  session,
  project,
  workspace,
  chatboxRef,
  onChatboxControllerChange,
  onSend,
  onBeforeSend,
  onStop,
  btnType,
  chatboxData,
  cacheKey,
  placeholder,
  managerMode = false,
  onSkillsClick,
  managerSession,
  messageProject,
  messageWorkspace,
  header,
  footerContentBeforeChatbox,
  footerContentAfterChatbox,
  hideChatQuickActions = false,
  editorTopContent,
  messageListTrailingContent,
  messageListTrailingContentKey = null,
  managerFeedLocateRequest,
  managerInitialNavigation,
  onLocateFeedSearchOccurrence,
  className,
  bodyClassName,
  footerClassName,
  hideChatbox = false,
  readOnlyFeed = false,
  chatboxReplacement,
  chatboxAppearance,
  chatboxClassNames,
  scrollerId,
  managerScrollToBottomRequestKey,
  onScrollToBottomIntent,
  onManagerRollbackHistoryReset,
  leadingMessageListContent,
  fileToolActions,
  telemetryPage = 'chat',
  sessionRoleName,
  sessionAvatarColor,
  sessionCustomAvatar,
}: SessionConversationSurfaceProps) {
  const conversationTestIdScope = sessionKey({
    source: project.sourceKind,
    projectId: project.id,
    sessionId: session.id,
  });
  const [chatboxController, setChatboxController] = useState<ChatboxController | null>(
    () => chatboxRef.current,
  );
  const handleChatboxControllerChange = useCallback(
    (controller: ChatboxController | null) => {
      setChatboxController(controller);
      onChatboxControllerChange?.(controller);
    },
    [onChatboxControllerChange],
  );
  const validatedFiles = useMemo(() => new Set<string>(), []);
  const validateFileReference = useCallback(() => {}, []);
  const effectiveMessageProject = messageProject ?? project;
  const effectiveMessageWorkspace = messageWorkspace ?? workspace;
  const modeLocked =
    session.isLongRunContext ||
    isLongRunManagedChildSession(session, sessionId => project.findSessionById(sessionId));
  const composerSessionId = String(session.id);
  const quickActionTodos =
    session.status === 'running' || session.activeTurn?.wip
      ? (session.activeTurn?.agentWorkingTree.todos ?? [])
      : [];

  useEffect(() => {
    if (modeLocked) {
      chatboxData.setMode('longrun');
      return;
    }
    // Fall through when the lock releases so the surface does not stay stuck
    // in 'longrun'. Mirrors the behavior of ChatPane's lock effect, including
    // `session.id` so the effect re-fires when the surface is recycled for a
    // different session that happens to share the same modeLocked + agentMode.
    const agentMode = session.lastTurn?.agentMode;
    chatboxData.setMode(
      agentMode === 'plan' ? 'plan' : 'normal',
      agentMode === 'plan'
        ? (chatboxData.planModeSource ?? session.activePlanModeSource)
        : undefined,
    );
  }, [
    chatboxData,
    modeLocked,
    session.activePlanModeSource,
    session.id,
    session.lastTurn?.agentMode,
  ]);
  const handleFileClick = useCallback(
    (filePath: string, lineNum?: number, lineNumEnd?: number) => {
      effectiveMessageWorkspace.layout.openFileEditorTab(filePath, lineNum, lineNumEnd, {
        fileTreeVisible: false,
      });
    },
    [effectiveMessageWorkspace],
  );
  const handleOpenMessageLink = useCallback(
    (href: string) =>
      openUrlInPreview({
        url: href,
        projectRef: effectiveMessageProject.ref,
        workspacePath: effectiveMessageWorkspace.path,
      }),
    [effectiveMessageProject.key, effectiveMessageWorkspace.path],
  );

  const chatMessageContextValue = useMemo<ChatMessageContextValue>(
    () => ({
      project: effectiveMessageProject,
      workspace: effectiveMessageWorkspace,
      session,
      chatboxRef,
      validatedFiles,
      validateFileReference,
      handleFileClick,
      openUrlPreview: openUrlInPreview,
      managerMode,
      managerSession,
      sessionRoleName,
      sessionAvatarColor,
      sessionCustomAvatar,
      fileToolActions,
      telemetryPage,
      onManagerRollbackHistoryReset,
    }),
    [
      chatboxRef,
      effectiveMessageProject,
      effectiveMessageWorkspace,
      handleFileClick,
      managerMode,
      managerSession,
      sessionRoleName,
      sessionAvatarColor,
      sessionCustomAvatar,
      session,
      validatedFiles,
      validateFileReference,
      fileToolActions,
      telemetryPage,
      onManagerRollbackHistoryReset,
    ],
  );

  const handleCancelQueueEdit = useCallback(async () => {
    const editingMessageId = chatboxRef.current?.editingQueueMessageId;
    if (editingMessageId) {
      await session.messageQueue.clearEditing(editingMessageId);
    }
    if (chatboxRef.current) {
      chatboxRef.current.editingQueueMessageId = null;
      chatboxRef.current.editor?.commands.clearContent();
      chatboxRef.current.editorController.imageAttachmentController.clearImages();
    }
  }, [chatboxRef, session.messageQueue]);

  const handleQueueEdit = useCallback(
    async (item: QueuedMessage) => {
      if (!chatboxRef.current) return;
      const currentEditingId = chatboxRef.current.editingQueueMessageId;
      if (currentEditingId && currentEditingId !== item.id) {
        await handleCancelQueueEdit();
      }
      const attachedImages = MessageQueueModel.convertToAttachedImages(item.images, item.id);
      chatboxRef.current.restoreUserMessage(stripGatewayPrefix(item.message), attachedImages);
      chatboxRef.current.editingQueueMessageId = item.id;
      chatboxRef.current.editor?.commands.focus('end');
      session.messageQueue.setEditing(item.id);
    },
    [chatboxRef, handleCancelQueueEdit, session.messageQueue],
  );

  const handleQueueDelete = useCallback(
    (id: string) => {
      if (chatboxRef.current?.editingQueueMessageId === id) {
        chatboxRef.current.editingQueueMessageId = null;
      }
      session.messageQueue.remove(id);
    },
    [chatboxRef, session.messageQueue],
  );

  const handleQueueRollback = useCallback(
    async (id: string) => {
      if (!chatboxRef.current) return;
      const messages = session.messageQueue.messages;
      const index = messages.findIndex(m => m.id === id);
      if (index === -1) return;

      const item = messages[index];
      // Restore clicked message content to chatbox
      const attachedImages = MessageQueueModel.convertToAttachedImages(item.images, item.id);
      chatboxRef.current.restoreUserMessage(stripGatewayPrefix(item.message), attachedImages);
      chatboxRef.current.editor?.commands.focus('end');

      // Remove the clicked message and all messages after it
      const idsToRemove = messages.slice(index).map(m => m.id);
      for (const removeId of idsToRemove) {
        session.messageQueue.remove(removeId);
      }
    },
    [chatboxRef, session.messageQueue],
  );

  const handleQueueReorder = useCallback(
    (messageId: string, newIndex: number) => {
      session.messageQueue.reorder(messageId, newIndex);
    },
    [session.messageQueue],
  );

  const handleQueueResume = useCallback(() => {
    void session.messageQueue.resume();
  }, [session.messageQueue]);

  const canQueueItemSteer = useCallback(
    (messageId: string) => {
      return session.canSteerQueuedMessage(messageId, {
        projectType: project.type,
        hasPermissionPending:
          !!session.lastTurn?.permissionPendings &&
          Object.keys(session.lastTurn.permissionPendings).length > 0,
      });
    },
    [project.type, session],
  );

  const logQueueSteerClick = useQueueSteerTelemetry({
    session,
    project,
    workspace,
    page: telemetryPage,
    canSteer: canQueueItemSteer,
  });

  const [isScrolledToBottom, setIsScrolledToBottom] = useState(true);
  const [managerViewportState, setManagerViewportState] = useState<ViewportPublicState | null>(null);

  useEffect(() => {
    const element = document.getElementById(scrollerId);
    if (!element) return;

    const updateIsScrolledToBottom = () => {
      setIsScrolledToBottom(element.scrollHeight - element.scrollTop - element.clientHeight <= 2);
    };

    updateIsScrolledToBottom();
    element.addEventListener('scroll', updateIsScrolledToBottom, { passive: true });

    const resizeObserver = new ResizeObserver(updateIsScrolledToBottom);
    resizeObserver.observe(element);

    return () => {
      element.removeEventListener('scroll', updateIsScrolledToBottom);
      resizeObserver.disconnect();
    };
  }, [scrollerId]);

  const showScrollToBottom = managerMode
    ? managerViewportState?.canScrollToBottom === true
    : !!session.scrollController.isNodeLocked(scrollerId) && !isScrolledToBottom;

  const scrollToBottom = useCallback(() => {
    if (onScrollToBottomIntent) {
      onScrollToBottomIntent();
      return;
    }

    const element = document.getElementById(scrollerId);
    if (!element) return;
    const startTop = element.scrollTop;
    const startTime = performance.now();
    const duration = 600;

    const step = (now: number) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      const targetTop = Math.max(element.scrollHeight - element.clientHeight, 0);

      session.scrollController.releaseNodeScrollTop(scrollerId);
      session.scrollController.resetScrollCooldown();
      element.scrollTop = startTop + (targetTop - startTop) * easedProgress;

      if (progress < 1) {
        requestAnimationFrame(step);
        return;
      }

      session.scrollController.releaseNodeScrollTop(scrollerId);
      session.scrollController.resetScrollCooldown();
      element.scrollTop = element.scrollHeight;
    };

    requestAnimationFrame(step);
  }, [onScrollToBottomIntent, session, scrollerId]);

  const handleQueueSendNow = useCallback(
    (messageId: string) => {
      if (session.status === 'running') return;
      void session
        .sendQueuedMessage(messageId)
        .then(() => scrollToBottom())
        .catch(error => {
          appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        });
    },
    [scrollToBottom, session],
  );

  const handleQueueSteer = useCallback(
    (messageId: string) => {
      logQueueSteerClick(messageId);
      void session
        .steerQueuedMessage(messageId, {
          projectType: project.type,
          hasPermissionPending:
            !!session.lastTurn?.permissionPendings &&
            Object.keys(session.lastTurn.permissionPendings).length > 0,
        })
        .then(result => {
          if (result === 'sent') scrollToBottom();
        })
        .catch(error => {
          appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        });
    },
    [logQueueSteerClick, project.type, scrollToBottom, session],
  );

  // Manager channel 视图共享同一个 manager session queue，展示时必须跟随当前选中的 channel。
  const visibleQueueDedupTurns =
    managerMode && managerSession ? managerSession.currentViewChatTurns : session.chatTurns;
  const userVisibleQueueMessages = useMemo(
    () =>
      getVisibleQueueMessages(session.messageQueue.messages, {
        managerMode,
        selectedGatewayChannel: managerSession?.selectedGatewayChannel,
        visibleTurns: visibleQueueDedupTurns,
      }),
    [
      session.messageQueue.messages,
      managerMode,
      managerSession?.selectedGatewayChannel,
      visibleQueueDedupTurns,
    ],
  );
  const queueRenderLogSignature = useMemo(
    () =>
      JSON.stringify({
        sessionId: session.id,
        managerMode,
        gatewayChannelId: session.gatewayChannelId ?? null,
        selectedChannelId: managerSession?.selectedGatewayChannel?.channelId ?? null,
        raw: session.messageQueue.messages.map(message => [message.id, message.status]),
        visible: userVisibleQueueMessages.map(message => [message.id, message.status]),
        turnQueueMessageIds: visibleQueueDedupTurns
          .map(turn => turn.metadata?.queueMessageId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0),
      }),
    [
      session.id,
      session.messageQueue.messages,
      userVisibleQueueMessages,
      managerMode,
      session.gatewayChannelId,
      managerSession?.selectedGatewayChannel?.channelId,
      visibleQueueDedupTurns,
    ],
  );
  const lastQueueRenderLogSignature = useRef<string | null>(null);
  const hadQueueAtLastRenderLog = useRef(false);

  useEffect(() => {
    const hasGatewayQueueContext =
      managerMode ||
      Boolean(session.gatewayChannelId) ||
      Boolean(managerSession?.selectedGatewayChannel) ||
      session.messageQueue.messages.some(isGatewayQueueMessage);
    if (!hasGatewayQueueContext) return;
    const hasQueue = session.messageQueue.messages.length > 0;
    if (!hasQueue && !hadQueueAtLastRenderLog.current) return;
    if (lastQueueRenderLogSignature.current === queueRenderLogSignature) return;

    lastQueueRenderLogSignature.current = queueRenderLogSignature;
    hadQueueAtLastRenderLog.current = hasQueue;

    const selectedChannel = describeSelectedGatewayChannelForLog(
      managerSession?.selectedGatewayChannel,
    );
    const rawQueue = session.messageQueue.messages.map(describeQueueMessageForRenderLog);
    const visibleQueue = userVisibleQueueMessages.map(describeQueueMessageForRenderLog);
    const visibleTurnQueueMessageIds = visibleQueueDedupTurns
      .map(turn => turn.metadata?.queueMessageId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    const telemetryExt = buildQueueRenderTelemetryExt({
      sessionId: session.id,
      selectedChannel,
      rawQueue,
      visibleQueue,
      visibleTurnQueueMessageIds,
      managerMode,
      gatewayChannelId: session.gatewayChannelId,
    });

    try {
      telemetryService.log(LogEntry.chatbox, {
        from: 'manager',
        page: telemetryPage,
        type: 'display',
        target: 'im_queue_render_snapshot',
        ext: telemetryExt,
      });
    } catch (error) {
      console.warn('[Telemetry] IM queue render snapshot log failed:', error);
    }
  }, [
    managerMode,
    managerSession?.selectedGatewayChannel,
    queueRenderLogSignature,
    session.gatewayChannelId,
    session.id,
    session.messageQueue.messages,
    telemetryPage,
    userVisibleQueueMessages,
    visibleQueueDedupTurns,
  ]);
  const managerQueueScrollKey = managerMode
    ? `${userVisibleQueueMessages.length}:${userVisibleQueueMessages.map(message => message.id).join(',')}`
    : '';
  const effectiveManagerForceScrollToBottomRequestKey = managerMode
    ? managerScrollToBottomRequestKey
    : undefined;
  const effectiveManagerStickToBottomIfPinnedRequestKey = managerMode
    ? `${messageListTrailingContentKey ?? ''}:${managerQueueScrollKey}`
    : undefined;
  const feedSearchScope = useMemo(
    () =>
      managerMode && !managerSession?.selectedGatewayChannel
        ? { type: 'manager-main' as const, managerSessionId: session.id }
        : null,
    [managerMode, managerSession?.selectedGatewayChannel, session.id],
  );
  const feedSearch = useFeedConversationSearch({
    session,
    scope: feedSearchScope,
    telemetryPage,
    locateOccurrence: onLocateFeedSearchOccurrence,
  });
  const handleSurfaceFocus = useCallback(() => {
    if (!feedSearchScope) return;
    appController.shortcut.addContext('chatPanelFocused');
  }, [feedSearchScope]);
  const handleSurfaceBlur = useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (!feedSearchScope) return;
      const nextTarget = event.relatedTarget;
      if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) return;
      appController.shortcut.removeContext('chatPanelFocused');
    },
    [feedSearchScope],
  );

  useEffect(() => {
    if (feedSearchScope) return;
    appController.shortcut.removeContext('chatPanelFocused');
  }, [feedSearchScope]);

  const handleFeedClickCapture = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!readOnlyFeed || isAllowedReadOnlyFeedInteraction(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    },
    [readOnlyFeed],
  );

  const handleFeedPointerDownCapture = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (
        !readOnlyFeed ||
        !isInteractiveFeedTarget(event.target) ||
        isAllowedReadOnlyFeedInteraction(event.target)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
    },
    [readOnlyFeed],
  );

  const handleFeedKeyDownCapture = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        !readOnlyFeed ||
        !isInteractiveFeedTarget(event.target) ||
        isAllowedReadOnlyFeedInteraction(event.target) ||
        (event.key !== 'Enter' && event.key !== ' ')
      )
        return;
      event.preventDefault();
      event.stopPropagation();
    },
    [readOnlyFeed],
  );

  return (
    <div
      className={className ? `min-w-0 ${className}` : 'min-w-0'}
      tabIndex={-1}
      onFocus={handleSurfaceFocus}
      onBlur={handleSurfaceBlur}
    >
      {header}
      <div
        className={bodyClassName}
        onClickCapture={readOnlyFeed ? handleFeedClickCapture : undefined}
        onAuxClickCapture={readOnlyFeed ? handleFeedClickCapture : undefined}
        onPointerDownCapture={readOnlyFeed ? handleFeedPointerDownCapture : undefined}
        onKeyDownCapture={readOnlyFeed ? handleFeedKeyDownCapture : undefined}
        onKeyUpCapture={readOnlyFeed ? handleFeedKeyDownCapture : undefined}
      >
        <ChatMessageProvider key={session.id} value={chatMessageContextValue}>
          <MessageList
            scrollerId={scrollerId}
            managerFeedLocateRequest={managerFeedLocateRequest}
            managerInitialNavigation={managerInitialNavigation}
            onManagerViewportStateChange={setManagerViewportState}
            managerForceScrollToBottomRequestKey={effectiveManagerForceScrollToBottomRequestKey}
            managerStickToBottomIfPinnedRequestKey={effectiveManagerStickToBottomIfPinnedRequestKey}
            leadingContent={leadingMessageListContent}
            trailingContent={
              <>
                {messageListTrailingContent}
                {managerMode && userVisibleQueueMessages.length > 0 && (
                  <InlineMessageQueue
                    testIdPrefix={`inline-message-queue-${conversationTestIdScope}`}
                    messages={userVisibleQueueMessages}
                    isSessionIdle={session.status !== 'running'}
                    hasPendingPickup={session.pendingTurns.length > 0}
                    onSendNow={handleQueueSendNow}
                    onRecall={handleQueueRollback}
                  />
                )}
              </>
            }
          />
        </ChatMessageProvider>
        <FeedConversationSearchBar
          open={feedSearch.open}
          query={feedSearch.query}
          resultLabel={feedSearch.resultLabel}
          highlightedOccurrence={feedSearch.highlightedOccurrence}
          occurrenceCount={feedSearch.occurrences.length}
          scrollerId={scrollerId}
          locateRefreshKey={feedSearch.locateRefreshKey}
          // Surface top already sits 8px below the toolbar; use top-0 so the
          // popover aligns with the summary overlay anchor (toolbar bottom + 8).
          className='absolute right-4 top-0 z-40'
          onQueryChange={feedSearch.setQuery}
          onClose={feedSearch.close}
          onMoveSelection={feedSearch.moveSelection}
        />
        {showScrollToBottom && (
          <div className='absolute bottom-4 left-1/2 -translate-x-1/2 z-50'>
            <Button
              isIconOnly
              size='sm'
              radius='full'
              data-readonly-feed-interaction='allow'
              className='shadow-lg bg-[rgba(255,255,255,1)] dark:bg-[rgba(56,59,61,1)] hover:bg-[rgba(245,245,245,1)] dark:hover:bg-[rgba(70,73,75,1)] text-black dark:text-white border-none'
              onClick={scrollToBottom}
            >
              <BackIcon className='rotate-[-90deg] w-4 h-4' />
            </Button>
          </div>
        )}
      </div>
      {hideChatbox && chatboxReplacement ? (
        <div className={footerClassName}>{chatboxReplacement}</div>
      ) : null}
      {!hideChatbox && (
        <div className={footerClassName}>
          {!hideChatQuickActions && (
            <div className='w-full py-2'>
              <NewTaskConversationQuickActions
                scope={managerMode ? 'manager' : 'project'}
                telemetryContext={{
                  from: 'manager',
                  page: managerMode ? 'manager' : 'task',
                  position: 'above_input',
                }}
                chatboxRef={chatboxRef}
                controller={chatboxController}
                sessionId={session.id}
                todos={quickActionTodos}
              />
            </div>
          )}
          {!managerMode && userVisibleQueueMessages.length > 0 && (
            <MessageQueuePanel
              testIdPrefix={`message-queue-${conversationTestIdScope}`}
              sessionId={session.id}
              messages={userVisibleQueueMessages}
              isSessionIdle={session.status !== 'running'}
              onEdit={handleQueueEdit}
              onDelete={handleQueueDelete}
              onReorder={handleQueueReorder}
              onSendNow={handleQueueSendNow}
              canSteer={canQueueItemSteer}
              isSteering={session.isQueueMessageSteering}
              onSteer={handleQueueSteer}
              onResume={handleQueueResume}
              onOpenMessageLink={handleOpenMessageLink}
              queueRenderTelemetry={{
                sessionId: session.id,
                page: telemetryPage,
                managerMode,
                gatewayChannelId: session.gatewayChannelId,
                selectedChannel: describeSelectedGatewayChannelForLog(
                  managerSession?.selectedGatewayChannel,
                ),
              }}
            />
          )}
          <div>
            {footerContentBeforeChatbox}
            <ComposioDailyLimitBanner sessionId={composerSessionId} turn={session.lastTurn} />
            <NextPromptPluginAuthorizationBanner sessionId={composerSessionId} />
            <Chatbox
              ref={chatboxRef}
              appearance={chatboxAppearance}
              classNames={chatboxClassNames}
              onControllerChange={handleChatboxControllerChange}
              testIdPrefix={`chat-composer-${conversationTestIdScope}`}
              cacheKey={cacheKey}
              project={project}
              workspace={workspace}
              onSend={onSend}
              onBeforeSend={onBeforeSend}
              onStop={onStop}
              btnType={btnType}
              chatboxData={chatboxData}
              placeholder={placeholder}
              managerMode={managerMode}
              managerSessionId={managerMode ? session.id : undefined}
              onSkillsClick={onSkillsClick}
              editorTopContent={editorTopContent}
              telemetrySession={session}
              modeLocked={modeLocked}
              isQueueEditing={!!chatboxRef.current?.editingQueueMessageId}
              onCancelQueueEdit={handleCancelQueueEdit}
            />
            {footerContentAfterChatbox}
          </div>
        </div>
      )}
    </div>
  );
});
