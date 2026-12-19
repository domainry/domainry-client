import type { AgentWorkingTreeToolCallMessage, ApplyPatchObjectInput } from '@verdent/shared';
import { parseApplyPatchInput } from '@verdent/shared/functions';

/** Tool names that mutate files and contribute to the "Edited N files" summary. */
export const FILE_TOOL_NAMES = new Set([
  'apply_patch',
  'file_edit',
  'file_edit_parallel',
  'file_write',
  'multiedit',
]);

/**
 * Resolve the file path(s) a file-mutating tool call touched. `apply_patch` may
 * carry several operations (multiple files in one call); `file_edit` /
 * `file_edit_parallel` / `multiedit` / `file_write` all expose a single
 * top-level `file_path`. Returns `[]` when no path can be resolved.
 */
export function getEditedFilePaths(tool: AgentWorkingTreeToolCallMessage): string[] {
  const toolInput = tool.toolInput;
  if (!toolInput) return [];

  if (tool.toolName.toLowerCase() === 'apply_patch') {
    try {
      return parseApplyPatchInput(toolInput as string | ApplyPatchObjectInput).map(
        operation => operation.path,
      );
    } catch {
      return [];
    }
  }

  if ('file_path' in toolInput && typeof toolInput.file_path === 'string') {
    return [toolInput.file_path];
  }

  return [];
}
