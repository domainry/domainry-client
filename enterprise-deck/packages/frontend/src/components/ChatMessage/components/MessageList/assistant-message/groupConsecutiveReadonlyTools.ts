import { classifyShellActions } from '@/utils/shellCommandExplain';
import {
  type AgentWorkingTreeData,
  type AgentWorkingTreeToolCallMessage,
  type AgentWorkingTreeViewMessage,
  isInteractiveToolName,
} from '@verdent/shared';

type WorkingTreeMessage = AgentWorkingTreeData['messages'][number];

/** Category buckets used to build the aggregated summary label. */
export type ReadonlyToolCategory =
  | 'read'
  | 'search'
  | 'skill'
  | 'mode'
  | 'edit'
  | 'command'
  | 'web'
  | 'mcp';

/** Read-only tool names, grouped by the summary category they contribute to. */
const READONLY_TOOL_CATEGORIES: Record<string, ReadonlyToolCategory> = {
  // Read
  file_read: 'read',
  batch_file_read: 'read',
  view_image: 'read',
  // Search
  glob: 'search',
  grep: 'search',
  grep_content: 'search',
  grep_file: 'search',
  list_dir: 'search',
  // Skill
  skill: 'skill',
  // Mode
  activate_plan_mode: 'mode',
  exit_plan_mode: 'mode',
  // Edit
  file_edit: 'edit',
  file_edit_parallel: 'edit',
  multiedit: 'edit',
  apply_patch: 'edit',
  file_write: 'edit',
  // Command
  bash: 'command',
  bash_background: 'command',
  run_shell_command: 'command',
  // Web
  web_search: 'web',
  web_fetch: 'web',
  open_in_browser: 'web',
  web_open_in_browser: 'web',
  browser_open: 'web',
  browser_list_tabs: 'web',
  browser_screenshot: 'web',
  browser_eval: 'web',
  browser_input: 'web',
  browser_observe: 'web',
  browser_console: 'web',
  browser_network: 'web',
};

/** Primary or interactive tools whose completed output must stay in the feed. */
const STANDALONE_TOOL_NAMES = new Set(['ask_user_confirmation',
'bash_background',
'clarification_tool',
'codex_plan',
'mcp_auth',
'mcp_authorization',
'mcp_authorization_tool',
'submit_plan',
'todo_update']);

/** A single, standalone message rendered as-is. */
export interface SingleTreeRenderItem {
  kind: 'single';
  message: WorkingTreeMessage;
  forceLoading?: boolean;
}

/**
 * A member of an exploration group: either a finished read-only tool call or a
 * finished thinking block. Members are kept in original order so expanding the
 * card replays the run faithfully.
 */
export type ExplorationGroupMember =
  | { type: 'tool'; message: AgentWorkingTreeToolCallMessage }
  | { type: 'thinking'; message: AgentWorkingTreeViewMessage };

/**
 * A run of completed read-only activity rendered as one collapsed card. The
 * run can contain consecutive tool calls and thinking blocks, or one shell
 * call that expands into multiple static semantic actions.
 */
export interface ReadonlyGroupRenderItem {
  kind: 'readonlyGroup';
  /** Stable key derived from the first member message id. */
  id: string;
  /** Members in original order (tool calls + thinking blocks). */
  members: ExplorationGroupMember[];
  /** Groupable read-only tool calls only, for the summary counts. */
  toolMessages: AgentWorkingTreeToolCallMessage[];
  /**
   * Accumulated elapsed time in ms across the run: thinking-block durations plus
   * tool execution durations. 0 when no member carries usable timestamps.
   */
  elapsedMs: number;
}

/** A live trailing run rendered by the same stable container as its completed group. */
export interface LiveReadonlyGroupRenderItem {
  kind: 'liveReadonlyGroup';
  /** Stable for the lifetime of the run so disclosure state survives tool switches. */
  id: string;
  /** Completed members that remain available when the live group is expanded. */
  previousMembers: ExplorationGroupMember[];
  /**
   * The currently running member. Undefined means the previous tool completed
   * and the agent is thinking before the next activity arrives.
   */
  currentMember?: ExplorationGroupMember;
}

export type TreeRenderItem =
  | SingleTreeRenderItem
  | ReadonlyGroupRenderItem
  | LiveReadonlyGroupRenderItem;

export interface GroupReadonlyToolsOptions {
  liveTail?: boolean;
}

/**
 * MCP tool calls (`mcp_<server>_<tool>`) collapse into the exploration run like
 * the built-in read-only tools. Authorization / interactive MCP cards must stay
 * standalone so the user can still act on them, so they are excluded here.
 */
function isGroupableMcpToolName(toolName: string): boolean {
  if (!toolName.startsWith('mcp_')) return false;
  // `mcp_auth` / `mcp_authorization` / `mcp_authorization_tool` are auth cards.
  if (toolName.startsWith('mcp_auth')) return false;
  if (isInteractiveToolName(toolName)) return false;
  return true;
}

