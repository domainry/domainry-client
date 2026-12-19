import React from 'react';

import { ActivityRow } from '../common/ActivityRow';
import { DeferredRenderBoundary } from '../common/DeferredRenderBoundary';
import { ToolExpandDisplay } from '../tools/ToolExpandDisplay';
import {
  type AgentWorkingTreeViewProps,
  areAgentWorkingTreeViewPropsEqual,
} from './AgentWorkingTreeView.memo';
import { groupConsecutiveReadonlyTools } from './groupConsecutiveReadonlyTools';
import { shouldHideKnowledgeProgressMessage } from './knowledgeProcessPresentation';
import { mergeDuplicateFileEditTools } from './mergeDuplicateFileEditTools';
import { mergeDuplicateTodoTools } from './mergeDuplicateTodoTools';
import { ReadonlyGroupContent } from './ReadonlyGroupCard';
import { RunningSteerMessageItem } from './RunningSteerMessageItem';
import { hasRenderableThinkingContent } from './turnRunState';
import { WorkingInfoItem } from './WorkingInfoItem';
import { WorkingTreeMessageItem } from './WorkingTreeMessageItem';

const DEFERRED_TRACE_BASE_DELAY_MS = 80;
const DEFERRED_TRACE_STEP_MS = 18;
const DEFERRED_TRACE_MAX_DELAY_MS = 700;

