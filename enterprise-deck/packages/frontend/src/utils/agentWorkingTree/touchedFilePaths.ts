import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { extractArtifactPathsFromBashCommand } from '@verdent/shared/functions';

import { getEditedFilePaths } from '@/components/ChatMessage/components/MessageList/assistant-message/editedFilePaths';

/**
 * Tool names whose invocation means "this turn wrote to that file path".
 * Shared with ManagerTabs artifact collection so both stay in sync.
 */
export const FILE_WRITE_TOOL_NAMES = new Set([
  'file_edit',
  'file_edit_parallel',
  'file_write',
  'apply_patch',
  'str_replace_based_edit_tool',
  'create_file',
]);

function readToolInputPath(toolCall: AgentWorkingTreeToolCallMessage): string {
  const input = toolCall.toolInput as Record<string, unknown> | null;
  const candidates = [input?.['path'], input?.['file_path'], input?.['target_file']];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  return '';
}

interface TouchedPathCollection {
  paths: string[];
  hasUnresolvedWrite: boolean;
}

function walk(messages: readonly unknown[], collection: TouchedPathCollection): void {
  for (const msg of messages) {
    if (typeof msg !== 'object' || msg === null) continue;
    if ((msg as { type?: string }).type !== 'toolCall') continue;

    const toolCall = msg as AgentWorkingTreeToolCallMessage;
    if (FILE_WRITE_TOOL_NAMES.has(toolCall.toolName)) {
      const editedPaths = getEditedFilePaths(toolCall);
      if (editedPaths.length > 0) {
        collection.paths.push(...editedPaths);
      } else {
        const filePath = readToolInputPath(toolCall);
        if (filePath) {
          collection.paths.push(filePath);
        } else {
          collection.hasUnresolvedWrite = true;
        }
      }
    } else if (toolCall.toolName === 'bash') {
      const input = toolCall.toolInput as Record<string, unknown> | null;
      const command = input?.['command'];
      if (typeof command === 'string' && command) {
        for (const ref of extractArtifactPathsFromBashCommand(command)) {
          if (!ref.isDirectory) collection.paths.push(ref.path);
        }
      }
    }

    // Subagent work happens in a child tree; its writes still belong to this turn.
    if (toolCall.childTree?.messages) walk(toolCall.childTree.messages, collection);
  }
}

/**
 * Collect file paths this turn actually wrote to, derived from its own tool
 * calls. Unlike a workspace-level git diff, this is inherently scoped to the
 * turn, so it can be used to reject artifacts produced by concurrent sessions
 * sharing the same workspace.
 */
export function collectTurnTouchedFilePaths(
  messages: readonly unknown[],
): string[] | undefined {
  const collection: TouchedPathCollection = { paths: [], hasUnresolvedWrite: false };
  walk(messages, collection);
  if (collection.hasUnresolvedWrite) return undefined;
  return [...new Set(collection.paths)];
}