/**
 * A tool call is eligible for grouping only when it is a finished, top-level
 * read-only operation with no pending user action. In-flight / awaiting-approval
 * / subagent calls stay standalone so the user can see or act on them immediately.
 */
function isReadonlyToolCandidate(
  message: WorkingTreeMessage,
): message is AgentWorkingTreeToolCallMessage {
  if (message.type !== 'toolCall') return false;
  if (!readonlyToolCategory(message)) return false;
  // Subagent tool (has a nested tree) keeps its own expandable card.
  if (message.childTree) return false;
  // Interactive / awaiting approval must remain visible on its own.
  if (message.userPendingStatus === 'pending') return false;
  const isGenericSummaryTool = !(
    message.toolName.toLowerCase() in READONLY_TOOL_CATEGORIES
  );
  // Failed generic calls keep their inline status and any recovery entry point visible.
  if (isGenericSummaryTool && message.toolStatus === 'error') return false;
  // Browser automation captures screenshots for the model after most actions,
  // but the feed presents those calls as process-only status rows.
  const normalizedToolName = message.toolName.toLowerCase();
  const isBrowserAutomationTool = normalizedToolName.startsWith('browser_');
  const isProcessOnlyVisualTool = isBrowserAutomationTool || normalizedToolName === 'view_image';
  // Other visual results are primary feed content rather than process metadata.
  if (!isProcessOnlyVisualTool && (message.toolResultImages?.length ?? 0) > 0) {
    return false;
  }
  return true;
}

function isGroupableReadonly(
  message: WorkingTreeMessage,
): message is AgentWorkingTreeToolCallMessage {
  if (!isReadonlyToolCandidate(message)) return false;
  // Still running calls should not be hidden behind a completed summary.
  return message.toolStatus !== 'streaming' && message.toolStatus !== 'calling';
}

/**
 * A finished thinking block is folded into the surrounding exploration run so
 * the "read tools + thinking" sequence collapses into a single summary card.
 * Streaming thinking stays standalone so the live indicator remains visible.
 */
function isGroupableThinking(
  message: WorkingTreeMessage,
): message is AgentWorkingTreeViewMessage {
  return (
    message.type === 'view' &&
    message.textType === 'thinking' &&
    message.status === 'finished'
  );
}

function isThinkingMessage(
  message: WorkingTreeMessage,
): message is AgentWorkingTreeViewMessage {
  return message.type === 'view' && message.textType === 'thinking';
}

function toExplorationMember(message: WorkingTreeMessage): ExplorationGroupMember | null {
  if (message.type === 'toolCall') {
    return { type: 'tool', message };
  }
  if (message.type === 'view' && message.textType === 'thinking') {
    return { type: 'thinking', message };
  }
  return null;
}

function isLiveCurrentMember(message: WorkingTreeMessage): boolean {
  return (
    isReadonlyToolCandidate(message) ||
    (message.type === 'view' && message.textType === 'thinking')
  );
}

function isRunningMember(message: WorkingTreeMessage): boolean {
  if (message.type === 'toolCall') {
    return message.toolStatus === 'streaming' || message.toolStatus === 'calling';
  }
  return (
    message.type === 'view' &&
    message.textType === 'thinking' &&
    message.status !== 'finished'
  );
}

/** Resolve the summary category for a groupable tool message. */
export function readonlyToolCategory(
  message: AgentWorkingTreeToolCallMessage,
): ReadonlyToolCategory | null {
  const toolName = message.toolName.toLowerCase();
  const knownCategory = READONLY_TOOL_CATEGORIES[toolName];
  if (knownCategory) return knownCategory;
  if (
    STANDALONE_TOOL_NAMES.has(toolName) ||
    isInteractiveToolName(toolName) ||
    toolName.includes('agent') ||
    toolName.includes('spawn') ||
    toolName.includes('todo')
  ) {
    return null;
  }
  if (isGroupableMcpToolName(toolName)) return 'mcp';
  if (toolName.includes('web_fetch') || toolName.includes('web_search')) return 'web';
  if (toolName.includes('read')) return 'read';
  if (toolName.includes('search') || toolName.includes('grep')) return 'search';
  if (toolName.includes('write') || toolName.includes('edit') || toolName.includes('patch')) {
    return 'edit';
  }
  // Completed text-only integration and fallback tools use the same concise
  // command summary as shell calls. Their original detail remains expandable.
  return 'command';
}

/** Elapsed ms between two ISO timestamps; 0 when missing or invalid. */
function durationMs(startAt?: string, endAt?: string): number {
  if (!startAt || !endAt) return 0;
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return end - start;
}

/** Keep grouping stable when providers batch several visible actions into one shell call. */
function hasMultipleShellActivities(message: AgentWorkingTreeToolCallMessage): boolean {
  const toolName = message.toolName.toLowerCase();
  if (toolName !== 'bash' && toolName !== 'run_shell_command' && toolName !== 'tool_bash') {
    return false;
  }
  const input = message.toolInput;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const commandValue = 'command' in input ? input.command : 'cmd' in input ? input.cmd : undefined;
  return typeof commandValue === 'string' && classifyShellActions(commandValue).length >= 2;
}

