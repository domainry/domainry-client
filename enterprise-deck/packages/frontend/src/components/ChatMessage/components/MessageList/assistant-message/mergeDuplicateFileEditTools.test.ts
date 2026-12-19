import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
} from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { diffLines } from '../tools/file_edit/utils';
import { mergeDuplicateFileEditTools } from './mergeDuplicateFileEditTools';

function fileEdit(
  id: string,
  filePath: string,
  oldString: string,
  newString: string,
): AgentWorkingTreeToolCallMessage<'file_edit'> {
  return {
    id,
    type: 'toolCall',
    toolName: 'file_edit',
    toolInput: {
      file_path: filePath,
      old_string: oldString,
      new_string: newString,
    },
    toolStatus: 'success',
  };
}

describe('mergeDuplicateFileEditTools', () => {
  it('keeps one row per file at the latest position and accumulates its diff', () => {
    const messages: AgentWorkingTreeData['messages'] = [
      fileEdit('edit-1', 'src/app.ts', 'one', 'ONE'),
      {
        id: 'thinking',
        type: 'view',
        parentToolUseId: null,
        textType: 'thinking',
        status: 'finished',
        text: 'Checking the file',
      },
      fileEdit('edit-2', 'src/app.ts', 'two', 'TWO'),
    ];

    const merged = mergeDuplicateFileEditTools(messages);

    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).toBe('thinking');
    expect(merged[1]?.id).toBe('edit-2');

    const mergedTool = merged[1] as AgentWorkingTreeToolCallMessage<'file_edit'>;
    const { added, removed } = diffLines(
      mergedTool.toolInput?.old_string ?? '',
      mergedTool.toolInput?.new_string ?? '',
    );
    expect(added).toHaveLength(2);
    expect(removed).toHaveLength(2);
  });

  it('does not merge edits for different files', () => {
    const messages: AgentWorkingTreeData['messages'] = [
      fileEdit('edit-1', 'src/app.ts', 'one', 'ONE'),
      fileEdit('edit-2', 'src/index.ts', 'two', 'TWO'),
    ];

    expect(mergeDuplicateFileEditTools(messages)).toBe(messages);
  });
});
