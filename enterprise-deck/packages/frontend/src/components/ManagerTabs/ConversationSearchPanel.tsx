import { appController } from '@/models/AppController';
import { personalizationStore } from '@/models/PersonalizationStore';
import { topicStore } from '@/models/TopicStore';
import { isNotificationMessage } from '@/components/ChatMessage/components/cards/TaskGroupCard/parseNotification';
import { t } from '@lingui/core/macro';
import type { AgentWorkingTreeData, ChatTurnData } from '@verdent/shared';
import { ClosureIcon, SearchIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useRef } from 'react';
import { AssistantAvatar } from '../ChatMessage/components/MessageList/assistant-message/AssistantAvatar';
import type { ManagerFeedLocateTarget } from './managerFeedLocate';
import { createManagerSearchLocateTarget, toNumericMessageId } from './managerFeedLocate';

interface SearchResultItem {
  turnKey: string;
  author: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp?: number;
  messageId?: number;
  isReply?: boolean;
  topicMessageId?: string;
  topicSessionId?: string;
}

function getTextFromUserMessage(userMessage: ChatTurnData['userMessage']): string {
  if (!userMessage) return '';
  return userMessage.content
    .flatMap(b => b.content.filter(n => n.type === 'text').map(n => (n as { text?: string }).text ?? ''))
    .join('');
}

function collectViewText(messages: AgentWorkingTreeData['messages'], parts: string[]): void {
  for (const m of messages) {
    if (m.type === 'view' && m.textType === 'text' && m.text) {
      parts.push(m.text);
    } else if (m.type === 'toolCall') {
      if (m.toolInput !== null) {
        const inputStr =
          typeof m.toolInput === 'string' ? m.toolInput : JSON.stringify(m.toolInput);
        parts.push(inputStr);
      }
      if (m.toolResult) {
        parts.push(m.toolResult);
      }
      if (m.childTree) {
        collectViewText(m.childTree.messages, parts);
      }
    }
  }
}

function getAssistantTextFromTurn(turn: ChatTurnData): string {
  const msgs = turn.agentWorkingTree?.messages ?? [];
  const parts: string[] = [];
  collectViewText(msgs, parts);
  return parts.join('');
}

function formatTime(timestamp?: number): string {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

interface ConversationSearchPanelProps {
  chatTurns: ChatTurnData[];
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  onLocateInFeed: (target: ManagerFeedLocateTarget) => void | Promise<unknown>;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <span>{text}</span>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return (
    <span>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <span key={i} className='text-status-success-success-v2'>{part}</span>
        ) : (
          part
        ),
      )}
    </span>
  );
}

