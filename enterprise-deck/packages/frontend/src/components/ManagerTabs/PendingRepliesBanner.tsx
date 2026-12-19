import { logConvFinish } from '@/components/ChatMessage/components/MessageList/assistant-message/logConvFinish';
import { appController } from '@/models/AppController';
import { topicStore, threadKey, type QuotedMessage } from '@/models/TopicStore';
import type { SessionModel } from '@/models/SessionModel';
import { t } from '@lingui/core/macro';
import { ArrowUpAIcon, ArrowDownAIcon, Chat1Icon, SendToChatIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

export function getReplyMessageCount(session: SessionModel | null | undefined, quotedMessage: QuotedMessage): number {
  let replyTurns: any[] = [];
  if (quotedMessage.isTopic && quotedMessage.topicSessionId) {
    const tSession = appController.allSessions.find(s => s.id === quotedMessage.topicSessionId)
      ?? appController.managerProject?.sessions.find(s => s.id === quotedMessage.topicSessionId);
    replyTurns = tSession?.chatTurns ?? [];
  } else if (quotedMessage.parentMsgId != null) {
    replyTurns = session?.chatTurns.filter(
      turn =>
        turn.metadata?.parentMsgId === quotedMessage.parentMsgId &&
        (turn.metadata?.parentMsgKind ?? undefined) === quotedMessage.kind,
    ) ?? [];
  } else {
    replyTurns = session?.chatTurns.filter(turn => {
      const rid = turn.userMessage?.reply_to?.message_id;
      if (rid == null) return false;
      const ridStr = String(rid);
      return (
        ridStr === quotedMessage.messageId ||
        (quotedMessage.alsoMatchMessageId != null && ridStr === quotedMessage.alsoMatchMessageId)
      );
    }) ?? [];
  }

  let count = 0;
  for (const t of replyTurns) {
    if (t.userMessage) count++;
    const msgs = t.agentWorkingTree?.messages ?? [];
    if (msgs.some((m: any) => m.type === 'view' && m.textType === 'text' && m.text)) {
      count++;
    }
  }
  return count;
}

export const PendingRepliesBanner = observer(function PendingRepliesBanner({
  session,
}: {
  session: SessionModel | null;
}) {
  const [expanded, setExpanded] = useState(false);

  const openPanelKey = topicStore.replyPanelMessage ? threadKey(topicStore.replyPanelMessage) : null;
  const activeNotifications = topicStore.pendingReplyNotifications.filter(n => {
    if (threadKey(n.quotedMessage) === openPanelKey) return false;
    const currentCount = getReplyMessageCount(session, n.quotedMessage);
    return currentCount > n.snapshotTurnCount;
  });

  if (activeNotifications.length === 0) return null;

  const handleOpen = (key: string) => {
    const notification = topicStore.pendingReplyNotifications.find(
      n => threadKey(n.quotedMessage) === key,
    );
    if (notification) {
      const project = session ? appController.getProject(session.projectId) : undefined;
      const workspace = session && project ? project.findWorkspaceBySessionId(session.id) : undefined;
      void logConvFinish('replies_bottom', { session, project, workspace });
      topicStore.openReplyPanel(notification.quotedMessage);
    }
  };

  if (activeNotifications.length === 1) {
    const n = activeNotifications[0];
    return (
      <div className='py-[6px]'>
        <div className='flex flex-col items-start justify-center rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-[4px]'>
          <div className='flex w-full items-center gap-3 rounded-[4px] px-2 py-[6px]'>
            <button
              type='button'
              className='flex min-w-0 flex-1 items-center gap-1 cursor-pointer text-left'
              onClick={() => handleOpen(threadKey(n.quotedMessage))}
            >
              <div className='h-[12px] w-[2px] shrink-0 bg-black-clear-65-v2' />
              <p className='min-w-0 flex-1 truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                <span className='font-medium'>{t`Reply to`} {n.quotedMessage.author} :</span>{' '}
                <span className='text-black-clear-45-v2'>{n.quotedMessage.text}</span>
              </p>
            </button>
            <button
              type='button'
              title={t`Open reply panel`}
              className='flex size-[14px] shrink-0 items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2 cursor-pointer transition-colors'
              onClick={() => handleOpen(threadKey(n.quotedMessage))}
            >
              <SendToChatIcon size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!expanded) {
    return (
      <div className='py-[6px]'>
        <button
          type='button'
          className='flex h-[34px] w-full items-center gap-3 rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 p-2 hover:bg-black-clear-4-v2 transition-colors cursor-pointer'
          onClick={() => setExpanded(true)}
        >
          <div className='flex min-w-0 flex-1 items-center gap-[6px]'>
            <Chat1Icon size={16} className="shrink-0 text-black-clear-85-v2" />
            <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
              {activeNotifications.length} {t`replies to review`}
            </span>
          </div>
          <ArrowUpAIcon size={14} className='shrink-0 text-black-clear-45-v2' />
        </button>
      </div>
    );
  }

  return (
    <div className='py-[6px]'>
      <div className='flex w-full flex-col items-start justify-center gap-[2px] rounded-[6px] border-[0.5px] border-border-clear-10-6-v2 bg-background-feed-AI-background-v2 px-[4px] pt-[8px] pb-[4px]'>
        <button
          type='button'
          className='flex w-full items-center justify-between px-2 pb-[6px] cursor-pointer'
          onClick={() => setExpanded(false)}
        >
          <div className='flex min-w-0 flex-1 items-center gap-[6px]'>
            <Chat1Icon size={16} className="shrink-0 text-black-clear-85-v2" />
            <span className='min-w-0 flex-1 truncate text-left text-[12px] leading-[18px] text-black-clear-85-v2'>
              {activeNotifications.length} {t`replies to review`}
            </span>
          </div>
          <ArrowDownAIcon size={14} className='shrink-0 text-black-clear-45-v2' />
        </button>
        {activeNotifications.map(n => (
          <div
            key={threadKey(n.quotedMessage)}
            className='flex w-full items-center gap-3 rounded-[4px] px-2 py-[6px] hover:bg-black-clear-6-v2 transition-colors'
          >
            <button
              type='button'
              className='flex min-w-0 flex-1 items-center gap-1 cursor-pointer text-left'
              onClick={() => handleOpen(threadKey(n.quotedMessage))}
            >
              <div className='h-[12px] w-[2px] shrink-0 bg-black-clear-65-v2' />
              <p className='min-w-0 flex-1 truncate text-[12px] leading-[18px] text-black-clear-85-v2'>
                <span className='font-medium'>{t`Reply to`} {n.quotedMessage.author} :</span>{' '}
                <span className='text-black-clear-45-v2'>{n.quotedMessage.text}</span>
              </p>
            </button>
            <button
              type='button'
              title={t`Open reply panel`}
              className='flex size-[14px] shrink-0 items-center justify-center text-black-clear-45-v2 hover:text-black-clear-85-v2 cursor-pointer transition-colors'
              onClick={() => handleOpen(threadKey(n.quotedMessage))}
            >
              <SendToChatIcon size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
});
