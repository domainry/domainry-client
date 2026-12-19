import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import { toolCallActivityActions } from './toolCallActivityActions';

function tool(
  id: string,
  toolName: string,
  toolInput: unknown,
): AgentWorkingTreeToolCallMessage {
  return {
    id,
    type: 'toolCall',
    toolName,
    toolInput,
    toolStatus: 'success',
  } as AgentWorkingTreeToolCallMessage;
}

describe('toolCallActivityActions', () => {
  it.each([
    ['bash', { command: 'rg foo src' }],
    ['run_shell_command', { command: 'rg foo src' }],
    ['Bash', { cmd: 'rg foo src' }],
  ])('normalizes %s through the shared shell classifier', (toolName, toolInput) => {
    expect(toolCallActivityActions(tool('shell', toolName, toolInput))).toEqual([
      { kind: 'search', toolCallId: 'shell', query: 'foo', target: 'src' },
    ]);
  });

  it.each([
    ['Grep', { pattern: 'foo', path: 'src' }, 'search'],
    ['grep_content', { pattern: 'foo', path: 'src' }, 'search'],
    ['Glob', { path: 'src' }, 'listFiles'],
    ['LS', { path: 'src' }, 'listFiles'],
    ['Read', { file_path: 'src/a.ts' }, 'read'],
    ['view_image', { path: 'preview.png' }, 'viewImage'],
  ])('maps the explicit compatibility tool %s', (toolName, toolInput, kind) => {
    expect(toolCallActivityActions(tool('direct', toolName, toolInput))).toEqual([
      expect.objectContaining({ kind, toolCallId: 'direct' }),
    ]);
  });

  it('emits one read action per batch request', () => {
    expect(
      toolCallActivityActions(
        tool('batch', 'batch_file_read', {
          requests: [{ file: 'a.ts' }, { file_path: 'b.ts' }],
        }),
      ),
    ).toEqual([
      { kind: 'read', toolCallId: 'batch', target: 'a.ts' },
      { kind: 'read', toolCallId: 'batch', target: 'b.ts' },
    ]);
  });

  it('collapses a mixed shell call to the full command', () => {
    expect(
      toolCallActivityActions(
        tool('mixed', 'run_shell_command', {
          command: 'rg foo src && custom-cli check',
        }),
      ),
    ).toEqual([
      {
        kind: 'command',
        toolCallId: 'mixed',
        command: 'rg foo src && custom-cli check',
      },
    ]);
  });

  it('counts multiple unknown fragments in one shell call as one command action', () => {
    expect(
      toolCallActivityActions(
        tool('compound', 'bash', {
          command: 'custom-cli prepare && another-cli verify && final-cli report',
        }),
      ),
    ).toEqual([
      {
        kind: 'command',
        toolCallId: 'compound',
        command: 'custom-cli prepare && another-cli verify && final-cli report',
      },
    ]);
  });

  it('does not guess semantics from an unknown tool name', () => {
    expect(
      toolCallActivityActions(tool('unknown', 'third_party_read_everything', {})),
    ).toEqual([]);
  });
});
