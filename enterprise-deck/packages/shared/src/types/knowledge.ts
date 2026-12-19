export const KNOWLEDGE_HOST_PROTOCOL_VERSION = 1 as const;
export const KNOWLEDGE_SELECTION_MAX_BLOCKS = 32;
export const KNOWLEDGE_SELECTION_MAX_QUOTE_LENGTH = 16_384;
export const KNOWLEDGE_PATH_MAX_DEPTH = 64;
export const KNOWLEDGE_PATH_MAX_KEY_LENGTH = 4_096;
export const KNOWLEDGE_SCOPE_MAX_BREADCRUMB_TITLE_LENGTH = 512;
export const KNOWLEDGE_HOST_MESSAGE_MAX_LENGTH = 1_024;
export const KNOWLEDGE_HOST_TO_GUEST_CHANNEL = 'verdent:knowledge:host' as const;
export const KNOWLEDGE_GUEST_TO_HOST_CHANNEL = 'verdent:knowledge:guest' as const;

export const KNOWLEDGE_HOST_LOCALES = [
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'ko',
  'es',
  'pt',
  'fr',
  'de',
  'it',
  'tr',
  'ar',
] as const;

export const KNOWLEDGE_AGENT_TOOL_NAMES = {
  readReference: 'knowledge_read_reference',
  proposeEdit: 'knowledge_propose_edit',
  applyEdit: 'knowledge_apply_edit',
  writeDocument: 'knowledge_write_document',
  commandCapabilities: 'knowledge_command_capabilities',
  executeCommand: 'knowledge_execute_command',
} as const;

export type KnowledgeHostLocale = (typeof KNOWLEDGE_HOST_LOCALES)[number];

export interface KnowledgeDocumentSelectionAnchor {
  kind: 'document_blocks';
  blockIds: string[];
}

export interface KnowledgeSelectionReference {
  version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
  libraryId: string;
  libraryKind: 'personal' | 'shared';
  pageId: string;
  title: string;
  contentType: 'document';
  source: 'draft' | 'published';
  pageRevision: number;
  draftRevision: number | null;
  contentSha256: string;
  anchor: KnowledgeDocumentSelectionAnchor;
  quote: string;
  deepLink: string;
}

export interface KnowledgePathSegment {
  id: string;
  title: string;
  kind: 'folder' | 'document';
}

/** Provider-neutral stable path returned by the permission-filtered Catalog. */
export interface KnowledgeDocumentPath {
  version: 1;
  provider: string;
  sourceId: string;
  spaceId: string;
  nodeId: string;
  segments: KnowledgePathSegment[];
  pathKey: string;
  displayPath: string;
  pathHash: string;
  pathVersion: number;
}

/** A retrieval scope snapshot. Enterprise resolves its stable identity again before search. */
export interface KnowledgeScopeReference {
  version: 1;
  sourceId: string;
  spaceId: string;
  nodeId: string;
  scope: 'space' | 'subtree' | 'document';
  pathKey: string;
  pathHash: string;
  breadcrumb: string[];
}

export interface KnowledgeHostPreferences {
  version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
  theme: 'light' | 'dark';
  locale: KnowledgeHostLocale;
  direction: 'ltr' | 'rtl';
}

export interface KnowledgeAddSelectionRequest {
  version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
  requestId: string;
  reference: KnowledgeSelectionReference;
}

export interface KnowledgeAddSelectionResult {
  version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
  requestId: string;
  ok: boolean;
  message?: string;
}

export type KnowledgeHostToGuestMessage =
  | {
      channel: typeof KNOWLEDGE_HOST_TO_GUEST_CHANNEL;
      version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
      type: 'preferences';
      preferences: KnowledgeHostPreferences;
    }
  | {
      channel: typeof KNOWLEDGE_HOST_TO_GUEST_CHANNEL;
      version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
      type: 'add-selection-result';
      result: KnowledgeAddSelectionResult;
    };

export interface KnowledgeGuestToHostMessage {
  channel: typeof KNOWLEDGE_GUEST_TO_HOST_CHANNEL;
  version: typeof KNOWLEDGE_HOST_PROTOCOL_VERSION;
  type: 'add-selection';
  request: KnowledgeAddSelectionRequest;
}

export interface KnowledgeBlockSnapshot {
  blockId: string;
  text: string;
  blockSha256: string;
}

export interface KnowledgeReadReferenceInput {
  reference: KnowledgeSelectionReference;
}

export interface KnowledgeReadReferenceResult {
  reference: KnowledgeSelectionReference;
  pageRevision: number;
  /** Null when Knowledge intentionally withholds drafts from a read-only caller. */
  draftRevision: number | null;
  contentSha256: string;
  stale: boolean;
  blocks: KnowledgeBlockSnapshot[];
}

