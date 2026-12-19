import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { RobotIcon } from '@verdent/design/icons';
import { Avatar } from '@verdent/design/v2';
import type { SubagentColor } from '@verdent/main/types';
import type {
  AgentWorkingTreeData,
  ToolCallStatus,
  UserMentionSubagentContent,
} from '@verdent/shared';
import { BUILTIN_SUBAGENT_DISPLAY_NAMES } from '@verdent/shared/constants';
import React, { type CSSProperties, useCallback, useMemo } from 'react';
import { findSubagentsInUserMessage } from '@/components/Chatbox/findChatData';
import {
  AGENT_WORKING_TREE_SCENES,
  type AgentWorkingTreeScene,
} from '@/components/ChatMessage/context/AgentWorkingTreeContext';
import { useChatTurnItem } from '@/components/ChatMessage/context/ChatTurnItemContenxt';
import ShinyText from '@/components/ShinyText';
import { useAnimationEnabled } from '@/contexts/AnimationContext';
import { useChatMessageContext } from '../../../../hooks/useChatMessageContext';
import { ExpandableWithHeader } from '../../common/ExpandableWithHeader';
import type { ToolPropsForName } from '../../hooks/helpers';
import { getSubagentRequests, resolveSubagentName } from './subagentNaming';

function normalizeSubagentColor(color: string | undefined): SubagentColor {
  switch (color) {
    case 'dark-green':
    case 'light-green':
    case 'red-orange':
    case 'amber':
    case 'cyan':
    case 'blue':
    case 'pink':
    case 'purple':
    case 'verdent':
      return color;
    default:
      return 'dark-green';
  }
}

function stripSubagentResultLabel(result: string): string {
  return result.replace(/^\s*\[[^\]\n]+\]\s*/, '').trim();
}

function getSubagentResults(toolResult: string | null | undefined, requestCount: number): string[] {
  if (!toolResult?.trim()) return [];

  const results = toolResult
    .split(/\n\s*---\s*\n/)
    .map(stripSubagentResultLabel)
    .filter(Boolean);

  if (requestCount === 1 || results.length === requestCount) {
    return results;
  }

  return [stripSubagentResultLabel(toolResult)];
}

function createSubagentDetailTree({
  toolId,
  index,
  requestCount,
  result,
  childTree,
}: {
  toolId: string;
  index: number;
  requestCount: number;
  result?: string;
  childTree?: AgentWorkingTreeData;
}): AgentWorkingTreeData {
  const detailId = `${toolId}:${index}:detail`;
  if (childTree) {
    if (requestCount === 1) return childTree;

    const messages = childTree.messages.filter(
      message =>
        (message.type === 'view' || message.type === 'toolCall') &&
        'subagentIndex' in message &&
        message.subagentIndex === index,
    );
    if (messages.length > 0) {
      return {
        ...childTree,
        id: detailId,
        messages,
      };
    }
  }

  return {
    id: detailId,
    todos: [],
    messages: result
      ? [
          {
            id: `${detailId}:content`,
            type: 'view',
            textType: 'text',
            phase: 'final',
            status: 'finished',
            text: result,
          },
        ]
      : [],
  };
}

type SubagentLifecycleStatus = 'preparing' | 'active' | 'updated' | 'done' | 'interrupted';

function getSubagentMessages(
  childTree: AgentWorkingTreeData | undefined,
  index: number,
  requestCount: number,
): AgentWorkingTreeData['messages'] {
  if (!childTree?.messages.length) return [];
  if (requestCount === 1) return childTree.messages;

  return childTree.messages.filter(
    message =>
      (message.type === 'view' || message.type === 'toolCall') &&
      'subagentIndex' in message &&
      message.subagentIndex === index,
  );
}

function getSubagentLifecycleStatus({
  isPreparing,
  isLoading,
  isError,
  messages,
}: {
  isPreparing: boolean;
  isLoading: boolean;
  isError: boolean;
  messages: AgentWorkingTreeData['messages'];
}): SubagentLifecycleStatus {
  if (isPreparing) return 'preparing';

  const hasFinalOutput = messages.some(
    message =>
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.status === 'finished',
  );

  if (hasFinalOutput || (!isLoading && !isError)) return 'done';
  if (isError) return 'interrupted';
  return messages.length > 0 ? 'updated' : 'active';
}

function getSubagentLifecycleLabel(status: SubagentLifecycleStatus): string {
  switch (status) {
    case 'preparing':
      return t`Generating subagent`;
    case 'updated':
    case 'active':
      return t`Working`;
    case 'interrupted':
      return t`Interrupted`;
    case 'done':
      return t`Finished`;
  }
}

function getSubagentToolStatus(
  status: SubagentLifecycleStatus,
  batchStatus: ToolCallStatus,
): ToolCallStatus {
  if (status === 'done') return 'success';
  if (status === 'interrupted') return 'error';
  return batchStatus;
}

function findMentionedSubagent(
  mentions: UserMentionSubagentContent[],
  configuredName: string,
  subagentType: string,
): UserMentionSubagentContent | undefined {
  return mentions.find(
    mention =>
      mention.name === configuredName ||
      (typeof mention.agentType === 'string' && mention.agentType === subagentType),
  );
}

interface AgentToolProps extends ToolPropsForName<'spawn_subagent'> {
  displayNameOverride?: string;
  detailScene?: AgentWorkingTreeScene;
}

