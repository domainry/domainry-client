import type { AgentWorkingTreeData } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import {
  findKnowledgeProposal,
  parseKnowledgeToolResult,
} from './knowledgeToolPresentation';

const proposal = {
  kind: 'knowledge_proposal',
  pageTitle: 'Runbook',
  suggestionId: `ksuggest_${'1'.repeat(32)}`,
  suggestionRevision: 1,
  status: 'open',
  libraryId: `klib_${'2'.repeat(32)}`,
  pageId: `kpage_${'3'.repeat(32)}`,
  targetBlockId: 'block-1',
  baseDraftRevision: 7,
  beforeText: 'Before',
  afterText: 'After',
  deepLink: 'https://knowledge.example.test/?knowledge_page=one',
} as const;

describe('knowledgeToolPresentation', () => {
  it('parses proposal, accepted draft, conflict, cancellation and backend errors', () => {
    expect(parseKnowledgeToolResult(JSON.stringify(proposal))).toEqual(proposal);
    expect(
      parseKnowledgeToolResult(
        JSON.stringify({
          kind: 'knowledge_apply_result',
          suggestionId: proposal.suggestionId,
          status: 'accepted',
          draftRevision: 8,
          contentSha256: 'a'.repeat(64),
          deepLink: proposal.deepLink,
        }),
      ),
    ).toMatchObject({ status: 'accepted', draftRevision: 8 });
    expect(
      parseKnowledgeToolResult(
        JSON.stringify({
          kind: 'knowledge_apply_result',
          suggestionId: proposal.suggestionId,
          status: 'conflict',
          currentDraftRevision: 9,
          message: 'Re-read and regenerate.',
          deepLink: proposal.deepLink,
        }),
      ),
    ).toMatchObject({ status: 'conflict', currentDraftRevision: 9 });
    expect(
      parseKnowledgeToolResult(
        JSON.stringify({
          kind: 'knowledge_apply_cancelled',
          suggestionId: proposal.suggestionId,
          status: 'cancelled',
          message: 'No mutation was sent.',
        }),
      ),
    ).toMatchObject({ status: 'cancelled' });
    expect(
      parseKnowledgeToolResult(JSON.stringify({ kind: 'knowledge_error', message: 'Forbidden' })),
    ).toEqual({ kind: 'knowledge_error', message: 'Forbidden' });
    expect(parseKnowledgeToolResult('{not-json')).toBeNull();
  });

  it('finds the matching proposal through nested agent trees for the apply card', () => {
    const tree: AgentWorkingTreeData = {
      id: 'root',
      todos: [],
      messages: [
        {
          id: 'parent',
          type: 'toolCall',
          toolName: 'spawn_subagent',
          toolInput: null,
          toolStatus: 'success',
          childTree: {
            id: 'child',
            todos: [],
            messages: [
              {
                id: 'proposal',
                type: 'toolCall',
                toolName: 'knowledge_propose_edit',
                toolInput: null,
                toolStatus: 'success',
                toolResult: JSON.stringify(proposal),
              },
            ],
          },
        },
      ],
    };
    expect(findKnowledgeProposal(tree, proposal.suggestionId)).toEqual(proposal);
    expect(findKnowledgeProposal(tree, 'different')).toBeNull();
  });
});
