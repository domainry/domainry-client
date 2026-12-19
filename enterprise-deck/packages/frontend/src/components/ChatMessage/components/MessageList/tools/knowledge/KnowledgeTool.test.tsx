import type { AgentWorkingTreeToolCallMessage, ChatTurnData } from '@verdent/shared';
import type React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatMessageContext } from '@/components/ChatMessage/context/ChatMessageContext';
import { ChatTurnItemProvider } from '@/components/ChatMessage/context/ChatTurnItemContenxt';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({ openKnowledge: vi.fn() }));

vi.mock('@lingui/react', () => ({
  useLingui: () => ({}),
  Trans: ({
    children,
    message,
    id,
  }: {
    children?: React.ReactNode;
    message?: string;
    id?: string;
  }) => children ?? message ?? id ?? null,
}));
vi.mock('@lingui/react/macro', () => ({
  Trans: ({
    children,
    message,
    id,
  }: {
    children?: React.ReactNode;
    message?: string;
    id?: string;
  }) => children ?? message ?? id ?? null,
}));
vi.mock('@verdent/design/icons', () => ({
  ArrowRightIcon: () => <span data-testid='arrow-right-icon' />,
  CheckIcon: () => <span data-testid='check-icon' />,
  DocumentIcon: () => <span data-testid='document-icon' />,
}));
vi.mock('@verdent/design/v2', () => ({
  Button: ({
    children,
    variant: _variant,
    size: _size,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: string;
    size?: number;
  }) => (
    <button type='button' {...props}>{children}</button>
  ),
}));
vi.mock('@/models/AppController', () => ({
  appController: { router: { openKnowledge: mocks.openKnowledge } },
}));

import KnowledgeTool from './KnowledgeTool';

const suggestionId = `ksuggest_${'1'.repeat(32)}`;
const deepLink = 'https://knowledge.example.test/?knowledge_page=one';
const proposalResult = JSON.stringify({
  kind: 'knowledge_proposal',
  pageTitle: 'Runbook',
  suggestionId,
  suggestionRevision: 1,
  status: 'open',
  libraryId: `klib_${'2'.repeat(32)}`,
  pageId: `kpage_${'3'.repeat(32)}`,
  targetBlockId: 'block-1',
  baseDraftRevision: 7,
  beforeText: 'Before text',
  afterText: 'After text',
  deepLink,
});

function proposalTool(): AgentWorkingTreeToolCallMessage<'knowledge_propose_edit'> {
  return {
    id: 'proposal-tool',
    type: 'toolCall',
    toolName: 'knowledge_propose_edit',
    toolInput: null,
    toolStatus: 'success',
    toolResult: proposalResult,
  };
}

function readTool(): AgentWorkingTreeToolCallMessage<'knowledge_read_reference'> {
  return {
    id: 'read-tool',
    type: 'toolCall',
    toolName: 'knowledge_read_reference',
    toolInput: null,
    toolStatus: 'success',
    toolResult: JSON.stringify({
      kind: 'knowledge_reference',
      draftRevision: 7,
      stale: true,
      blocks: [{ blockId: 'block-1', text: 'Before text', blockSha256: 'a'.repeat(64) }],
    }),
  };
}

function commandTool(): AgentWorkingTreeToolCallMessage<'knowledge_execute_command'> {
  return {
    id: 'knowledge-command',
    type: 'toolCall',
    toolName: 'knowledge_execute_command',
    toolInput: {
      turn_ref: 'turn-1',
      action: 'knowledge.page_versions.restore',
    },
    toolStatus: 'success',
    toolResult: JSON.stringify({
      kind: 'knowledge_command_result',
      provider: 'verdent_knowledge',
      action: 'knowledge.page_versions.restore',
      label: 'Restore page version',
      effect: 'write',
      risk: 'medium',
      result: {
        page_revision: 7,
        draft_revision: 5,
        content_sha256: 'b'.repeat(64),
      },
    }),
    userPendingStatus: 'done',
  };
}

function applyTool(
  result?: string,
): AgentWorkingTreeToolCallMessage<'knowledge_apply_edit'> {
  return {
    id: 'apply-tool',
    type: 'toolCall',
    toolName: 'knowledge_apply_edit',
    toolInput: {
      libraryId: `klib_${'2'.repeat(32)}`,
      pageId: `kpage_${'3'.repeat(32)}`,
      suggestionId,
      expectedSuggestionRevision: 1,
      expectedDraftRevision: 7,
    },
    toolStatus: result ? 'success' : 'calling',
    toolResult: result,
    userPendingStatus: result ? 'done' : 'pending',
  };
}

function turn(tool: AgentWorkingTreeToolCallMessage): ChatTurnData {
  return {
    agentWorkingTree: { id: 'root', todos: [], messages: [proposalTool(), tool] },
  } as unknown as ChatTurnData;
}