const AgentTool: React.FC<AgentToolProps> = React.memo(
  ({ tool, displayNameOverride, detailScene = AGENT_WORKING_TREE_SCENES.SUBAGENT }) => {
    useLingui();
    const { session, workspace } = useChatMessageContext();
    const turn = useChatTurnItem();
    const animationEnabled = useAnimationEnabled();
    const isLoading = tool.toolStatus === 'calling' || tool.toolStatus === 'streaming';
    const isError = tool.toolStatus === 'error';
    const childTree = tool.childTree;
    const input = tool.toolInput as Record<string, unknown> | null | undefined;
    const isPreparing = tool.toolStatus === 'streaming' && input == null;
    const requests = useMemo(() => getSubagentRequests(input), [input]);
    const results = useMemo(
      () => getSubagentResults(tool.toolResult, requests.length),
      [requests.length, tool.toolResult],
    );
    const mentionedSubagents = useMemo(
      () => findSubagentsInUserMessage(turn?.userMessage ?? undefined),
      [turn?.userMessage],
    );
    const agentEntries = useMemo(
      () =>
        requests.map((request, index) => {
          const configuredName =
            displayNameOverride ||
            (requests.length === 1 ? tool.displayName : undefined) ||
            BUILTIN_SUBAGENT_DISPLAY_NAMES[request.subagentType] ||
            request.subagentType ||
            'Subagent';
          const mentionedSubagent = findMentionedSubagent(
            mentionedSubagents,
            configuredName,
            request.subagentType,
          );
          return {
            id: `${tool.id}:${index}`,
            configuredName,
            mentionedSubagent,
            label:
              mentionedSubagent?.name ||
              (displayNameOverride
                ? displayNameOverride
                : isPreparing
                  ? t`Subagent`
                  : resolveSubagentName({
                      generatedName: request.generatedName,
                      task: request.task,
                      configuredName,
                    })),
            status: getSubagentLifecycleStatus({
              isPreparing,
              isLoading,
              isError,
              messages: getSubagentMessages(childTree, index, requests.length),
            }),
          };
        }),
      [
        childTree,
        displayNameOverride,
        isError,
        isLoading,
        isPreparing,
        mentionedSubagents,
        requests,
        tool.displayName,
        tool.id,
      ],
    );

    const handleOpenDetail = useCallback(
      async (index: number) => {
        const entry = agentEntries[index];
        const request = requests[index];
        if (!entry || !request) return;

        const detailTree = createSubagentDetailTree({
          toolId: tool.id,
          index,
          requestCount: requests.length,
          result: results[index],
          childTree,
        });

        await workspace.layout.openSubagentEditorTab(
          {
            toolReqId: requests.length === 1 ? tool.id : entry.id,
            parentToolReqId: tool.id,
            subagentIndex: index,
            sessionId: session.id,
            subagentName: entry.label,
            workingTree: detailTree,
            scene: detailScene,
            toolStatus: getSubagentToolStatus(entry.status, tool.toolStatus),
          },
          { fileTreeVisible: false },
        );
      },
      [
        agentEntries,
        childTree,
        detailScene,
        requests,
        results,
        session.id,
        tool.id,
        tool.toolStatus,
        workspace.layout,
      ],
    );

    return (
      <div className='w-full'>
        <div className='flex min-w-0 flex-col' style={{ gap: 'var(--tool-row-item-gap, 8px)' }}>
          {agentEntries.map((entry, index) => (
            <div
              key={entry.id}
              className={animationEnabled && isLoading ? 'streaming-segment-fade' : undefined}
              style={
                animationEnabled && isLoading
                  ? ({
                      '--streaming-segment-delay': `${Math.min(index * 100, 400)}ms`,
                    } as CSSProperties)
                  : undefined
              }
            >
              <ExpandableWithHeader
                defaultIcon={
                  entry.mentionedSubagent ? (
                    <Avatar
                      name={entry.mentionedSubagent.name}
                      color={normalizeSubagentColor(entry.mentionedSubagent.color)}
                      size={14}
                      radius={2}
                      fontSize={7}
                    />
                  ) : (
                    <RobotIcon
                      size={14}
                      className='shrink-0 text-black-clear-55-v2'
                      aria-hidden='true'
                    />
                  )
                }
                renderLabel={() =>
                  entry.status === 'preparing' ||
                  entry.status === 'active' ||
                  entry.status === 'updated' ? (
                    <ShinyText className='text-[14px] font-normal leading-5'>
                      {entry.status === 'preparing' ? (
                        <span className='whitespace-nowrap'>
                          {getSubagentLifecycleLabel(entry.status)}
                        </span>
                      ) : (
                        <span className='inline-flex items-center gap-1 whitespace-nowrap'>
                          <span className='shrink-0'>{entry.label}</span>
                          <span className='shrink-0'>
                            {getSubagentLifecycleLabel(entry.status)}
                          </span>
                        </span>
                      )}
                    </ShinyText>
                  ) : (
                    <span className='inline-flex items-center gap-1 whitespace-nowrap'>
                      <span className='shrink-0 text-black-clear-85-v2'>{entry.label}</span>
                      {entry.status === 'interrupted' && (
                        <span
                          className='size-1 shrink-0 rounded-full bg-danger-500'
                          aria-hidden='true'
                        />
                      )}
                      <span className='shrink-0 text-black-clear-45-v2'>
                        {getSubagentLifecycleLabel(entry.status)}
                      </span>
                    </span>
                  )
                }
                disabled={entry.status === 'preparing'}
                expanded={false}
                onExpandChange={() => void handleOpenDetail(index)}
              />
            </div>
          ))}
        </div>
      </div>
    );
  },
);

export default AgentTool;
