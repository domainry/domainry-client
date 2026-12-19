import type {
  KnowledgeCitationAnchor,
  KnowledgeCitationContext,
  KnowledgeRetrievalCitation,
} from '../Application/KnowledgeAgentToolPort.js';

const CITATION_SCHEME = 'knowledge-citation:';
const CITATION_CONTEXT_TITLE_PREFIX = 'verdent-knowledge-context:';
const MAX_CITATION_CONTEXT_TITLE_LENGTH = 16_384;
const MARKDOWN_LINK = /(?<!!)\[([^\]\r\n]+)\]\(\s*(<[^>\r\n]+>|[^\s)]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;

function citationToken(id: string): string {
  return `${CITATION_SCHEME}//${encodeURIComponent(id)}`;
}

function normalizedTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function parseURL(value: string): URL | null {
  try {
    const parsed = new URL(value);
    return parsed.username || parsed.password ? null : parsed;
  } catch {
    return null;
  }
}

function filezIdentity(value: string): string | null {
  const parsed = parseURL(value);
  if (!parsed || parsed.protocol !== 'filez:' || parsed.hostname !== 'ent') return null;
  const neid = parsed.searchParams.get('neid');
  const nsid = parsed.searchParams.get('nsid');
  return neid && nsid ? `${nsid}\u0000${neid}` : null;
}

function citationDocumentIdentity(citation: KnowledgeRetrievalCitation): string {
  const context = citation.context;
  if (context?.provider && context.spaceId && context.docId) {
    return `document\u0000${context.provider}\u0000${context.spaceId}\u0000${context.docId}`;
  }
  const filez = filezIdentity(citation.url);
  if (filez) return `filez\u0000${filez}`;
  return `url\u0000${citation.url}`;
}

function canonicalizeDocumentCitations(
  citations: KnowledgeRetrievalCitation[],
): {
  citations: KnowledgeRetrievalCitation[];
  byID: Map<string, KnowledgeRetrievalCitation>;
} {
  const byDocument = new Map<string, KnowledgeRetrievalCitation>();
  const byID = new Map<string, KnowledgeRetrievalCitation>();
  for (const citation of citations) {
    const identity = citationDocumentIdentity(citation);
    const canonical = byDocument.get(identity) ?? citation;
    if (!byDocument.has(identity)) byDocument.set(identity, citation);
    byID.set(citation.id, canonical);
  }
  return { citations: [...byDocument.values()], byID };
}

function isKnowledgeLikeURL(value: string, citations: KnowledgeRetrievalCitation[]): boolean {
  // Malformed model output must not turn a private citation token into an
  // ordinary external link. Only exact authority-bound tokens materialize.
  if (/^knowledge-citation(?::|\/|$)/i.test(value)) return true;
  const parsed = parseURL(value);
  if (!parsed) return value.startsWith(CITATION_SCHEME);
  if (parsed.protocol === CITATION_SCHEME ||
    ['filez:', 'feishu:', 'lark:', 'verdent-knowledge:'].includes(parsed.protocol)) {
    return true;
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;
  return citations.some(citation => {
    const allowed = parseURL(citation.url);
    return allowed && ['http:', 'https:'].includes(allowed.protocol) && allowed.origin === parsed.origin;
  });
}

function validPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function validNumberRange(value: unknown, length = 2): value is number[] {
  return Array.isArray(value) && value.length === length && value.every(item =>
    typeof item === 'number' && Number.isFinite(item),
  );
}

function validVisualPreviewURL(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2_048) return false;
  const parsed = parseURL(value);
  return Boolean(
    parsed &&
    ['http:', 'https:'].includes(parsed.protocol) &&
    parsed.search === '' &&
    parsed.hash === '' &&
    /^\/api\/enterprise\/knowledge\/assets\/[a-f0-9]{64}\/preview$/i.test(parsed.pathname),
  );
}

function validVisualMimeType(value: unknown): value is string {
  return typeof value === 'string' &&
    ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(value.toLowerCase());
}

function decodeAnchor(value: unknown, depth = 0): KnowledgeCitationAnchor | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 1) return undefined;
  const raw = value as Record<string, unknown>;
  const anchor: KnowledgeCitationAnchor = {};
  if (validPositiveInteger(raw.page)) anchor.page = raw.page;
  if (validNumberRange(raw.bbox, 4)) anchor.bbox = raw.bbox;
  if (validNumberRange(raw.line_range)) anchor.line_range = raw.line_range;
  if (validPositiveInteger(raw.slide)) anchor.slide = raw.slide;
  if (typeof raw.sheet === 'string' && raw.sheet.length <= 256) anchor.sheet = raw.sheet;
  if (validNumberRange(raw.row_range)) anchor.row_range = raw.row_range;
  if (validNumberRange(raw.time_range_ms)) anchor.time_range_ms = raw.time_range_ms;
  if (Number.isSafeInteger(raw.para_index) && Number(raw.para_index) >= 0) {
    anchor.para_index = Number(raw.para_index);
  }
  if (typeof raw.json_path === 'string' && raw.json_path.length <= 1_024) anchor.json_path = raw.json_path;
  if (typeof raw.html_id === 'string' && raw.html_id.length <= 512) anchor.html_id = raw.html_id;
  if (Array.isArray(raw.regions)) {
    const regions = raw.regions.slice(0, 32)
      .map(region => decodeAnchor(region, depth + 1))
      .filter((region): region is KnowledgeCitationAnchor => Boolean(region));
    if (regions.length) anchor.regions = regions;
  }
  return Object.keys(anchor).length ? anchor : undefined;
}

