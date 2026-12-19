import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
} from '@verdent/shared';

export type KnowledgeProposalPresentation = {
  kind: 'knowledge_proposal';
  pageTitle: string;
  suggestionId: string;
  suggestionRevision: number;
  status: 'open';
  libraryId: string;
  pageId: string;
  targetBlockId: string;
  baseDraftRevision: number;
  beforeText: string;
  afterText: string;
  deepLink: string;
};

export type KnowledgeApplyPresentation =
  | {
      kind: 'knowledge_apply_result';
      suggestionId: string;
      status: 'accepted';
      draftRevision: number;
      contentSha256: string;
      deepLink: string;
    }
  | {
      kind: 'knowledge_apply_result';
      suggestionId: string;
      status: 'conflict';
      currentDraftRevision: number;
      message: string;
      deepLink: string;
    }
  | {
      kind: 'knowledge_apply_cancelled';
      suggestionId: string;
      status: 'cancelled';
      message: string;
    };

export type KnowledgeErrorPresentation = {
  kind: 'knowledge_error';
  message: string;
};

export type KnowledgeWritePresentation =
  | {
      kind: 'knowledge_write_result';
      status: 'created' | 'replaced';
      operation: 'create' | 'replace';
      provider: string;
      state: 'draft' | 'saved';
      title: string;
      deepLink: string;
    }
  | {
      kind: 'knowledge_write_cancelled';
      status: 'cancelled';
      operation: 'create' | 'replace';
      title?: string;
      message: string;
    };

export type KnowledgeWriteAuthorizationPresentation = {
  kind: 'knowledge_write_authorization_required';
  status: 'authorization_required';
  provider: string;
  authorizationURL: string;
  message: string;
};