export interface KnowledgeProposeEditInput {
  reference: KnowledgeSelectionReference;
  targetBlockId: string;
  baseDraftRevision: number;
  expectedBlockSha256: string;
  replacementText: string;
  comment?: string;
  clientId: string;
}

export interface KnowledgeProposeEditResult {
  suggestionId: string;
  suggestionRevision: number;
  status: 'open';
  libraryId: string;
  pageId: string;
  targetBlockId: string;
  baseDraftRevision: number;
  expectedBlockSha256: string;
  beforeText: string;
  afterText: string;
  deepLink: string;
}

export interface KnowledgeApplyEditInput {
  libraryId: string;
  pageId: string;
  suggestionId: string;
  expectedSuggestionRevision: number;
  expectedDraftRevision: number;
  clientId: string;
}

export type KnowledgeApplyEditResult =
  | {
      status: 'accepted';
      draftRevision: number;
      contentSha256: string;
      deepLink: string;
    }
  | {
      status: 'conflict';
      currentDraftRevision: number;
      message: string;
      deepLink: string;
    };

export interface KnowledgeWriteDocumentInput {
  operation: 'create' | 'replace';
  /** Host-injected current-turn target. The model never supplies source identifiers. */
  targetScope?: KnowledgeScopeReference;
  /** Host-injected Verdent Knowledge page target from a current-turn selection. */
  targetReference?: KnowledgeSelectionReference;
  title?: string;
  body: string;
  clientId: string;
}

export interface KnowledgeWriteDocumentResult {
  provider: string;
  sourceId: string;
  spaceId: string;
  nodeId: string;
  title: string;
  state: 'draft' | 'saved';
  deepLink: string;
  /** Server-issued document scope used for same-turn command chaining. */
  targetScope?: KnowledgeScopeReference;
  /** Present for Verdent Knowledge drafts; omitted for providers without revisions. */
  pageRevision?: number;
  draftRevision?: number;
}

export interface KnowledgeCommandTarget {
  /** Host-injected current-turn target. The model never supplies source identifiers. */
  targetScope?: KnowledgeScopeReference;
  /** Host-injected Verdent Knowledge page target from a current-turn selection. */
  targetReference?: KnowledgeSelectionReference;
}

export interface KnowledgeCommandCapability {
  action: string;
  label: string;
  effect: 'read' | 'write';
  risk: 'low' | 'medium' | 'high' | 'critical';
  available: boolean;
  /** Provider-owned, model-facing invocation contract for this exact command. */
  usage?: string;
}

export interface KnowledgeCommandCapabilitiesInput extends KnowledgeCommandTarget {}

export interface KnowledgeCommandCapabilitiesResult {
  provider: 'verdent_knowledge' | 'feishu';
  authorized: boolean;
  commands: KnowledgeCommandCapability[];
}

export interface KnowledgeCommandInput extends KnowledgeCommandTarget {
  action: string;
  arguments?: string[];
  pathParameters?: Record<string, string>;
  query?: Record<string, string[]>;
  body?: unknown;
  clientId: string;
  confirmed: boolean;
}

export interface KnowledgeCommandPrepareResult {
  provider: 'verdent_knowledge' | 'feishu';
  command: KnowledgeCommandCapability;
}

export interface KnowledgeCommandResult {
  provider: 'verdent_knowledge' | 'feishu';
  action: string;
  label: string;
  effect: 'read' | 'write';
  risk: 'low' | 'medium' | 'high' | 'critical';
  output: unknown;
}

const libraryIdPattern = /^klib_[a-f0-9]{32}$/;
const pageIdPattern = /^kpage_[a-f0-9]{32}$/;
const blockIdPattern = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/;
const sha256Pattern = /^[a-f0-9]{64}$/i;
const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/;
// Provider-owned opaque IDs may contain namespace separators (for example
// Filez uses `ns:7`). The canonical path encoder keeps those separators out of
// path segments, so accepting `:` here does not relax path-key validation.
const stableIdPattern = /^[A-Za-z0-9][A-Za-z0-9_.~:-]{0,255}$/;
const pathKeyPattern = /^\/[A-Za-z0-9~.-]+(?:\/[A-Za-z0-9~.-]+)*$/;
const pathHashPattern = /^sha256:[a-f0-9]{64}$/;
const locales = new Set<string>(KNOWLEDGE_HOST_LOCALES);

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function safeString(value: unknown, maximumLength: number, allowEmpty = false): string | null {
  if (
    typeof value !== 'string' ||
    value.length > maximumLength ||
    (!allowEmpty && value.trim() === '')
  ) {
    return null;
  }
  return value;
}