function decodeContext(value: unknown): KnowledgeCitationContext | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const context: KnowledgeCitationContext = {};
  if (raw.provider === 'verdent_knowledge' || raw.provider === 'feishu' ||
    raw.provider === 'filez' || raw.provider === 'api_push') context.provider = raw.provider;
  if (typeof raw.spaceId === 'string' && raw.spaceId.length <= 128) context.spaceId = raw.spaceId;
  if (typeof raw.docId === 'string' && raw.docId.length <= 256) context.docId = raw.docId;
  if (typeof raw.recordId === 'string' && raw.recordId.length <= 512) context.recordId = raw.recordId;
  if (typeof raw.snippet === 'string' && raw.snippet.length <= 1_024) context.snippet = raw.snippet;
  if (raw.matchType === 'text' || raw.matchType === 'image' || raw.matchType === 'both') {
    context.matchType = raw.matchType;
  }
  if (validPositiveInteger(raw.pageNumber)) context.pageNumber = raw.pageNumber;
  if (validVisualPreviewURL(raw.visualPreviewURL)) context.visualPreviewURL = raw.visualPreviewURL;
  if (validVisualMimeType(raw.visualMimeType)) context.visualMimeType = raw.visualMimeType.toLowerCase();
  if (validPositiveInteger(raw.visualWidth)) context.visualWidth = raw.visualWidth;
  if (validPositiveInteger(raw.visualHeight)) context.visualHeight = raw.visualHeight;
  const anchor = decodeAnchor(raw.anchor);
  if (anchor) context.anchor = anchor;
  return Object.keys(context).length ? context : undefined;
}

export function encodeKnowledgeCitationContextTitle(
  context: KnowledgeCitationContext | undefined,
): string | undefined {
  const normalized = decodeContext(context);
  if (!normalized) return undefined;
  try {
    const encoded = CITATION_CONTEXT_TITLE_PREFIX + encodeURIComponent(JSON.stringify(normalized));
    return encoded.length <= MAX_CITATION_CONTEXT_TITLE_LENGTH ? encoded : undefined;
  } catch {
    return undefined;
  }
}

export function decodeKnowledgeCitationContextTitle(
  value: string | undefined,
): KnowledgeCitationContext | undefined {
  if (!value?.startsWith(CITATION_CONTEXT_TITLE_PREFIX) ||
    value.length > MAX_CITATION_CONTEXT_TITLE_LENGTH) return undefined;
  try {
    return decodeContext(JSON.parse(decodeURIComponent(value.slice(CITATION_CONTEXT_TITLE_PREFIX.length))));
  } catch {
    return undefined;
  }
}

function materializedCitationLink(label: string, citation: KnowledgeRetrievalCitation): string {
  const contextTitle = encodeKnowledgeCitationContextTitle(citation.context);
  return `[${label}](${citation.url}${contextTitle ? ` "${contextTitle}"` : ''})`;
}

