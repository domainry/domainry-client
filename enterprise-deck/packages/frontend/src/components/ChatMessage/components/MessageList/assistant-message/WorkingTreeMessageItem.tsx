import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ChatInprogressLineIcon } from '@verdent/design/icons';
import { getManagerTaskResponseContextForTurn } from '@verdent/shared/functions';
import React, { useCallback, useMemo, useRef } from 'react';

import {
  useChatTurnItem,
  useCreationCardReferences,
} from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import { useChatMessageContext } from '@/components/ChatMessage/hooks/useChatMessageContext';
import { MessageTopicBar } from '@/components/ManagerTabs/MessageTopicBar';
import {
  countUniqueKnowledgeCitationDocuments,
  createMarkdownComponents,
  deduplicateKnowledgeCitationLinks,
} from '@/components/MarkdownComponents';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import { isAbsolutePath, isSubPath, joinPathSegments } from '@/utils/filePath';
import {
  NEW_THREAD_FLOATING_ACTION_CLASS_NAME,
  NEW_THREAD_FLOATING_ACTION_ICON_SIZE,
} from '../common/NewThreadFloatingAction';
import { HighlightableSurface } from '../messageHighlight';
import { stripCreationCardLinksFromMarkdown } from './creationCardLinkDeduplication';
import { logConvFinish } from './logConvFinish';
import { MCPUnauthorizedCard } from './MCPUnauthorizedCard';
import { normalizeAssistantViewText } from './normalizeAssistantViewText';
import {
  hasMCPUnauthorizedTag,
  parseMCPUnauthorizedSegments,
  replaceMCPUnauthorizedTags,
} from './parseMCPUnauthorizedTag';
import { StreamingMarkdownWithBlocks } from './StreamingMarkdown';
import { ThinkingBlock } from './ThinkingBlock';
import { useSplitStreamingText } from './useSplitStreamingText';
import {
  areWorkingTreeMessageItemPropsEqual,
  type WorkingTreeMessageItemProps,
} from './WorkingTreeMessageItem.memo';

