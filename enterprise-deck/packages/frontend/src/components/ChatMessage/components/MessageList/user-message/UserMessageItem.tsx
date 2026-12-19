import { t } from '@lingui/core/macro';
import { ChatInprogressLineIcon } from '@verdent/design/icons';
import type { ChatTurnData, UserMessageBody } from '@verdent/shared';
import {
  extractCodeReviewFixRequestId,
  isCodeReviewFixRequestText,
  messageSerializer,
  normalizeVisibleUserText,
} from '@verdent/shared/functions';
import { useMemoizedFn } from 'ahooks';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';

import { MessageTopicBar } from '@/components/ManagerTabs/MessageTopicBar';
import { openUrlInPreview } from '@/components/MobileHtmlPreview/openUrlInPreview';
import { EditorController } from '@/components/RichTextEditor';
import { useOwnedEditorController } from '@/components/RichTextEditor/useOwnedEditorController';
import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import { ipcService } from '@/services/IPCService';
import { stripGatewayPrefix } from '@/utils/parseGatewayHeader';
import { useChatMessageContext } from '../../../hooks/useChatMessageContext';
import { useCheckpointRestore } from '../../../hooks/useCheckpointRestore';
import { RestoreCheckpointCard } from '../../cards/RestoreCheckpointCard';
import {
  NEW_THREAD_FLOATING_ACTION_CLASS_NAME,
  NEW_THREAD_FLOATING_ACTION_ICON_SIZE,
} from '../common/NewThreadFloatingAction';
import { HighlightableSurface } from '../messageHighlight';
import { UserMessage } from './UserMessage';
import { UserMessageOperationBar } from './UserMessageOperationBar';
import { isLongRunManagedSession, shouldShowUserRollback } from './userMessageGuards';

function stripOrchestratorNoise(msg: UserMessageBody): UserMessageBody {
  const content = msg.content.map(block => ({
    ...block,
    content: block.content.map(node => {
      if (node.type !== 'text') return node;
      const text = normalizeVisibleUserText(node.text);
      if (text === node.text.trim()) {
        return node;
      }
      return { ...node, text };
    }),
  }));
  return { ...msg, content };
}

function extractMessageText(msg: UserMessageBody): string {
  return messageSerializer.userMessageBlocksToText(msg.content);
}

interface UserMessageItemProps {
  turn: ChatTurnData;
  disableRollback?: boolean;
}

