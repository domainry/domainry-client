import { plural, t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { ScrollShadow } from '@verdent/design';
import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import React, { type CSSProperties, useCallback, useLayoutEffect, useRef, useState } from 'react';

import ShinyText from '@/components/ShinyText';
import { getToolDisplayName } from '@/utils/tools';
import { ActivityRow } from '../common/ActivityRow';
import { ExpandableWithHeader } from '../common/ExpandableWithHeader';
import { ToolExpandDisplay } from '../tools/ToolExpandDisplay';
import { getEditedFilePaths } from './editedFilePaths';
import type { ExplorationGroupMember } from './groupConsecutiveReadonlyTools';
import { readonlyToolCategory } from './groupConsecutiveReadonlyTools';
import { ThinkingBlock } from './ThinkingBlock';
import { toolCallActivityActions } from './toolCallActivityActions';

interface ReadonlyGroupContentProps {
  members: ExplorationGroupMember[];
  thinkingTurnScopeId: string;
  isLive?: boolean;
  currentMember?: ExplorationGroupMember;
}

interface CategoryCounts {
  fileExploration: number;
  skill: number;
  mode: number;
  edit: number;
  hiddenEditLabel?: string;
  command: number;
  web: number;
  mcp: number;
}

// Six compact rows and half of the next row.
const EXPANDED_LIST_MAX_HEIGHT = 195;

export function countCategories(members: ExplorationGroupMember[]): CategoryCounts {
  const counts: CategoryCounts = {
    fileExploration: 0,
    skill: 0,
    mode: 0,
    edit: 0,
    command: 0,
    web: 0,
    mcp: 0,
  };
  // The "edit" bucket is a file count, not a call count: an apply_patch can
  // touch several files in one call, and repeated edits to the same file must
  // collapse. Every other category counts individual tool calls.
  const editedFiles = new Set<string>();
  for (const member of members) {
    if (member.type === 'thinking') continue;
    const actions = toolCallActivityActions(member.message);
    if (actions.some(action => action.kind === 'edit')) {
      const input = member.message.toolInput;
      if (member.message.displayName && input && typeof input === 'object' && 'redacted' in input && input.redacted === true) {
        counts.hiddenEditLabel = member.message.displayName;
        continue;
      }
      const paths = getEditedFilePaths(member.message);
      if (paths.length === 0) {
        // Keep an unresolved edit visible in the summary without inflating it.
        editedFiles.add(member.message.id);
      } else {
        for (const path of paths) editedFiles.add(path);
      }
    }
    counts.fileExploration += actions.filter(
      action => action.kind === 'read' || action.kind === 'search' || action.kind === 'listFiles',
    ).length;
    if (actions.some(action => action.kind === 'command')) {
      counts.command = 1;
    }
    for (const category of ['skill', 'mode', 'web', 'mcp'] as const) {
      counts[category] += actions.filter(action => action.kind === category).length;
    }
  }
  counts.edit = editedFiles.size;
  return counts;
}

function liveActivityLabel(member?: ExplorationGroupMember): string {
  if (!member || member.type === 'thinking') return '';
  const category = readonlyToolCategory(member.message);
  const explicitLabel = member.message.displayName?.trim();
  if (explicitLabel) return explicitLabel;
  if (category === 'edit') {
    return t`Editing Files`;
  }
  if (category === 'mcp') {
    return t`Using a connected tool`;
  }
  const toolLabel = getToolDisplayName(member.message.toolName);
  if (toolLabel !== member.message.toolName) return toolLabel;
  switch (category) {
    case 'read':
      return t`Reading Files`;
    case 'search':
      return t`Searching Files`;
    case 'skill':
      return t`Reading Skill`;
    case 'mode':
      return t`Planning…`;
    case 'command':
      return t`Running Command`;
    case 'web':
      return t`Browsing the web`;
    default:
      return toolLabel;
  }
}

const LiveActivityLabel: React.FC<{ member: ExplorationGroupMember }> = ({ member }) => {
  if (member.type === 'thinking') return null;
  return <>{liveActivityLabel(member)}</>;
};

/** Build the provider-independent activity summary without counting thinking blocks. */
function useSummaryText(counts: CategoryCounts, total: number): string {
  useLingui();
  const parts: string[] = [];
  if (counts.fileExploration > 0) {
    parts.push(t`Explored files`);
  }
  if (counts.command > 0) {
    parts.push(t`Ran commands`);
  }
  if (counts.skill > 0) {
    parts.push(plural(counts.skill, { one: 'Read # skill', other: 'Read # skills' }));
  }
  if (counts.mode > 0) {
    parts.push(plural(counts.mode, { one: 'Changed mode', other: 'Changed mode # times' }));
  }
  if (counts.hiddenEditLabel) {
    parts.push(counts.hiddenEditLabel);
  } else if (counts.edit > 0) {
    parts.push(plural(counts.edit, { one: 'Edited a file', other: 'Edited # files' }));
  }
  if (counts.web > 0) {
    parts.push(t`Searched the web`);
  }
  if (counts.mcp > 0) {
    parts.push(plural(counts.mcp, { one: 'Invoked MCP # time', other: 'Invoked MCP # times' }));
  }
  return parts.join(' · ') || t`Ran ${total} steps`;
}

/**
 * Inner summary card for a run of consecutive read-only tool calls, e.g.
 * "Explored files · Ran commands". Expanding reveals each tool's
 * full standalone card while thinking blocks remain inline.
 */
const ReadonlyToolSummaryCard: React.FC<ReadonlyGroupContentProps> = React.memo(
  ({ members, thinkingTurnScopeId, isLive = false, currentMember }) => {
    const [expanded, setExpanded] = useState(false);
    const expandedListRef = useRef<HTMLDivElement>(null);
    const expandedListContentRef = useRef<HTMLDivElement>(null);
    const shouldFollowLatestRef = useRef(true);
    const hasExpandedRef = useRef(false);
    const nextExpandedScrollTargetRef = useRef<'first' | 'latest' | null>(null);
    const [hasExpandedListOverflow, setHasExpandedListOverflow] = useState(false);
    const updateExpandedListOverflow = useCallback(() => {
      const element = expandedListRef.current;
      setHasExpandedListOverflow(Boolean(element && element.scrollHeight > element.clientHeight + 1));
    }, []);
    const counts = countCategories(members);
    const summary = useSummaryText(counts, members.length);
    const visibleCurrentMember = currentMember;
    const latestToolMember = [...members]
      .reverse()
      .find(
        (member): member is Extract<ExplorationGroupMember, { type: 'tool' }> =>
          member.type === 'tool',
      );
    const liveLabelMember =
      visibleCurrentMember?.type === 'tool' ? visibleCurrentMember : latestToolMember;

    useLayoutEffect(() => {
      if (!expanded) {
        setHasExpandedListOverflow(false);
        return;
      }

      const element = expandedListRef.current;
      if (!element) return;

      const scrollToLatest = () => {
        if (!shouldFollowLatestRef.current) return;
        element.scrollTop = element.scrollHeight;
      };
      const stopFollowingLatest = () => {
        shouldFollowLatestRef.current = false;
      };
      const requestedScrollTarget = nextExpandedScrollTargetRef.current;
      nextExpandedScrollTargetRef.current = null;
      if (requestedScrollTarget === 'first') {
        element.scrollTop = 0;
      } else {
        scrollToLatest();
      }
      updateExpandedListOverflow();

      const content = expandedListContentRef.current;
      const observer =
        content && typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              updateExpandedListOverflow();
              scrollToLatest();
            })
          : null;
      if (content && observer) {
        observer.observe(content);
      }
      // Capture intent before a nested card click can resize the observed content.
      window.addEventListener('wheel', stopFollowingLatest, { passive: true });
      window.addEventListener('pointerdown', stopFollowingLatest, { passive: true });
      window.addEventListener('touchmove', stopFollowingLatest, { passive: true });

      return () => {
        observer?.disconnect();
        window.removeEventListener('wheel', stopFollowingLatest);
        window.removeEventListener('pointerdown', stopFollowingLatest);
        window.removeEventListener('touchmove', stopFollowingLatest);
      };
    }, [expanded, members.length, updateExpandedListOverflow]);

    return (
      <div data-testid='readonly-tool-group'>
        <ExpandableWithHeader
          defaultIcon={null}
          renderLabel={isExpanded => {
            const labelColor = isExpanded ? 'text-black-clear-65-v2' : 'text-black-clear-45-v2';

            if (!isLive) {
              return <span className={labelColor}>{summary}</span>;
            }

            const activityLabel = liveLabelMember ? (
              <LiveActivityLabel
                key={`${liveLabelMember.type}:${liveLabelMember.message.id}`}
                member={liveLabelMember}
              />
            ) : (
              summary
            );
            const currentToolOwnsExpandedLoading =
              isExpanded && visibleCurrentMember?.type === 'tool';
            return currentToolOwnsExpandedLoading ? (
              <span className={labelColor}>{activityLabel}</span>
            ) : (
              <ShinyText
                className={labelColor}
                brightness={isExpanded ? 0.65 : 0.45}
                pixelsPerSecond={140}
              >
                {activityLabel}
              </ShinyText>
            );
          }}
          expanded={expanded}
          onExpandChange={nextExpanded => {
            if (nextExpanded) {
              const shouldAnchorFirst = !hasExpandedRef.current && !isLive;
              nextExpandedScrollTargetRef.current = shouldAnchorFirst ? 'first' : 'latest';
              shouldFollowLatestRef.current = !shouldAnchorFirst;
              hasExpandedRef.current = true;
            }
            setExpanded(nextExpanded);
          }}
          showDefaultIcon={false}
          alwaysShowExpandIndicator
        >
          <div
            className='readonly-tool-group-content'
            style={
              {
                paddingTop: '3px',
                '--tool-row-block-padding': '3px',
                '--tool-row-item-gap': '6px',
              } as CSSProperties
            }
          >
            <ScrollShadow
              ref={expandedListRef}
              data-testid='readonly-tool-group-scroll'
              hideScrollBar
              isEnabled={hasExpandedListOverflow}
              orientation='vertical'
              size={20}
              className='overflow-x-hidden overscroll-contain'
              style={{ maxHeight: EXPANDED_LIST_MAX_HEIGHT }}
            >
              <div ref={expandedListContentRef} className='flex flex-col'>
                {members.map((member, index) =>
                  member.type === 'tool' ? (
                    <ActivityRow
                      key={member.message.id}
                      data-tool-id={member.message.id}
                      normalizeChildPadding
                      style={index === members.length - 1 ? { paddingBottom: 0 } : undefined}
                    >
                      <ToolExpandDisplay
                        tool={member.message}
                        forceLoading={
                          isLive &&
                          currentMember?.type === 'tool' &&
                          currentMember.message.id === member.message.id
                        }
                      />
                    </ActivityRow>
                  ) : (
                    <ActivityRow
                      key={member.message.id}
                      normalizeChildPadding
                      style={index === members.length - 1 ? { paddingBottom: 0 } : undefined}
                    >
                      <ThinkingBlock
                        content={member.message.text}
                        status={
                          isLive &&
                          currentMember?.type === 'thinking' &&
                          currentMember.message.id === member.message.id
                            ? member.message.status
                            : 'finished'
                        }
                        thinkingId={member.message.id}
                        turnScopeId={thinkingTurnScopeId}
                        startAt={member.message.startAt}
                        endAt={member.message.endAt}
                      />
                    </ActivityRow>
                  ),
                )}
              </div>
            </ScrollShadow>
          </div>
        </ExpandableWithHeader>
      </div>
    );
  },
);

export const ReadonlyGroupContent: React.FC<ReadonlyGroupContentProps> = React.memo(props => (
  <ReadonlyToolSummaryCard {...props} />
));
