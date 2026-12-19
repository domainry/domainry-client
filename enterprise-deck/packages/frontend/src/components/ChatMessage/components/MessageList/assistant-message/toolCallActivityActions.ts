import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { classifyShellActions } from '@/utils/shellCommandExplain';

export type ActivityAction =
  | { kind: 'read'; toolCallId: string; target?: string }
  | { kind: 'search'; toolCallId: string; target?: string; query?: string }
  | { kind: 'listFiles'; toolCallId: string; target?: string }
  | { kind: 'viewImage'; toolCallId: string; target?: string }
  | { kind: 'edit'; toolCallId: string; target?: string }
  | { kind: 'command'; toolCallId: string; command?: string }
  | { kind: 'web'; toolCallId: string }
  | { kind: 'mcp'; toolCallId: string }
  | { kind: 'skill'; toolCallId: string }
  | { kind: 'mode'; toolCallId: string };

const SHELL_TOOL_NAMES = new Set(['bash', 'run_shell_command', 'tool_bash']);
const READ_TOOL_NAMES = new Set([
  'file_read',
  'read_file',
  'read',
  'tool_codebase_research_read',
]);
const LIST_TOOL_NAMES = new Set([
  'glob',
  'list_dir',
  'ls',
  'tool_codebase_research_glob',
  'tool_codebase_research_ls',
]);
const SEARCH_TOOL_NAMES = new Set([
  'grep',
  'grep_content',
  'grep_file',
  'tool_codebase_research_grep_content',
  'tool_codebase_research_grep_file',
]);
const EDIT_TOOL_NAMES = new Set([
  'apply_patch',
  'edit',
  'file_edit',
  'file_edit_parallel',
  'file_write',
  'multiedit',
  'multi_edit',
  'write',
  'tool_codebase_change_edit',
  'tool_codebase_change_edit_parallel',
  'tool_codebase_change_write',
]);
const WEB_TOOL_NAMES = new Set([
  'browser_console',
  'browser_eval',
  'browser_input',
  'browser_list_tabs',
  'browser_network',
  'browser_observe',
  'browser_open',
  'browser_screenshot',
  'open_in_browser',
  'web_fetch',
  'web_open_in_browser',
  'web_search',
  'webfetch',
  'websearch',
  'tool_web_fetch',
  'tool_web_search',
]);
const MODE_TOOL_NAMES = new Set(['activate_plan_mode', 'exit_plan_mode']);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function stringField(value: unknown, names: readonly string[]): string | undefined {
  const record = asRecord(value);
  if (!record) return typeof value === 'string' ? value : undefined;
  for (const name of names) {
    const field = record[name];
    if (typeof field === 'string' && field.trim()) return field;
  }
  return undefined;
}

function directTarget(input: unknown): string | undefined {
  return stringField(input, [
    'file_path',
    'file',
    'path',
    'target',
    'directory',
    'dir_path',
    'root',
    'search_path',
  ]);
}

function searchQuery(input: unknown): string | undefined {
  return stringField(input, ['pattern', 'query', 'search_term', 'regex']);
}

function batchReadActions(
  toolCallId: string,
  input: unknown,
): Extract<ActivityAction, { kind: 'read' }>[] {
  const record = asRecord(input);
  const requests = Array.isArray(record?.requests)
    ? record.requests
    : Array.isArray(record?.files)
      ? record.files
      : [];
  const actions = requests.flatMap(item => {
    const target = directTarget(item);
    return target ? [{ kind: 'read' as const, toolCallId, target }] : [];
  });
  return actions.length > 0 ? actions : [{ kind: 'read', toolCallId }];
}

export function toolCallActivityActions(
  message: AgentWorkingTreeToolCallMessage,
): ActivityAction[] {
  const toolName = message.toolName.toLowerCase();
  const toolCallId = message.id;

  if (SHELL_TOOL_NAMES.has(toolName)) {
    const command = stringField(message.toolInput, ['command', 'cmd']);
    if (!command) return [{ kind: 'command', toolCallId }];
    const shellActions = classifyShellActions(command);
    let emittedCommand = false;
    return shellActions.flatMap(action => {
      if (action.kind === 'git') {
        if (emittedCommand) return [];
        emittedCommand = true;
        return [{ kind: 'command' as const, toolCallId }];
      }
      if (action.kind === 'command') {
        if (emittedCommand) return [];
        emittedCommand = true;
      }
      return [{ ...action, toolCallId }];
    });
  }
  if (toolName === 'batch_file_read') {
    return batchReadActions(toolCallId, message.toolInput);
  }
  if (READ_TOOL_NAMES.has(toolName)) {
    const target = directTarget(message.toolInput);
    return [{ kind: 'read', toolCallId, ...(target ? { target } : {}) }];
  }
  if (LIST_TOOL_NAMES.has(toolName)) {
    const target = directTarget(message.toolInput);
    return [{ kind: 'listFiles', toolCallId, ...(target ? { target } : {}) }];
  }
  if (SEARCH_TOOL_NAMES.has(toolName)) {
    const target = directTarget(message.toolInput);
    const query = searchQuery(message.toolInput);
    return [
      {
        kind: 'search',
        toolCallId,
        ...(target ? { target } : {}),
        ...(query ? { query } : {}),
      },
    ];
  }
  if (toolName === 'view_image' || toolName === 'viewimage') {
    const target = directTarget(message.toolInput);
    return [{ kind: 'viewImage', toolCallId, ...(target ? { target } : {}) }];
  }
  if (EDIT_TOOL_NAMES.has(toolName)) {
    const target = directTarget(message.toolInput);
    return [{ kind: 'edit', toolCallId, ...(target ? { target } : {}) }];
  }
  if (WEB_TOOL_NAMES.has(toolName)) return [{ kind: 'web', toolCallId }];
  if (toolName === 'skill') return [{ kind: 'skill', toolCallId }];
  if (MODE_TOOL_NAMES.has(toolName)) return [{ kind: 'mode', toolCallId }];
  if (toolName.startsWith('mcp_')) return [{ kind: 'mcp', toolCallId }];
  return [];
}
