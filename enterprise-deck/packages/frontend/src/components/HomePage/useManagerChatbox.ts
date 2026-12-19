import { t } from '@lingui/core/macro';
import type { ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import type { ManagerCompactPromptState } from '@verdent/main/types';
import type { ConversationMessageMetadata, UserMessageBody } from '@verdent/shared';
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { appController } from '../../models/AppController';
import type { TelemetryContext } from '../../models/SessionModel';
import { ipcService } from '../../services/IPCService';
import { buildGatewayScopedUserMessage } from '../../utils/parseGatewayHeader';
import { appViewModel } from '../AppViewModel';
import type { ChatboxController } from '../Chatbox/ChatboxController';
import { logChatboxStop } from '../Chatbox/logChatbox';
import { ManagerPromptCacheExpiredCompactPrompt } from '../Chatbox/ManagerPromptCacheExpiredCompactPrompt';

function isCompactCommand(message: UserMessageBody): boolean {
  return message.content.some(block =>
    block.content.some(
      item =>
        item.type === 'command' &&
        item.command.replace(/^\//, '').trim().toLowerCase() === 'compact',
    ),
  );
}

export function useManagerChatbox(options?: {
  onConversationStart?: () => void;
  onSendSuccess?: () => void;
  sendPage?: 'home' | 'manager' | 'reply';
  sessionId?: string;
  includeGatewayContext?: boolean;
}) {
  const chatboxRef = useRef<ChatboxController>(null);
  const { managerSession } = appController;
  const project = managerSession.project;
  const workspace = managerSession.workspace;
  const session = options?.sessionId
    ? workspace?.findSessionById(options.sessionId)
    : managerSession.session;
  const onConversationStart = options?.onConversationStart;
  const onSendSuccess = options?.onSendSuccess;
  const sendPage = options?.sendPage ?? 'manager';
  const sessionId = options?.sessionId;
  const includeGatewayContext = options?.includeGatewayContext ?? true;
  const activeSessionKey = sessionId ?? session?.id ?? null;
  const activeSessionKeyRef = useRef(activeSessionKey);
  const [pendingCompactPrompt, setPendingCompactPrompt] = useState<{
    data: ChatboxSendData;
    source: ChatboxSendSource;
    state: ManagerCompactPromptState;
    sessionId: string;
  } | null>(null);
  const [isCompactingBeforeSend, setIsCompactingBeforeSend] = useState(false);

  useEffect(() => {
    activeSessionKeyRef.current = activeSessionKey;
    setPendingCompactPrompt(null);
    setIsCompactingBeforeSend(false);
  }, [activeSessionKey]);

  const getSelectedGatewayMetadata = useCallback((): ConversationMessageMetadata | undefined => {
    if (!includeGatewayContext) return undefined;
    const selectedChannel = managerSession.selectedGatewayChannel;
    if (!selectedChannel) return undefined;

    const channelChatId = selectedChannel.channelId.trim();
    const handle = selectedChannel.handle;
    if (!channelChatId && !handle) return undefined;

    return {
      channel_chat_id: channelChatId || handle?.target.id,
      skipGatewayOutbound: true,
      ...(handle
        ? {
            gateway: {
              handle,
              conversationId: selectedChannel.conversationId,
            },
          }
        : {}),
    };
  }, [includeGatewayContext, managerSession]);

  const handleSend = useCallback(
    async (
      data: ChatboxSendData,
      source: ChatboxSendSource,
      sendOptions?: { skipSendSuccess?: boolean; alsoSendToChat?: number; isQuoteSend?: number; page?: string; from?: TelemetryContext['from'] },
    ) => {
      try {
        const { message, attachedImages } = data;
        if (!message.content.length) return true;

        const currentSession =
          sessionId && workspace
            ? workspace.findSessionById(sessionId)
            : await managerSession.ensureReady({ createIfMissing: true });
        if (!currentSession) {
          appViewModel.showErrorToast(
            t`Failed to start chat`,
            new Error('Manager session creation failed'),
          );
          return false;
        }

        const managerMessage = {
          ...message,
          mode: 'manager' as const,
        };
        const selectedChannel = includeGatewayContext
          ? managerSession.selectedGatewayChannel
          : undefined;

        // 如果选中了频道但已无法解析，直接拒绝发送，避免消息漏到主会话。
        if (
          includeGatewayContext &&
          managerSession.selectedGatewayChannelId &&
          !selectedChannel
        ) {
          console.warn(
            '[useManagerChatbox] selectedGatewayChannelId is set but channel not found, aborting send',
            managerSession.selectedGatewayChannelId,
          );
          return false;
        }

        const scopedMessage =
          selectedChannel && !selectedChannel.isPlaceholder
            ? buildGatewayScopedUserMessage(managerMessage, {
                ...selectedChannel,
                sender: selectedChannel.sender || 'Deck',
                target: selectedChannel.target || selectedChannel.channelId,
              })
            : managerMessage;
        const gatewayMetadata = selectedChannel?.isPlaceholder
          ? undefined
          : getSelectedGatewayMetadata();

        // Merge gateway metadata with any caller-provided metadata (e.g. parentMsgId)
        const mergedMetadata = data.metadata || gatewayMetadata
          ? { ...gatewayMetadata, ...data.metadata }
          : undefined;

        const editingMessageId = chatboxRef.current?.editingQueueMessageId;
        if (editingMessageId) {
          if (source === 'queue' || source === 'keyboard') {
            await currentSession.messageQueue.updateWithAttachedImages(
              editingMessageId,
              scopedMessage,
              attachedImages,
              mergedMetadata,
            );
            if (chatboxRef.current) {
              chatboxRef.current.editingQueueMessageId = null;
            }
            return true;
          } else {
            await currentSession.messageQueue.remove(editingMessageId);
            if (chatboxRef.current) {
              chatboxRef.current.editingQueueMessageId = null;
            }
          }
        }

        if (
          currentSession.status === 'running' ||
          currentSession.lastTurn?.wip === true ||
          source === 'queue'
        ) {
          await currentSession.messageQueue.add(scopedMessage, attachedImages, mergedMetadata);
          return true;
        }

        currentSession
          .sendMessage(scopedMessage, attachedImages, { source, page: sendOptions?.page ?? sendPage, from: sendOptions?.from, alsoSendToChat: sendOptions?.alsoSendToChat, isQuoteSend: sendOptions?.isQuoteSend }, mergedMetadata)
          .catch(error => {
            appViewModel.showErrorToast(t`Message wasn’t sent`, error);
          });

        onConversationStart?.();
        if (!sendOptions?.skipSendSuccess) {
          onSendSuccess?.();
        }
        return true;
      } catch (error) {
        appViewModel.showErrorToast(t`Message wasn’t sent`, error);
        return false;
      }
    },
    [
      getSelectedGatewayMetadata,
      includeGatewayContext,
      managerSession,
      onConversationStart,
      onSendSuccess,
      sendPage,
      sessionId,
      workspace,
    ],
  );

  const handleStop = useCallback(() => {
    if (session) {
      logChatboxStop({ session, project: project!, workspace, page: sendPage });
    }
    session?.stop('manager_chatbox_stop_button', 'user_stop');
  }, [project, sendPage, session, workspace]);

  // Use currentViewChatTurns instead of session.chatTurns so an IM-channel turn
  // filtered from the main feed does not incorrectly switch this chatbox to Stop.
  const viewTurns = managerSession.currentViewChatTurns;
  const handleBeforeSend = useCallback(
    async (data: ChatboxSendData, source: ChatboxSendSource) => {
      if (isCompactCommand(data.message)) {
        return 'continue' as const;
      }
      try {
        const currentSession =
          sessionId && workspace
            ? workspace.findSessionById(sessionId)
            : await managerSession.ensureReady({ createIfMissing: true });
        if (!currentSession) {
          return 'continue' as const;
        }
        const expectedSessionKey = sessionId ?? session?.id ?? null;
        if (expectedSessionKey && currentSession.id !== expectedSessionKey) {
          return 'continue' as const;
        }
        const state = await ipcService.sessions.getManagerCompactPromptState(currentSession.id);
        console.debug('[useManagerChatbox] getManagerCompactPromptState result', {
          sessionId: currentSession.id,
          shouldPrompt: state.shouldPrompt,
          promptCacheExpired: state.promptCacheExpired,
          promptCacheTtlMs: state.promptCacheTtlMs,
          lastPromptCacheAnchorAt: state.lastPromptCacheAnchorAt,
          promptCacheExpiresAt: state.promptCacheExpiresAt,
          estimatedTokens: state.estimatedTokens,
          asyncCompactThreshold: state.asyncCompactThreshold,
          fullCompactThreshold: state.fullCompactThreshold,
          contextWindow: state.contextWindow,
          backgroundCompressionStatus: state.backgroundCompressionStatus,
          debug: state.debug,
        });
        if (!state.shouldPrompt) {
          return 'continue' as const;
        }
        if (activeSessionKeyRef.current !== (sessionId ?? currentSession.id)) {
          return 'continue' as const;
        }
        setPendingCompactPrompt({ data, source, state, sessionId: currentSession.id });
        return 'blocked' as const;
      } catch (error) {
        console.debug('[useManagerChatbox] manager compact prompt state query failed', error);
        return 'continue' as const;
      }
    },
    [managerSession, session?.id, sessionId, workspace],
  );

  const sendPendingPrompt = useCallback(
    async (options?: { compactFirst?: boolean }) => {
      const pending = pendingCompactPrompt;
      if (!pending) return;
      setPendingCompactPrompt(null);
      const currentSession =
        workspace?.findSessionById(pending.sessionId) ??
        (sessionId === pending.sessionId
          ? await managerSession.ensureReady({ createIfMissing: true })
          : null);
      if (!currentSession) return;
      if (options?.compactFirst) {
        setIsCompactingBeforeSend(true);
        try {
          await currentSession.compactAndWait();
        } catch (error) {
          appViewModel.showErrorToast(t`Compaction failed`, error);
          setIsCompactingBeforeSend(false);
          return;
        }
        setIsCompactingBeforeSend(false);
      }
      await chatboxRef.current?.sendCaptured(pending.data, pending.source);
    },
    [managerSession, pendingCompactPrompt, sessionId, workspace],
  );

  const managerCompactPromptNode = useMemo(() => {
    if (!pendingCompactPrompt) return null;
    const idleMs = Math.max(
      0,
      Date.now() -
        (pendingCompactPrompt.state.lastPromptCacheAnchorAt ??
          pendingCompactPrompt.state.promptCacheExpiresAt ??
          Date.now()),
    );
    return createElement(
      'div',
      { className: 'relative z-20 mb-2' },
      createElement(ManagerPromptCacheExpiredCompactPrompt, {
        idleMs,
        isCompacting: isCompactingBeforeSend,
        onCompactThenSend: () => {
          void sendPendingPrompt({ compactFirst: true });
        },
        onSendWithoutCompacting: () => {
          void sendPendingPrompt();
        },
      }),
    );
  }, [isCompactingBeforeSend, pendingCompactPrompt, sendPendingPrompt]);

  const currentViewLastTurn = viewTurns[viewTurns.length - 1];
  const isNewCommandTurn = currentViewLastTurn
    ? managerSession.isNewCommandTurn(currentViewLastTurn)
    : false;
  const isReviewingTaskUpdates =
    session?.status === 'running' &&
    currentViewLastTurn?.wip === true &&
    !isNewCommandTurn &&
    managerSession.shouldHideNotificationTurn(currentViewLastTurn);
  const isCurrentViewGenerating =
    !!currentViewLastTurn && managerSession.shouldShowGeneratingForTurn(currentViewLastTurn);
  const shouldShowStop =
    session?.status === 'running' && (isCurrentViewGenerating || isReviewingTaskUpdates);
  const btnType = shouldShowStop ? 'stop' : 'send';

  return {
    chatboxRef,
    managerSession,
    session,
    project,
    workspace,
    handleSend,
    handleBeforeSend,
    handleStop,
    managerCompactPromptNode,
    btnType: btnType as 'stop' | 'send',
  };
}
