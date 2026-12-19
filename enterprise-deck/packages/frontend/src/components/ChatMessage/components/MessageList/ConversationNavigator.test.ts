import type { ChatTurnData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME,
  getConversationNavigatorItems,
  getConversationNavigatorSlots,
} from './ConversationNavigator';

describe('getConversationNavigatorItems', () => {
  it('builds navigable summaries from user text and changed files', () => {
    const turns = [
      {
        userMessage: {
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Create a file' }] }],
        },
        agentWorkingTree: {
          id: 'tree-1',
          todos: [],
          messages: [
            {
              id: 'final-1',
              type: 'view',
              textType: 'text',
              phase: 'final',
              status: 'finished',
              text: 'Created the requested file.',
            },
          ],
        },
        metadata: {
          checkpoint: {
            fileChangesCount: 1,
            files: [{ path: 'src/index.ts', status: 'A', additions: 1, deletions: 0 }],
          },
        },
      },
    ] as ChatTurnData[];

    expect(getConversationNavigatorItems(turns, 4)).toEqual([
      {
        index: 4,
        title: 'Create a file',
        summary: 'Created the requested file.',
        files: ['src/index.ts'],
      },
    ]);
  });

  it('uses the standard overlay surface for hover previews', () => {
    expect(CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME).toContain('border');
    expect(CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME).toContain('border-black-clear-10-v2');
    expect(CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME).toContain('rounded-[12px]');
    expect(CONVERSATION_NAVIGATOR_PREVIEW_CLASS_NAME).toContain(
      'shadow-[0px_4px_16px_0px_rgba(0,0,0,0.05)]',
    );
  });

  it('keeps placeholders for turns outside the loaded virtual range', () => {
    const items = [
      {
        index: 3,
        title: 'Loaded turn',
        summary: '',
        files: [],
      },
    ];

    expect(getConversationNavigatorSlots(items, 5)).toEqual([
      { index: 0, item: undefined },
      { index: 1, item: undefined },
      { index: 2, item: undefined },
      { index: 3, item: items[0] },
      { index: 4, item: undefined },
    ]);
  });
});
