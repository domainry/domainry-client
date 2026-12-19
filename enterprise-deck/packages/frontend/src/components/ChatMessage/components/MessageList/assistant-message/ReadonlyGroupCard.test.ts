import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import type { ExplorationGroupMember } from './groupConsecutiveReadonlyTools';
import { countCategories } from './ReadonlyGroupCard';

function toolMember(
  id: string,
  toolName: string,
  toolInput: unknown = null,
): ExplorationGroupMember {
  return {
    type: 'tool',
    message: {
      id,
      type: 'toolCall',
      toolName,
      toolInput,
      toolStatus: 'success',
    } as AgentWorkingTreeToolCallMessage,
  };
}

const editList = [{ old_string: 'a', new_string: 'b' }];

describe('countCategories', () => {
  it('counts unique edited files, not edit tool calls', () => {
    const patch = [
      '*** Update File: src/a.ts',
      '@@',
      '-a',
      '+b',
      '*** Update File: src/b.ts',
      '@@',
      '-c',
      '+d',
      '*** Update File: src/c.ts',
      '@@',
      '-e',
      '+f',
      '*** End Patch',
    ].join('\n');

    // A single apply_patch touching three files must read as "Edited 3 files".
    expect(countCategories([toolMember('p', 'apply_patch', patch)]).edit).toBe(3);
  });

  it('collapses repeated edits to the same file into one', () => {
    const members = [
      toolMember('a', 'file_edit', { file_path: 'src/same.ts' }),
      toolMember('b', 'multiedit', { file_path: 'src/same.ts', edit_list: editList }),
    ];
    expect(countCategories(members).edit).toBe(1);
  });

  it('counts distinct files across edit tools', () => {
    const members = [
      toolMember('a', 'file_edit', { file_path: 'src/a.ts' }),
      toolMember('b', 'file_edit_parallel', { file_path: 'src/b.ts', edit_list: editList }),
    ];
    expect(countCategories(members).edit).toBe(2);
  });

  it('still counts an edit whose path cannot be resolved', () => {
    expect(countCategories([toolMember('a', 'file_edit_parallel', { edit_list: editList })]).edit).toBe(
      1,
    );
  });

  it('projects read, search, and list actions into one exploration category', () => {
    const counts = countCategories([
      toolMember('r1', 'file_read', { file_path: 'src/x.ts' }),
      toolMember('r2', 'grep', { pattern: 'foo' }),
      toolMember('r3', 'bash', { command: 'rg --files src && custom-cli check' }),
      toolMember('e1', 'file_edit', { file_path: 'src/a.ts' }),
      toolMember('e2', 'file_edit', { file_path: 'src/a.ts' }),
      { type: 'thinking', message: { id: 't', type: 'view' } } as ExplorationGroupMember,
    ]);
    expect(counts).toMatchObject({
      fileExploration: 2,
      command: 1,
      edit: 1,
    });
  });
});

it('does not infer a file count from a redacted cloud edit', () => {
  const member = toolMember('opaque', 'apply_patch', { redacted: true, input: '' });
  if (member.type !== 'tool') throw Error('expected a tool');
  const counts = countCategories([{ ...member, message: { ...member.message, displayName: '文件变更' } }]);
  expect(counts.edit).toBe(0);
  expect(counts.hiddenEditLabel).toBe('文件变更');
});