describe('KnowledgeTool', () => {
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
    vi.clearAllMocks();
  });

  async function render(tool: AgentWorkingTreeToolCallMessage, currentTurn: ChatTurnData) {
    const sendControlMessage = vi.fn(async () => undefined);
    const session = { lastTurn: currentTurn, sendControlMessage };
    await act(async () => {
      root.render(
        <ChatMessageContext.Provider value={{ session } as never}>
          <ChatTurnItemProvider turn={currentTurn}>
            <KnowledgeTool tool={tool} />
          </ChatTurnItemProvider>
        </ChatMessageContext.Provider>,
      );
    });
    return sendControlMessage;
  }

  it('renders the trusted proposal diff and resolves approve/decline through the pending interrupt', async () => {
    const tool = applyTool();
    const currentTurn = turn(tool);
    const sendControlMessage = await render(tool, currentTurn);
    expect(container.textContent).toContain('Runbook');
    expect(container.textContent).not.toContain('block-1');
    expect(container.querySelector('article')?.dataset.knowledgeBlockId).toBe('block-1');
    expect(container.textContent).toContain('Before text');
    expect(container.textContent).toContain('After text');
    expect(container.textContent).toContain('This changes the draft only');
    expect(container.textContent).not.toContain('Draft revision');
    expect(container.textContent).not.toContain('block-1');

    const buttons = [...container.querySelectorAll('button')];
    const apply = buttons.find(button => button.textContent?.includes('Apply to draft'))!;
    await act(async () => apply.click());
    expect(sendControlMessage).toHaveBeenCalledWith('submit_user_confirmation', 'apply-tool', {
      confirm_type: 'knowledge_apply',
      option_id: 'knowledge_apply',
    });

    const decline = buttons.find(button => button.textContent?.includes('Decline'))!;
    await act(async () => decline.click());
    expect(sendControlMessage).toHaveBeenLastCalledWith('submit_user_confirmation', 'apply-tool', {
      confirm_type: 'skip',
      option_id: 'skip',
    });
  });

  it('labels successful writes as draft-only and links back to Knowledge', async () => {
    const tool = applyTool(
      JSON.stringify({
        kind: 'knowledge_apply_result',
        suggestionId,
        status: 'accepted',
        draftRevision: 8,
        contentSha256: 'a'.repeat(64),
        deepLink,
      }),
    );
    const currentTurn = turn(tool);
    await render(tool, currentTurn);
    expect(container.textContent).not.toContain('Draft updated');
    expect(container.querySelector('[data-testid="knowledge-diff"]')).toBeNull();
    expect(container.textContent).not.toContain('Draft revision');
    expect(container.textContent).not.toContain('revision 8');
    expect(container.textContent?.match(/Saved to Knowledge draft/g)).toHaveLength(1);
    expect(container.textContent).toContain('Not published');
    const open = [...container.querySelectorAll('button')].find(button =>
      button.textContent?.includes('Open in Knowledge'),
    )!;
    await act(async () => open.click());
    expect(mocks.openKnowledge).toHaveBeenCalledWith(deepLink, 'Runbook');
  });

  it('keeps read diagnostics and backend errors out of the user-visible process card', async () => {
    const read = readTool();
    await render(read, {
      agentWorkingTree: { id: 'root', todos: [], messages: [read] },
    } as unknown as ChatTurnData);
    expect(container.textContent).toBe('');
    expect(container.textContent).not.toContain('block(s)');
    expect(container.textContent).not.toContain('stale');
    expect(container.textContent).not.toContain('revision');

    const rawError = 'socket 127.0.0.1:8080 rejected request_id=internal-123';
    const failed = {
      ...proposalTool(),
      id: 'failed-proposal',
      toolResult: JSON.stringify({ kind: 'knowledge_error', message: rawError }),
    };
    await render(failed, {
      agentWorkingTree: { id: 'root', todos: [], messages: [failed] },
    } as unknown as ChatTurnData);
    expect(container.textContent).toContain('Knowledge could not complete this change');
    expect(container.textContent).not.toContain(rawError);
    expect(container.textContent).not.toContain('127.0.0.1');
    expect(container.textContent).not.toContain('request_id');
  });

  it('keeps command keys and raw execution metadata out of the user-visible process card', async () => {
    const tool = commandTool();
    await render(tool, {
      agentWorkingTree: { id: 'root', todos: [], messages: [tool] },
    } as unknown as ChatTurnData);
    expect(container.textContent).toContain('Knowledge action');
    expect(container.textContent).toContain('Completed');
    expect(container.textContent).not.toContain('knowledge.page_versions.restore');
    expect(container.textContent).not.toContain('Restore page version');
    expect(container.textContent).not.toContain('page_revision');
    expect(container.textContent).not.toContain('content_sha256');
  });

  it('hides successful internal read commands from the business result feed', async () => {
    const tool = {
      ...commandTool(),
      toolResult: JSON.stringify({
        kind: 'knowledge_command_result',
        provider: 'verdent_knowledge',
        action: 'knowledge.pages.get',
        label: 'Read page',
        effect: 'read',
        risk: 'low',
        result: { title: 'Runbook' },
      }),
    } as AgentWorkingTreeToolCallMessage<'knowledge_execute_command'>;
    await render(tool, {
      agentWorkingTree: { id: 'root', todos: [], messages: [tool] },
    } as unknown as ChatTurnData);
    expect(container.textContent).toBe('');
  });
});
