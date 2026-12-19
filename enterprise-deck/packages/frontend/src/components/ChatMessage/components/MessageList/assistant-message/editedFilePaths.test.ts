import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { getEditedFilePaths } from './editedFilePaths';

function tool(
  toolName: string,
  toolInput: unknown,
): AgentWorkingTreeToolCallMessage {
  return {
    id: `${toolName}-1`,
    type: 'toolCall',
    toolName,
    toolInput,
    toolStatus: 'success',
  } as AgentWorkingTreeToolCallMessage;
}

const editList = [{ old_string: 'a', new_string: 'b' }];

describe('getEditedFilePaths', () => {
  it('returns every file an apply_patch call touches', () => {
    const patch = [
      '*** Update File: src/a.ts',
      '@@',
      '-a',
      '+b',
      '*** Update File: src/b.ts',
      '@@',
      '-c',
      '+d',
      '*** Add File: src/c.ts',
      '+new',
      '*** End Patch',
    ].join('\n');

    expect(getEditedFilePaths(tool('apply_patch', patch))).toEqual([
      'src/a.ts',
      'src/b.ts',
      'src/c.ts',
    ]);
  });

  it('reads the top-level file_path for file_edit / file_write', () => {
    expect(getEditedFilePaths(tool('file_edit', { file_path: 'src/a.ts' }))).toEqual(['src/a.ts']);
    expect(getEditedFilePaths(tool('file_write', { file_path: 'src/b.ts' }))).toEqual(['src/b.ts']);
  });

  it('reads the top-level file_path for array-shaped edit tools', () => {
    expect(
      getEditedFilePaths(tool('file_edit_parallel', { file_path: 'src/a.ts', edit_list: editList })),
    ).toEqual(['src/a.ts']);
    // ts-agent raw shape uses the `edits` key; the top-level file_path still resolves.
    expect(
      getEditedFilePaths(tool('multiedit', { file_path: 'src/b.ts', edits: editList })),
    ).toEqual(['src/b.ts']);
  });

  it('returns an empty list when no path can be resolved', () => {
    expect(getEditedFilePaths(tool('file_edit_parallel', { edit_list: editList }))).toEqual([]);
    expect(getEditedFilePaths(tool('file_edit', null))).toEqual([]);
  });
});