function sanitizeMarkdownLine(
  line: string,
  citations: KnowledgeRetrievalCitation[],
  canonicalByID: Map<string, KnowledgeRetrievalCitation>,
): string {
  const byToken = new Map(citations.map(citation => [
    citationToken(citation.id),
    canonicalByID.get(citation.id) ?? citation,
  ]));
  const byURL = new Map(citations.map(citation => [
    citation.url,
    canonicalByID.get(citation.id) ?? citation,
  ]));
  const byFilezIdentity = new Map(
    citations.flatMap(citation => {
      const identity = filezIdentity(citation.url);
      return identity ? [[identity, canonicalByID.get(citation.id) ?? citation] as const] : [];
    }),
  );
  const titleGroups = new Map<string, KnowledgeRetrievalCitation[]>();
  const canonicalCitations = [...new Set(citations.map(citation =>
    canonicalByID.get(citation.id) ?? citation))];
  for (const citation of canonicalCitations) {
    const title = normalizedTitle(citation.title);
    titleGroups.set(title, [...(titleGroups.get(title) ?? []), citation]);
  }

  return line.replace(MARKDOWN_LINK, (_match, rawLabel: string, rawTarget: string) => {
    const target = rawTarget.startsWith('<') && rawTarget.endsWith('>')
      ? rawTarget.slice(1, -1)
      : rawTarget;
    const exact = byToken.get(target) ?? byURL.get(target);
    if (exact) return materializedCitationLink(rawLabel, exact);

    const identity = filezIdentity(target);
    const stableFilez = identity ? byFilezIdentity.get(identity) : undefined;
    if (stableFilez) return materializedCitationLink(rawLabel, stableFilez);

    const sameTitle = titleGroups.get(normalizedTitle(rawLabel));
    if (sameTitle?.length === 1) return materializedCitationLink(rawLabel, sameTitle[0]!);

    // A model-generated Knowledge URL that cannot be bound to this turn's
    // permission-filtered result is not clickable. Unrelated ordinary links
    // remain untouched because they are outside this integrity boundary.
    return isKnowledgeLikeURL(target, citations) ? rawLabel : _match;
  });
}

function citationURLsInLine(
  line: string,
  trustedURLs: Set<string>,
): string[] {
  return [...line.matchAll(MARKDOWN_LINK)].flatMap(match => {
    const rawTarget = match[2] ?? '';
    const target = rawTarget.startsWith('<') && rawTarget.endsWith('>')
      ? rawTarget.slice(1, -1)
      : rawTarget;
    return trustedURLs.has(target) ? [target] : [];
  });
}

function removeRedundantPreviewCitationFooters(
  lines: string[],
  citations: KnowledgeRetrievalCitation[],
): string[] {
  const trustedURLs = new Set(citations.map(citation => citation.url));
  const seenURLs = new Set<string>();
  const output: string[] = [];
  let lastContentIndex = lines.length - 1;
  while (lastContentIndex >= 0 && lines[lastContentIndex]!.trim() === '') {
    lastContentIndex -= 1;
  }
  let fence: '`' | '~' | null = null;
  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^\s*(```+|~~~+)/)?.[1];
    if (marker) {
      const kind = marker[0] as '`' | '~';
      if (fence === null) fence = kind;
      else if (fence === kind) fence = null;
      output.push(line);
      continue;
    }
    if (fence !== null) {
      output.push(line);
      continue;
    }
    const lineURLs = citationURLsInLine(line, trustedURLs);
    const footerLabel = line.replace(MARKDOWN_LINK, '').replace(/[*_`]/g, '').trim();
    const isLocalizedFooter = index === lastContentIndex && footerLabel.length > 1 &&
      footerLabel.length <= 80 && /[：:]$/.test(footerLabel);
    if (isLocalizedFooter && lineURLs.length > 0 && lineURLs.every(url => seenURLs.has(url))) {
      if (output.at(-1)?.trim() === '') output.pop();
      continue;
    }
    lineURLs.forEach(url => seenURLs.add(url));
    output.push(line);
  }
  return output;
}

/**
 * Replace model-facing citation tokens with the authority-owned URL map and
 * reject rewritten Knowledge links before the final assistant message is
 * persisted. Fenced code blocks are intentionally left byte-for-byte intact.
 */
export function enforceKnowledgeCitationIntegrity(
  markdown: string,
  citations: KnowledgeRetrievalCitation[],
): string {
  if (citations.length === 0) return markdown;
  const selected = citations.find(citation => citation.selectedSource);
  const rawAuthority = selected ? [selected] : citations;
  const canonical = canonicalizeDocumentCitations(rawAuthority);
  const authority = canonical.citations;
  if (!markdown) return selected ? materializedCitationLink(selected.title, selected) : markdown;
  let fence: '`' | '~' | null = null;
  const sanitizedLines = markdown
    .split('\n')
    .map(line => {
      const marker = line.match(/^\s*(```+|~~~+)/)?.[1];
      if (marker) {
        const kind = marker[0] as '`' | '~';
        if (fence === null) fence = kind;
        else if (fence === kind) fence = null;
        return line;
      }
      if (fence !== null) return line;
      const sanitized = sanitizeMarkdownLine(line, rawAuthority, canonical.byID);
      if (!selected) return sanitized;
      // Source presentation belongs to the validated selection, not a second
      // model-generated link that can silently point to a different page.
      return sanitized.replace(MARKDOWN_LINK, (match, _label: string, target: string) =>
        target === selected.url ? '' : match,
      );
    });
  const body = removeRedundantPreviewCitationFooters(sanitizedLines, authority).join('\n');
  return selected
    ? [materializedCitationLink(selected.title, selected), body.trim()].filter(Boolean).join('\n\n')
    : body;
}

export function knowledgeCitationPromptToken(id: string): string {
  return citationToken(id);
}