export const ConversationSearchPanel = observer(function ConversationSearchPanel({
  chatTurns,
  query,
  onQueryChange,
  onClose,
  onLocateInFeed,
}: ConversationSearchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const email = '';
  const displayName = email.includes('@') ? email.split('@')[0] : email || 'User';
  const agentName = personalizationStore.roleName || 'Manager';

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items: SearchResultItem[] = [];

    for (const turn of chatTurns) {
      const rawId = String(turn.userMessageId ?? turn.statusMessageId ?? '');
      const messageId = toNumericMessageId(turn.userMessageId ?? turn.statusMessageId);

      if (isNotificationMessage(turn.userMessage)) continue;
      const userText = getTextFromUserMessage(turn.userMessage);
      if (userText && userText.toLowerCase().includes(q)) {
        items.push({
          turnKey: `${rawId}-user`,
          author: displayName,
          role: 'user',
          text: userText,
          timestamp: turn.userMessageTimestamp,
          messageId: messageId ?? undefined,
        });
      }
      const assistantText = getAssistantTextFromTurn(turn);
      if (assistantText && assistantText.toLowerCase().includes(q)) {
        items.push({
          turnKey: `${rawId}-assistant`,
          author: agentName,
          role: 'assistant',
          text: assistantText,
          timestamp: turn.assistantTimestamp,
          messageId: messageId ?? undefined,
        });
      }

      const topicEntries: Array<{ sessionId: string; parentMessageId: string }> = [];
      if (turn.metadata?.topicSessionId) {
        topicEntries.push({
          sessionId: turn.metadata.topicSessionId,
          parentMessageId: String(turn.statusMessageId ?? turn.userMessageId ?? ''),
        });
      }
      if (turn.metadata?.userTopicSessionId) {
        topicEntries.push({
          sessionId: turn.metadata.userTopicSessionId,
          parentMessageId: String(turn.userMessageId ?? turn.statusMessageId ?? ''),
        });
      }
      for (const { sessionId: topicSessionId, parentMessageId } of topicEntries) {
        const topicSession =
          appController.allSessions.find(s => s.id === topicSessionId) ??
          appController.managerProject?.sessions.find(s => s.id === topicSessionId);
        if (!topicSession) continue;
        for (const topicTurn of topicSession.chatTurns) {
          if (isNotificationMessage(topicTurn.userMessage)) continue;
          const topicRawId = String(topicTurn.userMessageId ?? topicTurn.statusMessageId ?? '');

          const topicUserText = getTextFromUserMessage(topicTurn.userMessage);
          if (topicUserText && topicUserText.toLowerCase().includes(q)) {
            items.push({
              turnKey: `topic-${topicSessionId}-${topicRawId}-user`,
              author: displayName,
              role: 'user',
              text: topicUserText,
              timestamp: topicTurn.userMessageTimestamp,
              isReply: true,
              topicMessageId: parentMessageId,
              topicSessionId,
            });
          }
          const topicAssistantText = getAssistantTextFromTurn(topicTurn);
          if (topicAssistantText && topicAssistantText.toLowerCase().includes(q)) {
            items.push({
              turnKey: `topic-${topicSessionId}-${topicRawId}-assistant`,
              author: agentName,
              role: 'assistant',
              text: topicAssistantText,
              timestamp: topicTurn.assistantTimestamp,
              isReply: true,
              topicMessageId: parentMessageId,
              topicSessionId,
            });
          }
        }
      }
    }
    return items;
  }, [query, chatTurns, displayName, agentName]);

  const handleClickResult = (item: SearchResultItem) => {
    if (item.isReply && item.topicMessageId && item.topicSessionId) {
      topicStore.openReplyPanel({
        messageId: item.topicMessageId,
        author: agentName,
        text: item.text,
        isTopic: true,
        topicSessionId: item.topicSessionId,
      });
      return;
    }

    if (item.messageId == null) return;
    void onLocateInFeed(createManagerSearchLocateTarget(item.messageId));
  };

  return (
    <div className='flex flex-col h-full overflow-hidden bg-background-manager-background-v2'>
      <div className='flex items-center justify-between px-4 py-3 shrink-0'>
        <h2 className='text-[14px] font-semibold leading-[22px] text-black-clear-85-v2'>
          {t`Search conversation content`}
        </h2>
        <button
          type='button'
          className='flex items-center justify-center w-6 h-6 rounded hover:bg-black-clear-6-v2 text-black-clear-45-v2 cursor-pointer shrink-0'
          onClick={onClose}
        >
          <ClosureIcon size={14} />
        </button>
      </div>
      <div className='px-4 pb-3 shrink-0'>
        <div className='flex items-center gap-2 h-8 px-3 rounded-[6px] border border-black-clear-10-v2 bg-black-clear-4-v2 focus-within:border-black-clear-25-v2 transition-colors'>
          <SearchIcon size={14} className='text-black-clear-35-v2 shrink-0' />
          <input
            ref={inputRef}
            type='text'
            value={query}
            onChange={e => onQueryChange(e.target.value)}
            placeholder={t`Search…`}
            className='flex-1 bg-transparent text-[13px] leading-[20px] text-black-clear-85-v2 placeholder:text-black-clear-35-v2 outline-none'
          />
        </div>
      </div>
      <div className='flex-1 overflow-y-auto px-4 pb-4 flex flex-col gap-2'>
        {query.trim() === '' ? null : results.length === 0 ? (
          <div className='flex items-center justify-center py-8'>
            <span className='text-[13px] text-black-clear-35-v2'>{t`No results`}</span>
          </div>
        ) : (
          results.map(item => (
            <div
              key={item.turnKey}
              className='flex flex-col gap-1 rounded-[6px] p-3 border-[0.5px] border-border-clear-10-6-v2 bg-background-manager-background-v2 hover:bg-black-clear-4-v2 transition-colors cursor-pointer'
              onClick={() => handleClickResult(item)}
            >
              <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2 min-w-0'>
                  {item.role === 'assistant' ? (
                    <AssistantAvatar
                      name={personalizationStore.roleName}
                      avatarColor={personalizationStore.avatarColor}
                      customAvatar={personalizationStore.customAvatar}
                      size={16}
                      showName={false}
                      useWebp
                    />
                  ) : (
                    <div className='size-4 rounded-full bg-black-clear-15-v2 flex items-center justify-center shrink-0'>
                      <span className='text-[10px] font-semibold text-black-clear-65-v2'>
                        {displayName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <span className='text-[13px] font-semibold leading-[20px] text-black-clear-85-v2 truncate'>
                    {item.author}
                  </span>
                  {item.isReply && (
                    <span className='text-[11px] leading-[16px] text-black-clear-35-v2 shrink-0'>
                      {t`Reply`}
                    </span>
                  )}
                </div>
                {item.timestamp ? (
                  <span className='text-[12px] leading-[18px] text-black-clear-35-v2 shrink-0'>
                    {formatTime(item.timestamp)}
                  </span>
                ) : null}
              </div>
              <div className='text-[13px] leading-[20px] text-black-clear-65-v2 line-clamp-3 break-words'>
                <HighlightText text={item.text} query={query} />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
});