export type KnowledgeCommandPresentation =
  | {
      kind: 'knowledge_command_capabilities';
      provider: 'verdent_knowledge' | 'feishu';
      authorized: boolean;
      commands: Array<{
        action: string;
        label: string;
        effect: 'read' | 'write';
        risk: 'low' | 'medium' | 'high' | 'critical';
        available: boolean;
      }>;
    }
  | {
      kind: 'knowledge_command_result';
      provider: 'verdent_knowledge' | 'feishu';
      action: string;
      label: string;
      effect: 'read' | 'write';
      risk: 'low' | 'medium' | 'high' | 'critical';
      result: unknown;
    }
  | {
      kind: 'knowledge_command_cancelled';
      status: 'cancelled';
      action: string;
      label: string;
      message: string;
    }
  | {
      kind: 'knowledge_command_authorization_required';
      status: 'authorization_required';
      provider: 'feishu';
      authorizationURL: string;
      message: string;
    };

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function parseKnowledgeToolResult(
  value: string | undefined,
):
  | KnowledgeProposalPresentation
  | KnowledgeApplyPresentation
  | KnowledgeWritePresentation
  | KnowledgeWriteAuthorizationPresentation
  | KnowledgeCommandPresentation
  | KnowledgeErrorPresentation
  | null {
  if (!value) return null;
  let payload: Record<string, unknown> | null = null;
  try {
    payload = record(JSON.parse(value) as unknown);
  } catch {
    return null;
  }
  if (!payload) return null;
  if (payload.kind === 'knowledge_error' && typeof payload.message === 'string') {
    return { kind: 'knowledge_error', message: payload.message };
  }
  if (
    payload.kind === 'knowledge_command_capabilities' &&
    (payload.provider === 'verdent_knowledge' || payload.provider === 'feishu') &&
    typeof payload.authorized === 'boolean' &&
    Array.isArray(payload.commands)
  ) {
    return payload as KnowledgeCommandPresentation;
  }
  if (
    payload.kind === 'knowledge_command_result' &&
    (payload.provider === 'verdent_knowledge' || payload.provider === 'feishu') &&
    typeof payload.action === 'string' &&
    typeof payload.label === 'string' &&
    (payload.effect === 'read' || payload.effect === 'write') &&
    ['low', 'medium', 'high', 'critical'].includes(String(payload.risk))
  ) {
    return payload as KnowledgeCommandPresentation;
  }
  if (
    payload.kind === 'knowledge_command_cancelled' &&
    payload.status === 'cancelled' &&
    typeof payload.action === 'string' &&
    typeof payload.label === 'string' &&
    typeof payload.message === 'string'
  ) {
    return payload as KnowledgeCommandPresentation;
  }
  if (
    payload.kind === 'knowledge_command_authorization_required' &&
    payload.status === 'authorization_required' &&
    payload.provider === 'feishu' &&
    typeof payload.authorizationURL === 'string' &&
    typeof payload.message === 'string'
  ) {
    return payload as KnowledgeCommandPresentation;
  }
  if (
    payload.kind === 'knowledge_proposal' &&
    payload.status === 'open' &&
    typeof payload.pageTitle === 'string' &&
    typeof payload.suggestionId === 'string' &&
    typeof payload.suggestionRevision === 'number' &&
    typeof payload.libraryId === 'string' &&
    typeof payload.pageId === 'string' &&
    typeof payload.targetBlockId === 'string' &&
    typeof payload.baseDraftRevision === 'number' &&
    typeof payload.beforeText === 'string' &&
    typeof payload.afterText === 'string' &&
    typeof payload.deepLink === 'string'
  ) {
    return payload as KnowledgeProposalPresentation;
  }
  if (
    payload.kind === 'knowledge_apply_cancelled' &&
    payload.status === 'cancelled' &&
    typeof payload.suggestionId === 'string' &&
    typeof payload.message === 'string'
  ) {
    return payload as KnowledgeApplyPresentation;
  }
  if (
    payload.kind === 'knowledge_apply_result' &&
    typeof payload.suggestionId === 'string' &&
    typeof payload.deepLink === 'string'
  ) {
    if (
      payload.status === 'accepted' &&
      typeof payload.draftRevision === 'number' &&
      typeof payload.contentSha256 === 'string'
    ) {
      return payload as KnowledgeApplyPresentation;
    }
    if (
      payload.status === 'conflict' &&
      typeof payload.currentDraftRevision === 'number' &&
      typeof payload.message === 'string'
    ) {
      return payload as KnowledgeApplyPresentation;
    }
  }
  if (
    payload.kind === 'knowledge_write_authorization_required' &&
    payload.status === 'authorization_required' &&
    typeof payload.provider === 'string' &&
    typeof payload.authorizationURL === 'string' &&
    typeof payload.message === 'string'
  ) {
    return payload as KnowledgeWriteAuthorizationPresentation;
  }
  if (
    payload.kind === 'knowledge_write_result' &&
    (payload.status === 'created' || payload.status === 'replaced') &&
    (payload.operation === 'create' || payload.operation === 'replace') &&
    typeof payload.provider === 'string' &&
    (payload.state === 'draft' || payload.state === 'saved') &&
    typeof payload.title === 'string' &&
    typeof payload.deepLink === 'string'
  ) {
    return payload as KnowledgeWritePresentation;
  }
  if (
    payload.kind === 'knowledge_write_cancelled' &&
    payload.status === 'cancelled' &&
    (payload.operation === 'create' || payload.operation === 'replace') &&
    (payload.title === undefined || typeof payload.title === 'string') &&
    typeof payload.message === 'string'
  ) {
    return payload as KnowledgeWritePresentation;
  }
  return null;
}

function toolMessages(tree: AgentWorkingTreeData): AgentWorkingTreeToolCallMessage[] {
  return tree.messages.flatMap(message => {
    if (message.type !== 'toolCall') return [];
    return [message, ...(message.childTree ? toolMessages(message.childTree) : [])];
  });
}

export function findKnowledgeProposal(
  tree: AgentWorkingTreeData | undefined,
  suggestionId: string | undefined,
): KnowledgeProposalPresentation | null {
  if (!tree || !suggestionId) return null;
  for (const message of toolMessages(tree).reverse()) {
    if (message.toolName !== 'knowledge_propose_edit') continue;
    const result = parseKnowledgeToolResult(message.toolResult);
    if (result?.kind === 'knowledge_proposal' && result.suggestionId === suggestionId) {
      return result;
    }
  }
  return null;
}
