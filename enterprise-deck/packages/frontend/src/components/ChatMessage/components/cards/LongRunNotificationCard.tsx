import { markdownComponents } from '@/components/MarkdownComponents';
import { resolveManagerTaskSnapshot } from '@/models/managerTaskUtils';
import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import {
  TerminalCompleteIcon,
  TerminalFailureIcon,
  TimeIcon,
} from '@verdent/design/icons';
import type { UserMessageBody } from '@verdent/shared';
import { messageSerializer, normalizeManagerTaskResponseText } from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import React, { useMemo, useState } from 'react';
import { SolidExpandableWithHeader } from '../MessageList/common/SolidExpandableWithHeader';
import { MemoizedMarkdown } from '../MessageList/assistant-message/StreamingMarkdown';
import {
  extractMilestonePhase,
  extractPendingDetail,
  extractTaskResponse,
  getTaskNotificationMeta,
  isApprovalPending,
} from './TaskGroupCard/parseNotification';

type DisplayStatus = 'success' | 'pending' | 'stop' | 'error';

const LongRunCardShell = styled(SolidExpandableWithHeader)`
  --long-run-bar-height: 44px;

  > div {
    border-radius: 12px;
  }
`;

const HeaderSuffix = styled.div`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  margin-left: 12px;
`;

const PhaseBadge = styled.span`
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--color-black-clear-4-v2);
  color: var(--color-black-clear-45-v2);
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
`;

const StatusLabel = styled.span`
  color: var(--color-black-clear-45-v2);
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
`;

const ResponseContent = styled.div`
  max-height: 320px;
  overflow-y: auto;
  padding: 12px;
  border-top: 0.5px solid var(--color-border-clear-10-6-v2);
  color: var(--color-black-clear-65-v2);
  font-size: 14px;
  line-height: 22px;

  p,
  li,
  h1,
  h2,
  h3,
  h4,
  h5,
  h6,
  table,
  th,
  td,
  code,
  pre {
    font-size: 14px;
    line-height: 22px;
  }

  > *:first-child {
    margin-top: 0;
  }

  > *:last-child {
    margin-bottom: 0;
  }
`;

function NotificationStatusIcon({ status }: { status: DisplayStatus }) {
  switch (status) {
    case 'success':
      return <TerminalCompleteIcon size={16} className='text-status-success-success-v2' />;
    case 'error':
    case 'stop':
      return <TerminalFailureIcon size={16} className='text-status-error-error-v2' />;
    case 'pending':
      return <TimeIcon size={16} className='text-status-info-info-v2' />;
  }
}

function useStatusLabel(status: DisplayStatus): string {
  useLingui();
  switch (status) {
    case 'success':
      return t`Completed`;
    case 'error':
      return t`Error`;
    case 'pending':
      return t`Pending`;
    case 'stop':
      return t`Stopped`;
  }
}

function getLongRunPhaseLabel(meta: ReturnType<typeof getTaskNotificationMeta>, text: string) {
  const milestonePhase = meta?.longRun?.milestonePhase ?? extractMilestonePhase(text);
  if (!milestonePhase) return null;

  const verificationPhase = meta?.longRun?.verificationPhase;
  return verificationPhase ? `${milestonePhase} ${verificationPhase}` : milestonePhase;
}

interface LongRunNotificationCardProps {
  userMessage: UserMessageBody;
}

export const LongRunNotificationCard: React.FC<LongRunNotificationCardProps> = observer(
  ({ userMessage }) => {
    const [expanded, setExpanded] = useState(false);

    const meta = getTaskNotificationMeta(userMessage);

    const taskSnapshot = meta ? resolveManagerTaskSnapshot(meta.taskSessionId) : null;
    const title = taskSnapshot?.title ?? meta?.taskSessionId ?? '';

    const { responseContent, phase, displayStatus } = useMemo(() => {
      if (!meta) return { responseContent: null, phase: null, displayStatus: 'pending' as const };
      const text = messageSerializer.userMessageToText(userMessage);
      const raw = extractTaskResponse(text) ?? extractPendingDetail(text);
      // Treat "pending approval" notifications as success (the Task phase
      // reported a success outcome; we are only waiting on the orchestrator).
      const status: DisplayStatus =
        meta.status === 'pending' && isApprovalPending(text) ? 'success' : meta.status;
      return {
        responseContent: raw
          ? normalizeManagerTaskResponseText(raw, {
              source: 'task-notification',
              isTaskNotification: true,
              hasTaskResponse: extractTaskResponse(text) !== null,
            }) || null
          : null,
        phase: getLongRunPhaseLabel(meta, text),
        displayStatus: status,
      };
    }, [meta, userMessage]);

    const label = useStatusLabel(displayStatus);

    if (!meta) return null;

    return (
      <LongRunCardShell
        icon={<NotificationStatusIcon status={displayStatus} />}
        iconSize={16}
        headerClassName='min-h-[var(--long-run-bar-height)] !px-3 !py-1.5'
        labelClassName='!text-[14px] !font-[400] !leading-5 !text-black-clear-85-v2'
        label={title}
        suffix={
          <HeaderSuffix>
            {phase && <PhaseBadge>{phase}</PhaseBadge>}
            <StatusLabel>{label}</StatusLabel>
          </HeaderSuffix>
        }
        hideExpandButton={!responseContent}
        isExpanded={expanded}
        onExpandChange={setExpanded}
        animateOnMount={false}
      >
        {responseContent && (
          <ResponseContent>
            <MemoizedMarkdown content={responseContent} components={markdownComponents} />
          </ResponseContent>
        )}
      </LongRunCardShell>
    );
  },
);