export const UserMessageItem = observer<UserMessageItemProps>(({ turn, disableRollback }) => {
  const { restoreCheckpoint } = useCheckpointRestore();
  const {
    project,
    session,
    managerMode,
    managerSession,
    workspace,
    openUrlPreview,
  } = useChatMessageContext();
  const [isRollbackConfirmOpen, setIsRollbackConfirmOpen] = useState(false);
  const canShowRollback = shouldShowUserRollback(turn, { disableRollback, managerMode });
  // LongRun-orchestrated sessions (the orchestrator itself or its child
  // sub-sessions) belong to LR, not Manager. Suppress the Manager(`Verdee`)
  // avatar there so users don't mistake LR phase prompts for Manager dispatch.
  const isLongRunManaged = isLongRunManagedSession(session, project);
  // Channel views hide routing headers; rollback keeps the original user message.
  const isChannelView = !!session.gatewayChannelId || !!managerSession?.selectedGatewayChannel;
  const gatewayHandle = turn.metadata?.skipGatewayOutbound ? undefined : turn.metadata?.gateway?.handle;
  const lineGroupBotName =
    gatewayHandle?.channelType === 'line' && gatewayHandle.sessionType === 'group'
      ? appController.gateway.bindingsConfig.managerBots.find(
          binding =>
            binding.channelType === 'line' &&
            binding.accountId === gatewayHandle.accountId &&
            binding.status === 'active',
        )?.displayName
      : undefined;
  const gatewayDisplayContext = { handle: gatewayHandle, botDisplayName: lineGroupBotName };
  const rawMessageText = turn.userMessage
    ? messageSerializer.userMessageToText(turn.userMessage)
    : '';
  const isCodeReviewFixRequest = isCodeReviewFixRequestText(rawMessageText);
  const codeReviewFixRequestId = extractCodeReviewFixRequestId(rawMessageText);
  const editorController = useOwnedEditorController(
    () => {
      if (!turn.userMessage) return undefined;
      const stripped = stripOrchestratorNoise(turn.userMessage);
      const displayMessage = isChannelView
        ? stripGatewayPrefix(stripped, gatewayDisplayContext)
        : stripped;
      return new EditorController({
        readonly: true,
        projectId: project.id,
        imageRestoreTransport: project.transport,
        useMessage: displayMessage,
        onOpenMessageLink: href =>
          (openUrlPreview ?? openUrlInPreview)({
            url: href,
            projectRef: project.ref,
            workspacePath: workspace.path,
          }),
        extensions: {
          slashCommand: { enable: true, getProjectCommandsDir: () => '' },
          mention: {
            enable: true,
            context: { getWorkingDir: () => '', getProjectId: () => undefined },
          },
        },
      });
    },
    [
      project.key,
      turn.userMessageId,
      isChannelView,
      rawMessageText,
      gatewayHandle,
      lineGroupBotName,
      openUrlPreview,
      workspace.path,
    ],
  );

  // A manager-initiated task bubble must show the *dispatching* manager's
  // identity, not the global personalization (which belongs to the first
  // manager). Resolve the orchestrator manager session so the name/avatar
  // match what the sidebar shows for that manager (e.g. "New Manager 1").
  const initiatedByManager = !managerMode && !isLongRunManaged && !!turn.userMessage?.initiatedByManager;
  const orchestratorSessionId = session.orchestratorSessionId ?? undefined;
  const managerSessionModel = orchestratorSessionId
    ? appController.managerProject?.findSessionById(orchestratorSessionId)
    : undefined;
  const managerName = initiatedByManager
    ? (orchestratorSessionId && personalizationStore.sessionRoleNameMap.has(orchestratorSessionId)
        ? personalizationStore.getSessionRoleName(orchestratorSessionId)
        : managerSessionModel?.name) || personalizationStore.roleName
    : personalizationStore.roleName;
  const managerAvatar = orchestratorSessionId
    ? personalizationStore.getSessionAvatar(orchestratorSessionId)
    : undefined;
  const managerAvatarColor = initiatedByManager
    ? ((managerAvatar?.avatarColor as typeof personalizationStore.avatarColor) ??
      personalizationStore.avatarColor)
    : personalizationStore.avatarColor;
  const managerCustomAvatar = initiatedByManager
    ? (managerAvatar?.customAvatar ?? personalizationStore.customAvatar)
    : personalizationStore.customAvatar;

  const handleRollbackClick = useMemoizedFn(() => {
    setIsRollbackConfirmOpen(prev => !prev);
  });

  const handleCodeReviewSourceClick = useMemoizedFn(() => {
    if (!codeReviewFixRequestId) return;
    const target = Array.from(
      document.querySelectorAll<HTMLElement>('[data-code-review-fix-request-id]'),
    ).find(element => element.dataset.codeReviewFixRequestId === codeReviewFixRequestId);
    if (!target) return;

    const expandToggle = target.querySelector<HTMLButtonElement>(
      '[data-code-review-expand-toggle]',
    );
    if (expandToggle?.getAttribute('aria-expanded') === 'false') {
      expandToggle.click();
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 320);
  });

  useEffect(() => {
    const topicSessionId = turn.metadata?.userTopicSessionId;
    const msgId = turn.userMessageId != null ? String(turn.userMessageId) : null;
    if (msgId && topicSessionId && !topicStore.getTopicSessionId(msgId)) {
      topicStore.registerTopicSession(msgId, topicSessionId);
    }
  }, [turn.userMessageId, turn.metadata?.userTopicSessionId]);

  // Lazily hydrate the dispatching manager's personalization so a manager-
  // initiated task bubble shows the correct name/avatar even when the sidebar
  // item that normally loads it hasn't mounted.
  useEffect(() => {
    if (!initiatedByManager || !orchestratorSessionId) return;
    if (personalizationStore.sessionRoleNameMap.has(orchestratorSessionId)) return;
    let cancelled = false;
    void personalizationStore
      .loadSessionPersonalization(orchestratorSessionId)
      .then(() => {
        if (cancelled) return;
      });
    return () => {
      cancelled = true;
    };
  }, [initiatedByManager, orchestratorSessionId]);

  const handleRollbackConfirm = useMemoizedFn(async () => {
    if (!turn.userMessage) return;
    await restoreCheckpoint({
      checkpointId: turn.userCheckpointId,
      userMessageId: turn.userMessageId,
      body: turn.userMessage,
      skipConfirmation: true,
      skipWorkspaceRestore: !!managerMode,
      rollbackTimestamp: turn.userMessageTimestamp,
    });
    setIsRollbackConfirmOpen(false);
  });

  const handleCopy = useMemoizedFn(async () => {
    if (!turn.userMessage || !editorController) return;
    const copyController = new EditorController({
      readonly: true,
      projectId: project.id,
      imageRestoreTransport: project.transport,
      extensions: {
        slashCommand: { enable: true, getProjectCommandsDir: () => '' },
        mention: {
          enable: true,
          context: { getWorkingDir: () => '', getProjectId: () => undefined },
        },
      },
    });
    // Strip orchestrator noise and gateway routing headers so the clipboard
    // content matches the visible bubble text — users should never see the
    // internal <Gateway>…</Gateway> metadata when copying an IM message.
    const stripped = stripOrchestratorNoise(turn.userMessage);
    const copyMessage = isChannelView
      ? stripGatewayPrefix(stripped, gatewayDisplayContext)
      : stripped;
    // Await image restore from disk before copying — otherwise the attached
    // images still have `file: undefined` and never make it to the clipboard.
    await copyController.restoreFromUserMessage(copyMessage, project.id);
    await copyController.copyToClipboard();
    copyController.destroy();
  });

  const handleReply = useMemoizedFn(async () => {
    if (!turn.userMessage || !turn.userMessageId) return;
    const visibleMessage = turn.userMessage;
    const blocks = visibleMessage.content ?? [];
    const text = messageSerializer.userMessageBlocksToText(blocks);
    let blockIndex: number | undefined;
    outer: for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (block.type === 'paragraph') {
        for (const node of block.content ?? []) {
          if (node.type === 'text' && node.text) {
            blockIndex = i;
            break outer;
          }
        }
      }
    }
    const msgId = String(turn.userMessageId);
    const numericMsgId = Number(turn.userMessageId);

    // Prefer legacy topic sub-session if one already exists for this message,
    // so historical threads remain reachable. Only fall back to the new
    // parentMsgId mode when no legacy session is found.
    const hasLegacyTopicSession =
      !!topicStore.getTopicSessionId(msgId) || !!turn.metadata?.userTopicSessionId;

    if (!hasLegacyTopicSession && !Number.isNaN(numericMsgId)) {
      topicStore.openReplyPanel({
        messageId: msgId,
        author: 'You',
        text,
        blockIndex,
        parentMsgId: numericMsgId,
      });
      return;
    }

    // Fallback: legacy topicSession mode for non-numeric message IDs
    // or when a legacy topic sub-session already exists.
    const fromMap = topicStore.getTopicSessionId(msgId);
    const fromMeta = turn.metadata?.userTopicSessionId;
    let topicSessionId: string | undefined = fromMap ?? fromMeta;
    if (!topicSessionId) {
      if (!Number.isNaN(numericMsgId)) {
        const freshMeta = await project.transport.messages.findMetadata(numericMsgId);
        topicSessionId = freshMeta?.userTopicSessionId;
      }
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
      if (!workspace) return;
      const raceCheckMeta = await project.transport.messages.findMetadata(numericMsgId);
      if (raceCheckMeta?.userTopicSessionId) {
        const raceTopicSessionId = raceCheckMeta.userTopicSessionId;
        topicSessionId = raceTopicSessionId;
        topicStore.registerTopicSession(msgId, raceTopicSessionId);
        const raceSession =
          appController.allSessions.find(s => s.id === raceTopicSessionId) ??
          appController.managerProject?.sessions.find(s => s.id === raceTopicSessionId);
        if (raceSession) {
          await raceSession.reloadHistoryIfNeeded();
          void raceSession.messageQueue.load();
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
          if (!latestMeta?.userTopicSessionId) {
            void project.transport.messages.updateMetadata(numericMsgId, {
              ...latestMeta,
              userTopicSessionId: newSession.id,
            });
          }
        }
      }
    }
    topicStore.openReplyPanel({
      messageId: msgId,
      author: 'You',
      text,
      blockIndex,
      isTopic: true,
      topicSessionId,
    });
  });

  if (!turn.userMessage || !editorController) return null;

  return (
    <div className='w-full flex flex-col items-end'>
      <div className='group relative max-w-[90%] flex flex-col items-end gap-0'>
        <div className='relative max-w-full'>
          {managerMode && turn.userMessage && (
            <div className='absolute bottom-full right-0 z-10 flex items-end pb-[2px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto'>
              <button
                type='button'
                onClick={() => void handleReply()}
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
              typeof turn.userMessageId === 'number'
                ? { type: 'user-bubble', messageId: turn.userMessageId }
                : null
            }
            asChild
          >
            <div
              data-feed-search-text
              data-feed-role='user'
              data-feed-message-id={
                typeof turn.userMessageId === 'number' ? turn.userMessageId : undefined
              }
            >
              <UserMessage
                controller={editorController}
                initiatedByManager={initiatedByManager}
                managerName={managerName}
                managerAvatarColor={managerAvatarColor}
                managerCustomAvatar={managerCustomAvatar}
                replyTo={turn.userMessage?.reply_to ?? undefined}
                hoverHighlight={false}
                contextLabel={isCodeReviewFixRequest ? t`From Code Review` : undefined}
                onContextClick={codeReviewFixRequestId ? handleCodeReviewSourceClick : undefined}
              />
            </div>
          </HighlightableSurface>
        </div>
        <div className='flex w-full items-center'>
          <div className='ml-auto'>
            <UserMessageOperationBar
              checkpointId={turn.userCheckpointId}
              showRollback={canShowRollback}
              onRollbackClick={canShowRollback ? handleRollbackClick : undefined}
              onCopy={handleCopy}
              timestamp={turn.userMessageTimestamp}
            />
          </div>
        </div>
        {managerMode && turn.userMessageId && (
          <MessageTopicBar
            sessionId={session.id}
            messageId={turn.userMessageId}
            session={session}
            messageText={turn.userMessage ? extractMessageText(turn.userMessage) : ''}
            messageAuthor='You'
            align='right'
            metadataTopicSessionId={turn.metadata?.userTopicSessionId}
          />
        )}
      </div>
      {isRollbackConfirmOpen && canShowRollback && (
        <RestoreCheckpointCard
          sessionId={session.id}
          checkpointId={turn.userCheckpointId}
          onConfirm={handleRollbackConfirm}
          onCancel={() => setIsRollbackConfirmOpen(false)}
          tips={
            managerMode
              ? t`Are you sure you want to roll back? This will not affect workspace files.`
              : undefined
          }
          hideDiffFiles={!!managerMode}
        />
      )}
    </div>
  );
});