function shouldCreateGroup(members: readonly ExplorationGroupMember[]): boolean {
  const toolMembers = members.filter(
    (member): member is Extract<ExplorationGroupMember, { type: 'tool' }> =>
      member.type === 'tool',
  );
  const toolCount = toolMembers.length;
  const hasThinking = members.some(member => member.type === 'thinking');
  const firstToolInput = toolMembers[0]?.message.toolInput;
  const firstToolHasPreviewRoutes =
    firstToolInput !== null &&
    typeof firstToolInput === 'object' &&
    'routes' in firstToolInput &&
    Array.isArray(firstToolInput.routes);
  // A successful web preview opens automatically and its completed tool row is
  // process metadata, so collapse it immediately instead of leaving a redundant
  // standalone card after the preview appears.
  const isSuccessfulWebPreview =
    toolCount === 1 &&
    (toolMembers[0].message.toolName === 'web_open_in_browser' ||
      (toolMembers[0].message.toolName === 'open_in_browser' &&
        firstToolHasPreviewRoutes)) &&
    toolMembers[0].message.toolStatus === 'success';
  const isMultiActivityShellCall =
    toolCount === 1 && hasMultipleShellActivities(toolMembers[0].message);
  return (
    toolCount >= 2 ||
    (toolCount === 1 && hasThinking) ||
    isMultiActivityShellCall ||
    isSuccessfulWebPreview
  );
}

/**
 * Collapse a process run when a second adjacent tool, adjacent thinking, or a
 * second static activity inside one shell call appears.
 */
export function groupConsecutiveReadonlyTools(
  messages: readonly WorkingTreeMessage[],
  options: GroupReadonlyToolsOptions = {},
): TreeRenderItem[] {
  if (options.liveTail && messages.length > 0) {
    const currentMessage = messages[messages.length - 1];
    const currentMember = toExplorationMember(currentMessage);

    if (currentMember && isLiveCurrentMember(currentMessage)) {
      let liveRunStart = messages.length - 1;
      while (liveRunStart > 0) {
        const previousMessage = messages[liveRunStart - 1];
        // A streamed batch can leave earlier file actions in `calling` until
        // the whole batch advances. They are still part of the same adjacent
        // live run and must collapse as soon as the second action appears.
        // Likewise, once a newer tool has started, a preceding thinking row is
        // historical even if its final `finished` frame has not arrived yet.
        if (
          !isReadonlyToolCandidate(previousMessage) &&
          !isThinkingMessage(previousMessage)
        ) {
          break;
        }
        liveRunStart -= 1;
      }

      const currentIsRunning = isRunningMember(currentMessage);
      const previousMembers = messages
        .slice(liveRunStart, currentIsRunning ? -1 : undefined)
        .map(toExplorationMember)
        .filter((member): member is ExplorationGroupMember => member !== null);
      const liveCurrentMember = currentIsRunning ? currentMember : undefined;
      const liveMembers = liveCurrentMember
        ? [...previousMembers, liveCurrentMember]
        : previousMembers;
      if (!shouldCreateGroup(liveMembers)) {
        const standaloneItems = groupConsecutiveReadonlyTools(messages);
        if (currentMember.type !== 'tool') {
          return standaloneItems;
        }
        return standaloneItems.map(item =>
          item.kind === 'single' && item.message.id === currentMessage.id
            ? { ...item, forceLoading: true }
            : item,
        );
      }

      const completedItems = groupConsecutiveReadonlyTools(messages.slice(0, liveRunStart));

      return [
        ...completedItems,
        {
          kind: 'liveReadonlyGroup',
          id: liveMembers[0]?.message.id ?? currentMessage.id,
          previousMembers,
          currentMember: liveCurrentMember,
        },
      ];
    }
  }

  const items: TreeRenderItem[] = [];
  let run: ExplorationGroupMember[] = [];

  const flushRun = () => {
    const toolMessages = run
      .filter((m): m is Extract<ExplorationGroupMember, { type: 'tool' }> => m.type === 'tool')
      .map(m => m.message);
    if (shouldCreateGroup(run)) {
      const elapsedMs = run.reduce(
        (sum, m) => sum + durationMs(m.message.startAt, m.message.endAt),
        0,
      );
      items.push({
        kind: 'readonlyGroup',
        id: run[0].message.id,
        members: run,
        toolMessages,
        elapsedMs,
      });
    } else {
      for (const member of run) {
        items.push({ kind: 'single', message: member.message });
      }
    }
    run = [];
  };

  for (const message of messages) {
    if (isGroupableReadonly(message)) {
      run.push({ type: 'tool', message });
      continue;
    }
    if (isGroupableThinking(message)) {
      run.push({ type: 'thinking', message });
      continue;
    }
    flushRun();
    items.push({ kind: 'single', message });
  }
  flushRun();

  return items;
}