function positiveInteger(value: unknown): number | null {
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : null;
}

function safeDeepLink(value: unknown): string | null {
  const raw = safeString(value, 2_048);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function safeStableId(value: unknown): string | null {
  return typeof value === 'string' && stableIdPattern.test(value) ? value : null;
}

function safePathKey(value: unknown): string | null {
  return typeof value === 'string' && value.length <= KNOWLEDGE_PATH_MAX_KEY_LENGTH &&
      pathKeyPattern.test(value)
    ? value
    : null;
}

function safeBreadcrumb(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > KNOWLEDGE_PATH_MAX_DEPTH) {
    return null;
  }
  const breadcrumb = value.filter((item): item is string =>
    typeof item === 'string' && item.trim().length > 0 &&
      item.length <= KNOWLEDGE_SCOPE_MAX_BREADCRUMB_TITLE_LENGTH && !/[\u0000-\u001f\u007f]/.test(item));
  return breadcrumb.length === value.length ? breadcrumb : null;
}

export function parseKnowledgeDocumentPath(value: unknown): KnowledgeDocumentPath | null {
  const input = record(value);
  if (!input || input.version !== 1 || !Array.isArray(input.segments)) return null;
  const provider = safeStableId(input.provider);
  const sourceId = safeStableId(input.sourceId);
  const spaceId = safeStableId(input.spaceId);
  const nodeId = safeStableId(input.nodeId);
  const pathKey = safePathKey(input.pathKey);
  const displayPath = safeString(input.displayPath, KNOWLEDGE_PATH_MAX_KEY_LENGTH, true);
  const pathVersion = positiveInteger(input.pathVersion);
  if (
    !provider || !sourceId || !spaceId || !nodeId || !pathKey || displayPath === null ||
    !pathVersion || !pathHashPattern.test(String(input.pathHash)) ||
    input.segments.length > KNOWLEDGE_PATH_MAX_DEPTH || /[\u0000-\u001f\u007f]/.test(displayPath)
  ) {
    return null;
  }
  const segments = input.segments.flatMap(item => {
    const segment = record(item);
    const id = safeStableId(segment?.id);
    const title = safeString(segment?.title, KNOWLEDGE_SCOPE_MAX_BREADCRUMB_TITLE_LENGTH);
    if (
      !segment || !id || !title || /[\u0000-\u001f\u007f]/.test(title) ||
      (segment.kind !== 'folder' && segment.kind !== 'document')
    ) {
      return [];
    }
    return [{ id, title, kind: segment.kind } satisfies KnowledgePathSegment];
  });
  if (segments.length !== input.segments.length) return null;
  const expectedNodeId = segments.at(-1)?.id ?? spaceId;
  if (nodeId !== expectedNodeId) return null;
  return {
    version: 1,
    provider,
    sourceId,
    spaceId,
    nodeId,
    segments,
    pathKey,
    displayPath,
    pathHash: String(input.pathHash),
    pathVersion,
  };
}

export function parseKnowledgeScopeReference(value: unknown): KnowledgeScopeReference | null {
  const input = record(value);
  if (!input || input.version !== 1) return null;
  const sourceId = safeStableId(input.sourceId);
  const spaceId = safeStableId(input.spaceId);
  const nodeId = safeStableId(input.nodeId);
  const pathKey = safePathKey(input.pathKey);
  const breadcrumb = safeBreadcrumb(input.breadcrumb);
  if (
    !sourceId || !spaceId || !nodeId || !pathKey || !breadcrumb ||
    !pathHashPattern.test(String(input.pathHash)) ||
    !['space', 'subtree', 'document'].includes(String(input.scope))
  ) {
    return null;
  }
  return {
    version: 1,
    sourceId,
    spaceId,
    nodeId,
    scope: input.scope as KnowledgeScopeReference['scope'],
    pathKey,
    pathHash: String(input.pathHash),
    breadcrumb,
  };
}

