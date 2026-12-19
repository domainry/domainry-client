import type { AgentWorkingTreeToolCallMessage, ApplyPatchObjectInput } from '@verdent/shared';
import { parseApplyPatchInput } from '@verdent/shared/functions';

export interface FileEditInfo {
  filePath: string;
  original: string;
  modified: string;
  isFileWrite: boolean;
}

interface DiffHunk {
  contextBefore: string[]; // Context lines before the change
  deletions: string[]; // Lines to delete (- lines)
  insertions: string[]; // Lines to insert (+ lines)
  contextAfter: string[]; // Context lines after the change
}

/**
 * Parse diff into hunks, each hunk contains context + changes.
 * This handles GPT-5 style diffs where @@ has no line numbers.
 * Each contiguous block of -/+ lines becomes a separate hunk.
 */
function parseDiffHunks(diff: string): DiffHunk[] {
  const lines = diff.split(/\r?\n/);
  const hunks: DiffHunk[] = [];
  let currentHunk: DiffHunk | null = null;
  let pendingContext: string[] = [];

  for (const line of lines) {
    if (line.startsWith('@@')) {
      if (currentHunk && (currentHunk.deletions.length > 0 || currentHunk.insertions.length > 0)) {
        hunks.push(currentHunk);
      }
      currentHunk = null;
      pendingContext = [];
      continue;
    }

    if (line.startsWith('***') || line === '') {
      continue;
    }

    if (line.startsWith('-') || line.startsWith('+')) {
      if (!currentHunk) {
        currentHunk = {
          contextBefore: [...pendingContext],
          deletions: [],
          insertions: [],
          contextAfter: [],
        };
        pendingContext = [];
      }
      if (line.startsWith('-')) {
        currentHunk.deletions.push(line.slice(1));
      } else {
        currentHunk.insertions.push(line.slice(1));
      }
    } else if (line.startsWith(' ')) {
      const content = line.slice(1);
      if (currentHunk) {
        hunks.push(currentHunk);
        currentHunk = null;
      }
      pendingContext.push(content);
    }
  }

  if (currentHunk && (currentHunk.deletions.length > 0 || currentHunk.insertions.length > 0)) {
    hunks.push(currentHunk);
  }

  return hunks;
}

export function extractEditInfoList(tool: AgentWorkingTreeToolCallMessage): FileEditInfo[] {
  try {
    const { toolName, toolInput } = tool;

    if (!toolInput) return [];

    if (toolName === 'file_edit') {
      if (!('file_path' in toolInput)) return [];
      return [
        {
          filePath: toolInput.file_path as string,
          original: ('old_string' in toolInput ? toolInput.old_string : '') as string,
          modified: ('new_string' in toolInput ? toolInput.new_string : '') as string,
          isFileWrite: false,
        },
      ];
    }

    if (toolName === 'apply_patch') {
      const operations = parseApplyPatchInput(toolInput as string | ApplyPatchObjectInput);
      const results: FileEditInfo[] = [];

      for (const operation of operations) {
        const { path, diff, type } = operation;

        if (type === 'delete_file') continue;
        if (!diff) continue;

        if (type === 'create_file') {
          // For create_file, extract all + lines as modified content
          const lines = diff.split(/\r?\n/);
          const newLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith('+')) {
              newLines.push(line.slice(1));
            }
          }
          results.push({
            filePath: path,
            original: '',
            modified: newLines.join('\n'),
            isFileWrite: true,
          });
        } else {
          // For update_file, parse into hunks

          const hunks = parseDiffHunks(diff);
          for (const hunk of hunks) {
            // Include context in original/modified for better matching
            const originalWithContext = [...hunk.contextBefore, ...hunk.deletions].join('\n');

            const modifiedWithContext = [...hunk.contextBefore, ...hunk.insertions].join('\n');

            results.push({
              filePath: path,
              original: originalWithContext,
              modified: modifiedWithContext,
              isFileWrite: false,
            });
          }
        }
      }
      return results;
    }

    if (toolName === 'file_write') {
      if (!('file_path' in toolInput)) return [];
      return [
        {
          filePath: toolInput.file_path as string,
          original: '',
          modified: ('content' in toolInput ? toolInput.content : '') as string,
          isFileWrite: true,
        },
      ];
    }

    return [];
  } catch (error) {
    console.warn('[extractEditInfoList] Failed to extract edit info:', error);
    return [];
  }
}

/**
 * Apply edits to content using string replacement with context matching.
 */
export function applyCumulativeEdits(baseContent: string, edits: FileEditInfo[]): string {
  let content = baseContent;

  for (const edit of edits) {
    if (edit.isFileWrite) {
      content = edit.modified;
      continue;
    }

    if (edit.original) {
      // Try exact match first
      if (content.includes(edit.original)) {
        content = content.replace(edit.original, edit.modified);
      } else {
        // Try trimmed match (ignore whitespace differences)
        const lines = content.split('\n');
        const originalLines = edit.original.split('\n');
        const modifiedLines = edit.modified.split('\n');

        // Find position by matching trimmed lines
        for (let i = 0; i <= lines.length - originalLines.length; i++) {
          let match = true;
          for (let j = 0; j < originalLines.length; j++) {
            if (lines[i + j].trim() !== originalLines[j].trim()) {
              match = false;
              break;
            }
          }
          if (match) {
            // Replace the matched lines
            lines.splice(i, originalLines.length, ...modifiedLines);
            content = lines.join('\n');
            break;
          }
        }
      }
    }
  }

  return content;
}
