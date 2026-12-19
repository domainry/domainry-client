/**
 * Input conversion utilities: verdent-deck AgentDownstreamMessage → ts-agent UserInput.
 *
 * Lives in @verdent/shared so consumers (packages/core, packages/main) do not need
 * to depend on @verdent/agent-app at runtime; the only @verdent/agent-app reference
 * here is `import type` for protocol shapes (declared as optional peerDependency).
 *
 * These functions are pure and stateless — no side effects.
 */
import type { RunAgentRequest } from '@verdent/agent-app';
import {
  type KnowledgeSelectionReference,
  parseKnowledgeScopeReference,
} from '../../types/knowledge.js';
import type {
  AgentDownstreamMessage,
  UserMentionMessageContent,
  UserMessageContent,
} from '../../types/message.js';

/** Alias for ts-agent's UserInput to avoid importing from @verdent/agent-core directly */
type AgentAppUserInput = RunAgentRequest['input'];
type AgentAppUserInputPart = Extract<AgentAppUserInput, { parts: unknown[] }>['parts'][number];
type TsAgentImageAnnotationMentionPart = {
  type: 'mention';
  subtype: 'image-annotation';
  name: string;
  imagePath: string;
  maskPath: string;
  comment: string;
};
type TsAgentKnowledgeMentionPart = {
  type: 'mention';
  subtype: 'knowledge';
  name: string;
  reference: KnowledgeSelectionReference;
};
export type TsAgentUserInputPart =
  | AgentAppUserInputPart
  | TsAgentImageAnnotationMentionPart
  | TsAgentKnowledgeMentionPart;
export type TsAgentUserInput = string | { parts: TsAgentUserInputPart[] };

/**
 * Convert verdent-deck UserMessageContent[] to ts-agent UserInput.
 * ts-agent UserInput = string | { parts: UserInputPart[] }
 */
export function convertPromptToInput(
  content: UserMessageContent[],
  rawText: string,
): TsAgentUserInput {
  if (content.length === 0) return rawText || '';

  // Single text → string shortcut (most common case)
  const first = content[0];
  if (content.length === 1 && first?.type === 'text') {
    return first.text;
  }

  const parts = convertPromptToInputParts(content, rawText);
  if (parts.length > 0) return { parts };
  return rawText || '';
}

export function convertPromptToInputParts(
  content: UserMessageContent[],
  rawText: string,
): TsAgentUserInputPart[] {
  if (content.length === 0) {
    return rawText ? [{ type: 'text', text: rawText }] : [];
  }

  return content.map(convertContentPart).filter((p): p is TsAgentUserInputPart => p !== null);
}

export function convertPromptPlanRulesToRunOptions(
  planRules: AgentDownstreamMessage<'prompt'>['body']['prompt']['planRules'],
): { rules: string[] } | undefined {
  const rules = (planRules ?? []).map(rule => rule.content.trim()).filter(rule => rule.length > 0);
  return rules.length > 0 ? { rules } : undefined;
}

/**
 * 把 deck prompt 上的用户 turn 配置收敛成 ts-agent transcript 元数据。
 */
export function buildUserTurnMetadata(
  prompt: AgentDownstreamMessage<'prompt'>['body']['prompt'],
): RunAgentRequest['userTurnMetadata'] {
  const metadata: NonNullable<RunAgentRequest['userTurnMetadata']> = {
    mode: prompt.mode === 'manager' ? 'manager' : prompt.mode,
    agentModel: prompt.agentModel,
    planModel: prompt.planModel,
    reviewModel: prompt.reviewModel,
    thinkLevel: prompt.thinkLevel,
    ...('multiModelEnabled' in prompt && prompt.multiModelEnabled !== undefined
      ? { multiModelEnabled: prompt.multiModelEnabled }
      : {}),
    planRules: prompt.usedPlanRules?.map(rule => ({
      id: rule.id,
      type: rule.type,
      name: rule.name,
    })),
  };

  if ('presetId' in prompt && typeof prompt.presetId === 'string') {
    metadata.presetId = prompt.presetId;
  }

  if ('longRun' in prompt && prompt.longRun) {
    metadata.longRun = prompt.longRun;
  }

  if ('effort' in prompt && typeof prompt.effort === 'string') {
    metadata.effort = prompt.effort;
  }

  if ('speed' in prompt && prompt.speed === 'fast') {
    metadata.speed = prompt.speed;
  }

  if ('context_window_tokens' in prompt && typeof prompt.context_window_tokens === 'number') {
    metadata.contextWindowTokens = prompt.context_window_tokens;
  }

  return metadata;
}