export function parseKnowledgeSelectionReference(
  value: unknown,
): KnowledgeSelectionReference | null {
  const input = record(value);
  const anchor = record(input?.anchor);
  if (!input || !anchor || input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION) return null;
  if (!libraryIdPattern.test(String(input.libraryId)) || !pageIdPattern.test(String(input.pageId))) {
    return null;
  }
  if (input.libraryKind !== 'personal' && input.libraryKind !== 'shared') return null;
  if (input.contentType !== 'document') return null;
  if (input.source !== 'draft' && input.source !== 'published') return null;
  const pageRevision = positiveInteger(input.pageRevision);
  const draftRevision = input.draftRevision === null ? null : positiveInteger(input.draftRevision);
  if (
    !pageRevision ||
    (input.source === 'draft' && !draftRevision) ||
    (input.source === 'published' && draftRevision !== null)
  ) {
    return null;
  }
  if (!sha256Pattern.test(String(input.contentSha256))) return null;
  if (anchor.kind !== 'document_blocks' || !Array.isArray(anchor.blockIds)) return null;
  if (anchor.blockIds.length === 0 || anchor.blockIds.length > KNOWLEDGE_SELECTION_MAX_BLOCKS) {
    return null;
  }
  const blockIds = anchor.blockIds.filter((item): item is string => typeof item === 'string');
  if (
    blockIds.length !== anchor.blockIds.length ||
    blockIds.some(id => !blockIdPattern.test(id)) ||
    new Set(blockIds).size !== blockIds.length
  ) {
    return null;
  }
  const title = safeString(input.title, 512);
  const quote = safeString(input.quote, KNOWLEDGE_SELECTION_MAX_QUOTE_LENGTH, true);
  const deepLink = safeDeepLink(input.deepLink);
  if (title === null || quote === null || deepLink === null) return null;
  return {
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    libraryId: String(input.libraryId),
    libraryKind: input.libraryKind,
    pageId: String(input.pageId),
    title,
    contentType: 'document',
    source: input.source,
    pageRevision,
    draftRevision,
    contentSha256: String(input.contentSha256).toLowerCase(),
    anchor: { kind: 'document_blocks', blockIds },
    quote,
    deepLink,
  };
}

export function parseKnowledgeHostPreferences(value: unknown): KnowledgeHostPreferences | null {
  const input = record(value);
  if (!input || input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION) return null;
  if (input.theme !== 'light' && input.theme !== 'dark') return null;
  if (typeof input.locale !== 'string' || !locales.has(input.locale)) return null;
  const direction = input.locale === 'ar' ? 'rtl' : 'ltr';
  if (input.direction !== direction) return null;
  return {
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    theme: input.theme,
    locale: input.locale as KnowledgeHostLocale,
    direction,
  };
}

export function parseKnowledgeAddSelectionRequest(
  value: unknown,
): KnowledgeAddSelectionRequest | null {
  const input = record(value);
  if (
    !input ||
    input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION ||
    !requestIdPattern.test(String(input.requestId))
  ) {
    return null;
  }
  const reference = parseKnowledgeSelectionReference(input.reference);
  return reference
    ? {
        version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
        requestId: String(input.requestId),
        reference,
      }
    : null;
}

export function parseKnowledgeAddSelectionResult(
  value: unknown,
): KnowledgeAddSelectionResult | null {
  const input = record(value);
  if (
    !input ||
    input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION ||
    !requestIdPattern.test(String(input.requestId)) ||
    typeof input.ok !== 'boolean'
  ) {
    return null;
  }
  const message =
    input.message === undefined
      ? undefined
      : safeString(input.message, KNOWLEDGE_HOST_MESSAGE_MAX_LENGTH, true);
  if (message === null) return null;
  return {
    version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
    requestId: String(input.requestId),
    ok: input.ok,
    ...(message === undefined ? {} : { message }),
  };
}

export function parseKnowledgeHostToGuestMessage(
  value: unknown,
): KnowledgeHostToGuestMessage | null {
  const input = record(value);
  if (
    !input ||
    input.channel !== KNOWLEDGE_HOST_TO_GUEST_CHANNEL ||
    input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION
  ) {
    return null;
  }
  if (input.type === 'preferences') {
    const preferences = parseKnowledgeHostPreferences(input.preferences);
    return preferences
      ? {
          channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
          version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
          type: 'preferences',
          preferences,
        }
      : null;
  }
  if (input.type === 'add-selection-result') {
    const result = parseKnowledgeAddSelectionResult(input.result);
    return result
      ? {
          channel: KNOWLEDGE_HOST_TO_GUEST_CHANNEL,
          version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
          type: 'add-selection-result',
          result,
        }
      : null;
  }
  return null;
}

export function parseKnowledgeGuestToHostMessage(
  value: unknown,
): KnowledgeGuestToHostMessage | null {
  const input = record(value);
  if (
    !input ||
    input.channel !== KNOWLEDGE_GUEST_TO_HOST_CHANNEL ||
    input.version !== KNOWLEDGE_HOST_PROTOCOL_VERSION ||
    input.type !== 'add-selection'
  ) {
    return null;
  }
  const request = parseKnowledgeAddSelectionRequest(input.request);
  return request
    ? {
        channel: KNOWLEDGE_GUEST_TO_HOST_CHANNEL,
        version: KNOWLEDGE_HOST_PROTOCOL_VERSION,
        type: 'add-selection',
        request,
      }
    : null;
}
