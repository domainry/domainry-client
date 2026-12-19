import type { AgentWorkingTreeToolCallMessage } from '@verdent/shared';
import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/components/ChatMessage/context/AgentWorkingTreeContext', () => ({
  AGENT_WORKING_TREE_SCENES: { CODE_REVIEW: 'code-review' },
  useAgentWorkingTreeContext: () => ({ tree: { id: 'root', messages: [], todos: [] } }),
  useAgentWorkingTreeScene: () => ({ scene: 'chat-flow' }),
}));
vi.mock('@/components/ChatMessage/context/ChatTurnItemContenxt', () => ({
  useChatTurnItem: () => undefined,
}));
vi.mock('@/models/AppController', () => ({
  appController: {},
}));
vi.mock('../common/ToolErrorBoundary', () => ({
  ToolErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('./file_edit/EditTool', () => ({
  EditTool: () => <div data-testid='file-edit-tool' />,
}));
vi.mock('./knowledge/KnowledgeTool', () => ({
  default: () => <div data-testid='knowledge-tool' />,
}));

import { ToolExpandDisplay } from './ToolExpandDisplay';

function knowledgeApplyTool(): AgentWorkingTreeToolCallMessage<'knowledge_apply_edit'> {
  return {
    id: 'knowledge-apply',
    type: 'toolCall',
    toolName: 'knowledge_apply_edit',
    toolInput: {
      libraryId: `klib_${'1'.repeat(32)}`,
      pageId: `kpage_${'2'.repeat(32)}`,
      suggestionId: `ksuggest_${'3'.repeat(32)}`,
      expectedSuggestionRevision: 1,
      expectedDraftRevision: 4,
    },
    toolStatus: 'calling',
    userPendingStatus: 'pending',
  };
}

function knowledgeWriteDocumentTool(): AgentWorkingTreeToolCallMessage<'knowledge_write_document'> {
  return {
    id: 'knowledge-write-document',
    type: 'toolCall',
    toolName: 'knowledge_write_document',
    toolInput: {
      turn_ref: 'turn-1',
      operation: 'create',
      title: 'Document',
      body: 'Document body',
    },
    toolStatus: 'calling',
    userPendingStatus: 'pending',
  };
}

describe('ToolExpandDisplay Knowledge routing', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('routes knowledge_apply_edit to the Knowledge card before the generic edit matcher', async () => {
    await act(async () => {
      root.render(<ToolExpandDisplay tool={knowledgeApplyTool()} />);
    });

    expect(container.querySelector('[data-testid="knowledge-tool"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="file-edit-tool"]')).toBeNull();
  });

  it('routes knowledge_write_document to the Knowledge card', async () => {
    await act(async () => {
      root.render(<ToolExpandDisplay tool={knowledgeWriteDocumentTool()} />);
    });

    expect(container.querySelector('[data-testid="knowledge-tool"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="file-edit-tool"]')).toBeNull();
  });
});