/**
 * Convert a Deck reasoning level to a legacy token budget; provider-native
 * efforts travel separately. Additional positive server-defined levels must
 * remain enabled rather than silently becoming level zero.
 */
export function convertThinkLevelToBudget(level: number): number {
  const budgetMap: Record<number, number> = {
    0: 0,
    1: 4000,
    2: 10000,
    3: 20000,
    4: 31999,
    5: 32000,
  };
  return budgetMap[level] ?? (level > 0 ? 32000 : 0);
}

function convertContentPart(content: UserMessageContent): TsAgentUserInputPart | null | undefined {
  switch (content.type) {
    case 'text':
      return { type: 'text', text: content.text };
    case 'command':
      return { type: 'command', command: content.command, content: content.content };
    case 'img':
      return {
        type: 'image',
        path: content.path,
        alt: content.alt,
        size: content.size,
        mimeType: content.mimeType,
      };
    case 'mention':
      return convertMention(content);
    case 'display_label':
      return content.message ? { type: 'text', text: content.message } : null;
  }
}

function convertMention(
  mention: UserMentionMessageContent,
): TsAgentUserInputPart | null | undefined {
  switch (mention.subtype) {
    case 'fs':
    case undefined:
      return {
        type: 'mention',
        subtype: mention.isDirectory ? 'folder' : 'file',
        path: mention.path,
        name: mention.name,
        startLine: numberOrUndefined(mention.startLine),
        endLine: numberOrUndefined(mention.endLine),
        selectContent: mention.selectContent,
      };
    case 'session':
      return {
        type: 'mention',
        subtype: 'session',
        name: mention.name,
        sessionId: mention.sessionId,
      };
    case 'conflict':
      return {
        type: 'mention',
        subtype: 'conflict',
        path: mention.path,
        name: mention.name,
      };
    case 'plan':
      return {
        type: 'mention',
        subtype: 'plan',
        planId: mention.planId,
        sessionId: mention.sessionId,
        name: mention.name,
        path: mention.path,
        startPos: mention.startPos,
        endPos: mention.endPos,
        startLine: numberOrUndefined(mention.startLine),
        endLine: numberOrUndefined(mention.endLine),
        selectContent: mention.selectContent,
        mtimeMs: mention.mtimeMs,
      };
    case 'skill':
      return {
        type: 'mention',
        subtype: 'skill',
        skillId: mention.skillId,
        name: mention.name,
        description: mention.description,
        scope: mention.scope,
      };
    case 'terminal':
      return {
        type: 'mention',
        subtype: 'terminal',
        terminalId: mention.terminalId,
        name: mention.name,
        selectContent: mention.selectContent,
      };
    case 'subagent':
      return {
        type: 'mention',
        subtype: 'subagent',
        name: mention.name,
        color: mention.color,
        description: mention.description,
      };
    case 'project':
      return {
        type: 'mention',
        subtype: 'project',
        projectId: mention.projectId,
        name: mention.name,
        workspaceId: mention.workspaceId,
        workspaceName: mention.workspaceName,
        projectPath: mention.projectPath,
        branch: mention.branch,
      };
    case 'image-annotation':
      return {
        type: 'mention',
        subtype: 'image-annotation',
        name: mention.name,
        imagePath: mention.imagePath,
        maskPath: mention.maskPath,
        comment: mention.comment,
      };
    case 'knowledge':
      return {
        type: 'mention',
        subtype: 'knowledge',
        name: mention.name,
        reference: mention.reference,
      };
    case 'knowledge_scope':
      {
        const reference = parseKnowledgeScopeReference(mention.reference);
        if (!reference) throw new Error('The selected Knowledge scope is invalid. Please select it again.');
        return {
          type: 'text',
          text: [
            '[Knowledge search path filter]',
            'This @ selection does not itself request a search.',
            'The host has bound this reference as the current retrieval path scope; do not add or override path parameters in tool arguments.',
            'For a Knowledge search or read request, this remote path is the exclusive evidence boundary.',
            'You may inspect an attached image to form search terms, but do not scan, open, download, or compare local files to identify or verify the remote Knowledge document.',
            `Path prefix: ${reference.pathKey}`,
            `Scope reference JSON: ${JSON.stringify(reference)}`,
          ].join('\n'),
        };
      }
  }

  return null;
}

/**
 * Normalize line-number fields. ProseMirror node attrs / JSON serialization
 * can turn an `undefined` line number into `null`, but ts-agent's
 * `resolveFileMention` only treats `undefined` as "no range". Coerce any
 * non-number value (null, NaN, etc.) back to `undefined` so the downstream
 * range branch is not entered with bogus values like `:null-null`.
 */
function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

// Exposed for unit tests only.
export const __testables__ = { numberOrUndefined, buildUserTurnMetadata };
