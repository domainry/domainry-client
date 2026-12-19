import type { AgentWorkingTreeData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import { shouldHideKnowledgeProgressMessage } from './knowledgeProcessPresentation';

function messages(
  values: AgentWorkingTreeData['messages'],
): AgentWorkingTreeData['messages'] {
  return values;
}

describe('Knowledge process presentation', () => {
  it('hides narration before a Knowledge tool call', () => {
    const values = messages([
      {
        id: 'progress',
        type: 'view',
        textType: 'text',
        status: 'finished',
        text: "I'll look up the document and its available commands.",
      },
      {
        id: 'capabilities',
        type: 'toolCall',
        toolName: 'knowledge_command_capabilities',
        toolInput: { turn_ref: 'turn-1' },
        toolStatus: 'success',
      },
    ]);

    expect(shouldHideKnowledgeProgressMessage(values, 0)).toBe(true);
  });

  it('keeps the final business answer after the Knowledge operation', () => {
    const values = messages([
      {
        id: 'write',
        type: 'toolCall',
        toolName: 'knowledge_write_document',
        toolInput: { turn_ref: 'turn-1' },
        toolStatus: 'success',
      },
      {
        id: 'answer',
        type: 'view',
        textType: 'text',
        phase: 'final',
        status: 'finished',
        text: '已保存为草稿。',
      },
    ]);

    expect(shouldHideKnowledgeProgressMessage(values, 1)).toBe(false);
  });

  it('does not hide ordinary coding progress before a non-Knowledge tool', () => {
    const values = messages([
      {
        id: 'progress',
        type: 'view',
        textType: 'text',
        status: 'finished',
        text: 'I will inspect the source first.',
      },
      {
        id: 'read',
        type: 'toolCall',
        toolName: 'file_read',
        toolInput: { file_path: 'src/app.ts' },
        toolStatus: 'success',
      },
    ]);

    expect(shouldHideKnowledgeProgressMessage(values, 0)).toBe(false);
  });
});