export const WorkingTreeMessageItem: React.FC<WorkingTreeMessageItemProps> = React.memo(
  ({ message, thinkingTurnScopeId, hideReplyControls = false, onReply }) => {
    useLingui();
    const { project, workspace, session, managerMode } = useChatMessageContext();
    const turn = useChatTurnItem();
    const creationCardReferences = useCreationCardReferences();
    const assistantMessageAnchorId =
      typeof message.dbMsgId === 'number'
        ? message.dbMsgId
        : typeof turn.statusMessageId === 'number'
          ? turn.statusMessageId
          : null;
    const assistantHighlightSurface =
      assistantMessageAnchorId !== null
        ? {
            type: 'assistant-block' as const,
            messageId: assistantMessageAnchorId,
            assistantMessageId: String(message.id),
          }
        : null;
    const isGatewayTurn = !!turn.metadata?.gateway;
    const workspacePathRef = useRef(workspace.path);
    workspacePathRef.current = workspace.path;

    const handleReply = useCallback(async () => {
      if (!turn.statusMessageId || !workspace || !session) return;
      void logConvFinish('replies_item', { session, project, workspace });
      const numericStatusId = Number(turn.statusMessageId);
      const msgId = `${turn.statusMessageId}-${message.id}`;

      // Prefer legacy topic sub-session if one already exists for this
      // status+message key, so historical threads remain reachable. Only
      // fall back to the new parentMsgId mode when no legacy session exists.
      const hasLegacyTopicSession = !!topicStore.getTopicSessionId(msgId);

      const numericDbMsgId = message.dbMsgId ?? (Number.isNaN(numericStatusId) ? null : null);

      if (!hasLegacyTopicSession && numericDbMsgId != null) {
        topicStore.openReplyPanel({
          messageId: String(numericDbMsgId),
          author: personalizationStore.roleName || 'Manager',
          text: message.text,
          parentMsgId: numericDbMsgId,
          assistantMessageId: String(message.id),
          surfaceMessageId: numericDbMsgId,
        });
        return;
      }

      if (!hasLegacyTopicSession && !Number.isNaN(numericStatusId)) {
        topicStore.openReplyPanel({
          messageId: String(turn.statusMessageId),
          author: personalizationStore.roleName || 'Manager',
          text: message.text,
          parentMsgId: numericStatusId,
          assistantMessageId: String(message.id),
          surfaceMessageId: numericStatusId,
        });
        return;
      }

      // Fallback: legacy topicSession mode for non-numeric message ids
      // or when a legacy topic sub-session already exists.
      let topicSessionId = topicStore.getTopicSessionId(msgId);
      if (!topicSessionId) {
        topicSessionId = undefined;
      }
      if (!topicSessionId) {
        const newSession = await workspace.createSession({ parentSessionId: session.id });
        await newSession.initialize();
        void newSession.messageQueue.load();
        topicStore.registerTopicSession(msgId, newSession.id);
        const bareKey = String(turn.statusMessageId);
        if (bareKey !== msgId) {
          topicStore.registerTopicSession(bareKey, newSession.id);
        }
        topicSessionId = newSession.id;
      }
      topicStore.openReplyPanel({
        messageId: msgId,
        author: personalizationStore.roleName || 'Manager',
        text: message.text,
        isTopic: true,
        topicSessionId,
        assistantMessageId: String(message.id),
        surfaceMessageId: assistantMessageAnchorId ?? undefined,
      });
    }, [
      turn.statusMessageId,
      message.id,
      message.text,
      workspace,
      session,
      project,
      personalizationStore.roleName,
    ]);

    const handleFileClick = useCallback(
      (fileName: string, startLine: number, endLine?: number) => {
        const workspacePath = workspacePathRef.current;
        const filePath = isAbsolutePath(fileName)
          ? fileName
          : joinPathSegments(workspacePath, fileName);

        if (!isSubPath(filePath, workspacePath)) {
          return;
        }

        workspace.layout.openFileEditorTab(filePath, startLine, endLine, {
          fileTreeVisible: false,
        });
      },
      [workspace],
    );

    const isStreaming = message.status === 'streaming';
    const containsMCPTag = hasMCPUnauthorizedTag(message.text);
    const shouldReplaceWithHint = containsMCPTag && isGatewayTurn;

    const effectiveText = shouldReplaceWithHint
      ? replaceMCPUnauthorizedTags(
          message.text,
          serverName =>
            `${t`⚠️ Third-party service`} **${serverName}** ${t`is not authorized. Please open the Verdent app and navigate to Settings > Connectors to complete the authorization.`}`,
          isStreaming,
        )
      : message.text;

    const orchestratorSession = session.orchestratorSessionId
      ? workspace.findSessionById(session.orchestratorSessionId)
      : undefined;
    const displayText = deduplicateKnowledgeCitationLinks(
      normalizeAssistantViewText(
        stripCreationCardLinksFromMarkdown(effectiveText, creationCardReferences),
        getManagerTaskResponseContextForTurn(turn.userMessage, {
          isManagerWorkerSession: Boolean(
            session.orchestratorSessionId?.trim() &&
              !session.gatewayChannelId?.trim() &&
            orchestratorSession?.isLongRunContext !== true,
          ),
        }),
      ),
    );
    const knowledgeCitationDisplayMode = useMemo(
      () => countUniqueKnowledgeCitationDocuments(displayText) > 1 ? 'compact' : 'expanded',
      [displayText],
    );
    const displayTextRef = useRef(displayText);
    displayTextRef.current = displayText;
    const expandedCodeBlocksRef = useRef(new Map<string, boolean>());
    const codeBlockExpansion = useMemo(
      () => ({
        get: (key: string) => expandedCodeBlocksRef.current.get(key),
        set: (key: string, expanded: boolean) => {
          expandedCodeBlocksRef.current.set(key, expanded);
        },
      }),
      [],
    );

    const components = useMemo(
      () => ({
        ...createMarkdownComponents({
          onFileClick: handleFileClick,
          markdownSource: () => displayTextRef.current,
          knowledgeCitationDisplayMode,
          codeBlockExpansion,
        }),
        strong: ({ children }: React.ComponentPropsWithoutRef<'strong'>) => (
          <strong className='font-semibold'>{children}</strong>
        ),
      }),
      [codeBlockExpansion, handleFileClick, knowledgeCitationDisplayMode],
    );
    const { committedBlocks, streamingContent } = useSplitStreamingText(displayText, isStreaming);
    // Expand only the painted hover surface so the feed's measured spacing stays unchanged.
    const assistantBlockClassName = `relative flex items-start justify-between w-full rounded-[8px] border-[0.5px] border-transparent ${
      managerMode
        ? "before:content-[''] before:absolute before:-inset-x-[8px] before:-inset-y-[8px] before:rounded-[8px] before:border-[0.5px] before:border-transparent before:pointer-events-none before:transition-colors hover:before:border-black-clear-2-v2 hover:before:bg-black-clear-2-v2"
        : ''
    }`;

    if (message.textType === 'thinking') {
      return (
        <ThinkingBlock
          content={message.text}
          status={message.status}
          thinkingId={message.id}
          turnScopeId={thinkingTurnScopeId}
          startAt={message.startAt}
          endAt={message.endAt}
        />
      );
    }

    if (!displayText) {
      return null;
    }

    if (containsMCPTag && !isGatewayTurn) {
      const segments = parseMCPUnauthorizedSegments(message.text, isStreaming);
      return (
        <div
          className='group/msg relative flex flex-col w-full'
          data-assistant-message-id={String(message.id)}
        >
          <HighlightableSurface surface={assistantHighlightSurface}>
            {highlightClassName => (
              <div className={`${assistantBlockClassName} ${highlightClassName ?? ''}`}>
                <div
                  data-text-selectable='true'
                  data-feed-search-text
                  data-feed-role='assistant'
                  data-feed-message-id={assistantMessageAnchorId ?? undefined}
                  className='flex-1 w-full text-sm text-black-clear-100-85-v2'
                >
                  {segments.map((segment, index) => {
                    if (segment.type === 'mcp-unauthorized') {
                      return (
                        <MCPUnauthorizedCard
                          key={`mcp-${segment.serverName}-${index}`}
                          serverName={segment.serverName}
                        />
                      );
                    }
                    return (
                      <MemoizedTextSegment
                        key={`text-${index}`}
                        content={segment.content}
                        components={components}
                      />
                    );
                  })}
                </div>
                {managerMode && !hideReplyControls && (
                  <ReplyButton onClick={() => (onReply ? onReply(message) : void handleReply())} />
                )}
              </div>
            )}
          </HighlightableSurface>
          {managerMode && !hideReplyControls && turn.statusMessageId && (
            <MessageTopicBar
              sessionId={session.id}
              messageId={message.dbMsgId ?? turn.statusMessageId}
              session={session}
              align='left'
              messageText={message.text}
              messageAuthor={personalizationStore.roleName || 'Manager'}
              assistantDomId={String(message.id)}
            />
          )}
        </div>
      );
    }

    return (
      <div
        className='group/msg relative flex flex-col w-full'
        data-assistant-message-id={String(message.id)}
      >
        <HighlightableSurface surface={assistantHighlightSurface}>
          {highlightClassName => (
            <div className={`${assistantBlockClassName} ${highlightClassName ?? ''}`}>
              <div
                data-text-selectable='true'
                data-feed-search-text
                data-feed-role='assistant'
                data-feed-message-id={assistantMessageAnchorId ?? undefined}
                className='flex-1 w-full text-sm text-black-clear-100-85-v2'
              >
                <StreamingMarkdownWithBlocks
                  committedBlocks={committedBlocks}
                  streamingContent={streamingContent}
                  components={components}
                />
              </div>
              {managerMode && !hideReplyControls && (
                <ReplyButton onClick={() => (onReply ? onReply(message) : void handleReply())} />
              )}
            </div>
          )}
        </HighlightableSurface>
        {managerMode && !hideReplyControls && turn.statusMessageId && (
          <MessageTopicBar
            sessionId={session.id}
            messageId={message.dbMsgId ?? turn.statusMessageId}
            session={session}
            align='left'
            messageText={message.text}
            messageAuthor={personalizationStore.roleName || 'Manager'}
            assistantDomId={String(message.id)}
          />
        )}
      </div>
    );
  },
  areWorkingTreeMessageItemPropsEqual,
);

/**
 * 包含 MCP 标签时，对纯文本 segment 单独做 Markdown 渲染。
 * 用 React.memo 避免兄弟 segment 变化时不必要的重渲染。
 */
const MemoizedTextSegment = React.memo<{
  content: string;
  components: React.ComponentProps<typeof StreamingMarkdownWithBlocks>['components'];
}>(({ content, components }) => {
  if (!content.trim()) return null;
  return (
    <StreamingMarkdownWithBlocks
      committedBlocks={[content]}
      streamingContent=''
      components={components}
    />
  );
});

const ReplyButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  useLingui();
  return (
    <div className='absolute bottom-full -right-[8px] z-20 pb-[10px] opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto transition-opacity'>
      <button
        type='button'
        onClick={onClick}
        aria-label={t`New thread`}
        className={NEW_THREAD_FLOATING_ACTION_CLASS_NAME}
        title={t`Discuss details in a new thread`}
      >
        <ChatInprogressLineIcon size={NEW_THREAD_FLOATING_ACTION_ICON_SIZE} />
        <span className='whitespace-nowrap'>{t`New thread`}</span>
      </button>
    </div>
  );
};