export const AgentWorkingTreeView: React.FC<AgentWorkingTreeViewProps> = React.memo(
  ({
    tree,
    layout = 'trace',
    foldedIds,
    renderPolicy,
    autoCollapse = false,
    live = false,
    showTrailingSteerLoading = false,
    onRetry,
    hideReplyControls = false,
    onReply,
  }) => {
    const visibleMessages = mergeDuplicateTodoTools(
      mergeDuplicateFileEditTools(tree.messages),
      tree.todos ?? [],
    );

    // Find the last index for each retry type to freeze older timers
    const lastRetryIndex: Record<string, number> = {};
    visibleMessages.forEach((msg, i) => {
      if (
        msg.type === 'workingInfo' &&
        (msg.info.type === 'retry_by_err' || msg.info.type === 'retry_by_network')
      ) {
        lastRetryIndex[msg.info.type] = i;
      }
    });

    const treeScopedKey = (id: string) => `${tree.id}:${id}`;

    const renderMessage = (
      msg: (typeof tree.messages)[number],
      i: number,
      forceToolLoading = false,
    ) => {
      if (shouldHideKnowledgeProgressMessage(visibleMessages, i)) {
        return null;
      }
      if (
        msg.type === 'view' &&
        msg.textType === 'thinking' &&
        !hasRenderableThinkingContent(msg.text)
      ) {
        return null;
      }

      const isFolded = foldedIds?.has(msg.id) ?? false;
      if (isFolded) {
        return null;
      }

      let content: React.ReactNode = null;
      if (msg.type === 'view') {
        // Some providers do not emit the final frame for a thinking segment
        // before the next timeline item arrives. Once a newer item exists,
        // this segment is historical and must stop presenting as active.
        const effectiveMessage =
          msg.textType === 'thinking' &&
          msg.status === 'streaming' &&
          i < visibleMessages.length - 1
            ? { ...msg, status: 'finished' as const }
            : msg;
        content = (
          <WorkingTreeMessageItem
            key={treeScopedKey(msg.id)}
            message={effectiveMessage}
            thinkingTurnScopeId={tree.id}
            hideReplyControls={hideReplyControls}
            onReply={onReply}
          />
        );
      } else if (msg.type === 'toolCall') {
        content = (
          <div data-tool-id={msg.id}>
            <ToolExpandDisplay tool={msg} forceLoading={forceToolLoading} />
          </div>
        );
      } else if (msg.type === 'workingInfo') {
        const isLatest =
          msg.info.type === 'retry_by_err' || msg.info.type === 'retry_by_network'
            ? lastRetryIndex[msg.info.type] === i
            : true;
        content = (
          <WorkingInfoItem
            key={treeScopedKey(msg.id)}
            message={msg}
            isLatest={isLatest}
            onRetry={onRetry}
          />
        );
      } else if (msg.type === 'userSteer') {
        content = (
          <RunningSteerMessageItem
            key={treeScopedKey(msg.id)}
            message={msg}
            isActivelyStreaming={showTrailingSteerLoading && i === visibleMessages.length - 1}
          />
        );
      }

      if (!content) return null;

      return (
        <ActivityRow
          key={treeScopedKey(msg.id)}
          normalizeChildPadding={layout === 'trace' || layout === 'content'}
          style={layout === 'content' ? { paddingBlock: 0 } : undefined}
        >
          {content}
        </ActivityRow>
      );
    };

    const indexById = new Map(visibleMessages.map((msg, index) => [msg.id, index]));
    const renderItems = groupConsecutiveReadonlyTools(visibleMessages, { liveTail: live });
    let deferredIndex = 0;

    const withDeferBoundary = (id: string, node: React.ReactNode) => {
      const shouldDefer =
        renderPolicy?.mode === 'deferred-trace' && !renderPolicy.visibleMessageIds.has(id);
      if (!shouldDefer) {
        return node;
      }
      const delayMs = Math.min(
        DEFERRED_TRACE_MAX_DELAY_MS,
        DEFERRED_TRACE_BASE_DELAY_MS + deferredIndex * DEFERRED_TRACE_STEP_MS,
      );
      deferredIndex += 1;
      return (
        <DeferredRenderBoundary
          key={treeScopedKey(id)}
          boundaryKey={treeScopedKey(id)}
          idle
          idleDelayMs={delayMs}
          keepMountedAfterReveal
        >
          {node}
        </DeferredRenderBoundary>
      );
    };

    return (
      <div
        data-agent-working-tree
        className={`flex flex-col flex-1 min-w-0 w-full ${layout === 'content' ? 'gap-2' : ''}`}
        style={
          layout === 'trace'
            ? ({
                '--tool-row-block-padding': '6px',
                '--tool-row-item-gap': '12px',
              } as React.CSSProperties)
            : ({ '--tool-row-item-gap': '8px' } as React.CSSProperties)
        }
      >
        {renderItems.map(item => {
          if (item.kind === 'single') {
            const node = renderMessage(
              item.message,
              indexById.get(item.message.id) ?? 0,
              item.forceLoading,
            );
            if (!node) return null;
            return withDeferBoundary(item.message.id, node);
          }

          if (item.kind === 'liveReadonlyGroup') {
            const members = item.currentMember
              ? [...item.previousMembers, item.currentMember]
              : item.previousMembers;
            return withDeferBoundary(
              item.id,
              <ActivityRow
                key={item.id}
                normalizeChildPadding
                style={layout === 'content' ? { paddingBlock: 0 } : undefined}
              >
                <ReadonlyGroupContent
                  members={members}
                  thinkingTurnScopeId={tree.id}
                  isLive
                  currentMember={item.currentMember}
                />
              </ActivityRow>,
            );
          }

          // Exploration group: hide members the caller folded away.
          const visibleMembers = item.members.filter(
            member => !(foldedIds?.has(member.message.id) ?? false),
          );
          if (visibleMembers.length === 0) return null;
          const visibleTools = visibleMembers
            .filter(member => member.type === 'tool')
            .map(member => member.message);
          if (visibleTools.length === 0) {
            // No read-only tool left after folding: replay members standalone.
            return visibleMembers.map(member => {
              const node = renderMessage(member.message, indexById.get(member.message.id) ?? 0);
              if (!node) return null;
              return withDeferBoundary(member.message.id, node);
            });
          }
          return withDeferBoundary(
            item.id,
            <ActivityRow
              key={treeScopedKey(item.id)}
              normalizeChildPadding
              style={layout === 'content' ? { paddingBlock: 0 } : undefined}
            >
              <ReadonlyGroupContent members={visibleMembers} thinkingTurnScopeId={tree.id} />
            </ActivityRow>,
          );
        })}
      </div>
    );
  },
  areAgentWorkingTreeViewPropsEqual,
);
