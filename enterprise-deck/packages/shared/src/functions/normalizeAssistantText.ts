import { parseReplyTag } from './parseReplyTag.js';
import { transformMarkdownProse } from './transformMarkdownProse.js';
import type { UserMessageBody } from '../types/index.js';
import { messageSerializer } from './MessageSerializer.js';

const SILENT_TAG_RE = /\(silent\)/gi;
const SILENT_TAG_TEST_RE = /\(silent\)/i;
const NO_REPLY_RE = /ONLY:\s*NO_REPLY/gi;
const NO_REPLY_TEST_RE = /ONLY:\s*NO_REPLY/i;
/**
 * 与信息流对齐：通用控制文本不参与对外展示（含网关 outbound）。
 */
const TASK_SUMMARY_LINE_RE = /^\[Task Summary\].*(?:\r?\n|$)/gm;
const LESSON_TAG_RE = /<lesson\b[^>]*>([\s\S]*?)<\/lesson>/gi;
const LESSON_OPEN_TAG_RE = /<lesson\b[^>]*>/gi;
const LESSON_CLOSE_TAG_RE = /<\/lesson>/gi;
const RUNTIME_ONLY_ASSISTANT_TEXTS = new Set([
  '[Turn was cancelled before completion.]',
  '[System bridge after tool results]',
  '[Tool result role bridge]',
  '[Internal conversation structure repaired.]',
  '[Replay bridge after stale tool-result cleanup]',
  '[Cancelled: user sent a new message before responding to this tool]',
]);

const RUNTIME_ONLY_TOOL_RESULT_TEXTS = new Set([
  '[Cancelled: user sent a new message before responding to this tool]',
  '[Cancelled: user stopped the current turn before this tool completed]',
]);

function replaceLessonTag(_match: string, content: string): string {
  return `Lesson: ${content}`;
}

interface TagMatch {
  start: number;
  end: number;
}

interface TextRange {
  start: number;
  end: number;
}

function isWhitespaceChar(char: string | undefined): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

function isSummaryTagNameBoundary(char: string | undefined): boolean {
  return char === undefined || char === '>' || char === '/' || isWhitespaceChar(char);
}

function startsWithIgnoreCase(text: string, index: number, expected: string): boolean {
  return text.slice(index, index + expected.length).toLowerCase() === expected;
}

function containsIndex(ranges: readonly TextRange[], index: number): boolean {
  return ranges.some(range => index >= range.start && index < range.end);
}

function findContainingRange(ranges: readonly TextRange[], index: number): TextRange | null {
  for (const range of ranges) {
    if (index < range.start) return null;
    if (index < range.end) return range;
  }
  return null;
}

interface MarkdownCodeRangeOptions {
  includeFences?: boolean;
  includeUnclosedFences?: boolean;
}

function collectMarkdownCodeRanges(
  text: string,
  options: MarkdownCodeRangeOptions = {},
): TextRange[] {
  const includeFences = options.includeFences ?? true;
  const includeUnclosedFences = options.includeUnclosedFences ?? true;
  const ranges: TextRange[] = [];
  const lineRe = /.*(?:\r?\n|$)/g;
  let fenceStart: number | null = null;
  let fenceMarker: '```' | '~~~' | null = null;
  let indentedCodeStart: number | null = null;
  let indentedCodeEnd: number | null = null;

  for (const match of text.matchAll(lineRe)) {
    const line = match[0];
    if (!line) continue;
    const lineStart = match.index ?? 0;
    const markerMatch = /^[ \t]*(```|~~~)/.exec(line);
    const isIndentedCode = /^(?: {4}|\t)/.test(line) && line.trim().length > 0;

    if (markerMatch) {
      if (indentedCodeStart !== null && indentedCodeEnd !== null) {
        ranges.push({ start: indentedCodeStart, end: indentedCodeEnd });
        indentedCodeStart = null;
        indentedCodeEnd = null;
      }

      const marker = markerMatch[1] as '```' | '~~~';
      if (fenceStart === null) {
        fenceStart = lineStart;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        if (includeFences) {
          ranges.push({ start: fenceStart, end: lineStart + line.length });
        }
        fenceStart = null;
        fenceMarker = null;
      }
      continue;
    }

    if (fenceStart !== null) continue;

    if (isIndentedCode) {
      indentedCodeStart ??= lineStart;
      indentedCodeEnd = lineStart + line.length;
    } else if (indentedCodeStart !== null && indentedCodeEnd !== null) {
      ranges.push({ start: indentedCodeStart, end: indentedCodeEnd });
      indentedCodeStart = null;
      indentedCodeEnd = null;
    }
  }

  if (fenceStart !== null && includeFences && includeUnclosedFences) {
    ranges.push({ start: fenceStart, end: text.length });
  }

  if (indentedCodeStart !== null && indentedCodeEnd !== null) {
    ranges.push({ start: indentedCodeStart, end: indentedCodeEnd });
  }

  const inlineCodeRe = /`[^`\n]*`/g;
  for (const match of text.matchAll(inlineCodeRe)) {
    const start = match.index ?? 0;
    if (!containsIndex(ranges, start)) {
      ranges.push({ start, end: start + match[0].length });
    }
  }

  return ranges.sort((a, b) => a.start - b.start);
}

function matchSummaryOpenTagAt(text: string, index: number): TagMatch | null {
  if (text[index] !== '<' || !startsWithIgnoreCase(text, index + 1, 'summary')) return null;
  const boundaryIndex = index + '<summary'.length;
  if (!isSummaryTagNameBoundary(text[boundaryIndex])) return null;
  const end = text.indexOf('>', boundaryIndex);
  return end === -1 ? null : { start: index, end: end + 1 };
}

function matchSummaryCloseTagAt(text: string, index: number): TagMatch | null {
  if (!startsWithIgnoreCase(text, index, '</summary')) return null;
  let cursor = index + '</summary'.length;
  while (isWhitespaceChar(text[cursor])) cursor += 1;
  if (text[cursor] !== '>') return null;
  return { start: index, end: cursor + 1 };
}

function findSummaryCloseAfter(
  text: string,
  start: number,
  protectedRanges: readonly TextRange[],
): TagMatch | null {
  for (let index = start; index < text.length; index += 1) {
    const protectedRange = findContainingRange(protectedRanges, index);
    if (protectedRange) {
      index = protectedRange.end - 1;
      continue;
    }
    const closeTag = matchSummaryCloseTagAt(text, index);
    if (closeTag) return closeTag;
  }
  return null;
}

function isBlockLevelTagStart(text: string, index: number): boolean {
  let cursor = index - 1;
  let indentation = 0;
  while (cursor >= 0 && text[cursor] !== '\n' && text[cursor] !== '\r') {
    if (text[cursor] === ' ') {
      indentation += 1;
    } else if (text[cursor] === '\t') {
      indentation += 4;
    } else {
      return false;
    }
    cursor -= 1;
  }
  return indentation < 4;
}

function findSummaryOpenTags(text: string, protectedRanges: readonly TextRange[]): TagMatch[] {
  const openTags: TagMatch[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const protectedRange = findContainingRange(protectedRanges, index);
    if (protectedRange) {
      index = protectedRange.end - 1;
      continue;
    }
    const openTag = matchSummaryOpenTagAt(text, index);
    if (openTag && isBlockLevelTagStart(text, openTag.start)) {
      openTags.push(openTag);
      index = openTag.end - 1;
    }
  }

  return openTags;
}

const TASK_SUMMARY_PROTOCOL_FIELDS = [
  'status',
  'what',
  'decisions',
  'files',
  'testing',
  'evidence',
  'questions',
  'artifacts',
  'image_path',
  'image-generation-intent',
] as const;

function countTaskSummaryProtocolFields(text: string): number {
  return TASK_SUMMARY_PROTOCOL_FIELDS.reduce((count, field) => {
    const quotedField = new RegExp(`"${field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*:`, 'i');
    return quotedField.test(text) ? count + 1 : count;
  }, 0);
}

function hasTaskSummaryProtocolFieldName(text: string): boolean {
  return TASK_SUMMARY_PROTOCOL_FIELDS.some(field =>
    new RegExp(`"${field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'i').test(text),
  );
}

function getRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function looksLikeTaskSummaryJson(jsonText: string): boolean {
  try {
    const record = getRecord(JSON.parse(jsonText));
    if (!record) return false;
    return TASK_SUMMARY_PROTOCOL_FIELDS.filter(field => Object.hasOwn(record, field)).length >= 2;
  } catch {
    return false;
  }
}

function extractFencedJson(text: string): string | null {
  const match = text.trim().match(/^```json\s*([\s\S]*?)\s*```\s*$/i);
  return match?.[1]?.trim() || null;
}

function isTaskSummaryProtocolContent(content: string, closed: boolean, prefixOnly: boolean): boolean {
  const trimmed = content.trim();
  if (!trimmed) return prefixOnly;

  const fencedJson = extractFencedJson(trimmed);
  if (fencedJson) {
    return looksLikeTaskSummaryJson(fencedJson) || countTaskSummaryProtocolFields(fencedJson) >= 2;
  }

  if (looksLikeTaskSummaryJson(trimmed)) return true;
  if (countTaskSummaryProtocolFields(trimmed) >= 2) return true;

  if (!closed && (trimmed.startsWith('```json') || trimmed.startsWith('{'))) {
    return hasTaskSummaryProtocolFieldName(trimmed);
  }

  return false;
}

interface TaskSummaryProtocolStripOptions {
  stripNonTrailingProtocol?: boolean;
}

export function stripTaskSummaryProtocol(
  text: string,
  options: TaskSummaryProtocolStripOptions = {},
): string {
  const stripped = stripTaskSummaryProtocolWithRanges(text, {
    allowPureSummary: true,
    stripNonTrailingProtocol: options.stripNonTrailingProtocol ?? false,
    rangeOptions: {},
  });

  const fallbackInput = stripped ?? text;
  return stripTaskSummaryProtocolWithRanges(fallbackInput, {
    allowPureSummary: false,
    stripNonTrailingProtocol: false,
    rangeOptions: { includeFences: false },
  }) ?? fallbackInput.trim();
}

export function stripTrailingTaskSummaryProtocol(text: string): string {
  return stripTaskSummaryProtocol(text);
}

function stripTaskSummaryProtocolWithRanges(
  text: string,
  options: {
    allowPureSummary: boolean;
    stripNonTrailingProtocol: boolean;
    rangeOptions: MarkdownCodeRangeOptions;
  },
): string | null {
  let current = text;
  let changed = false;

  while (true) {
    const protectedRanges = collectMarkdownCodeRanges(current, options.rangeOptions);
    const openTags = findSummaryOpenTags(current, protectedRanges);
    let removed = false;

    for (let index = openTags.length - 1; index >= 0; index -= 1) {
      const openTag = openTags[index];
      const before = current.slice(0, openTag.start);
      const closeTag = findSummaryCloseAfter(current, openTag.end, protectedRanges);
      const endTrimmed = current.trimEnd().length;
      const isPureSummary = before.trim().length === 0;

      if (closeTag) {
        const content = current.slice(openTag.end, closeTag.start);
        const isTrailing = closeTag.end === endTrimmed;
        const isWholeMessageSummary = isPureSummary && isTrailing;
        const shouldStrip =
          (options.allowPureSummary && isWholeMessageSummary) ||
          (isTaskSummaryProtocolContent(content, true, false) &&
            (options.stripNonTrailingProtocol || isTrailing));

        if (!shouldStrip) continue;
        current = current.slice(0, openTag.start) + current.slice(closeTag.end);
        changed = true;
        removed = true;
        break;
      }

      const content = current.slice(openTag.end);
      if (!isTaskSummaryProtocolContent(content, false, true)) continue;
      current = before;
      changed = true;
      removed = true;
      break;
    }

    if (!removed) break;
  }

  return changed ? current.trim() : null;
}

export type ManagerTaskResponseContext =
  | { source: 'manager-worker-session' }
  | { source: 'task-notification'; isTaskNotification: boolean; hasTaskResponse: boolean }
  | { source: 'gateway-notification-reply' };

interface WorkerSessionTaskResponseContextInput {
  isManagerWorkerSession: boolean;
}

const TASK_RESPONSE_MARKER_RE = /\n\n\[Task Response\]:\n/;
const TASK_NOTIFICATION_PREFIX = '[Task Notification]';

function isTaskNotificationUserMessage(userMessage: UserMessageBody): boolean {
  if (userMessage.notification?.type === 'task') return true;
  return messageSerializer.userMessageToText(userMessage).trimStart().startsWith(TASK_NOTIFICATION_PREFIX);
}

function hasTaskResponseMarker(userMessage: UserMessageBody): boolean {
  return TASK_RESPONSE_MARKER_RE.test(messageSerializer.userMessageToText(userMessage));
}

export function getManagerTaskResponseContextForTurn(
  userMessage: UserMessageBody | null | undefined,
  workerSessionContext?: WorkerSessionTaskResponseContextInput,
): ManagerTaskResponseContext | undefined {
  if (userMessage && isTaskNotificationUserMessage(userMessage)) {
    return {
      source: 'task-notification',
      isTaskNotification: true,
      hasTaskResponse: hasTaskResponseMarker(userMessage),
    };
  }

  if (workerSessionContext?.isManagerWorkerSession) {
    return { source: 'manager-worker-session' };
  }

  return undefined;
}

function shouldStripTaskSummaryProtocol(context: ManagerTaskResponseContext): boolean {
  switch (context.source) {
    case 'manager-worker-session':
      return true;
    case 'task-notification':
      return context.isTaskNotification && context.hasTaskResponse;
    case 'gateway-notification-reply':
      return true;
  }
}

function shouldStripNonTrailingTaskSummaryProtocol(context: ManagerTaskResponseContext): boolean {
  return context.source === 'task-notification' || context.source === 'gateway-notification-reply';
}

export function normalizeManagerTaskResponseText(
  text: string,
  context: ManagerTaskResponseContext,
): string {
  const normalized = normalizeAssistantText(text);
  return shouldStripTaskSummaryProtocol(context)
    ? stripTaskSummaryProtocol(normalized, {
        stripNonTrailingProtocol: shouldStripNonTrailingTaskSummaryProtocol(context),
      })
    : normalized;
}

export function normalizeAssistantText(text: string): string {
  return transformMarkdownProse(
    parseReplyTag(text).strippedText,
    value =>
      value
        .replace(SILENT_TAG_RE, '')
        .replace(NO_REPLY_RE, '')
        .replace(TASK_SUMMARY_LINE_RE, '')
        .replace(LESSON_TAG_RE, replaceLessonTag)
        .replace(LESSON_OPEN_TAG_RE, 'Lesson: ')
        .replace(LESSON_CLOSE_TAG_RE, ''),
  ).trim();
}

export function normalizeAssistantDisplayText(text: string): string {
  const normalized = normalizeAssistantText(text);
  return RUNTIME_ONLY_ASSISTANT_TEXTS.has(normalized) ? '' : normalized;
}

export function isRuntimeOnlyToolResultText(value: unknown): boolean {
  return typeof value === 'string' && RUNTIME_ONLY_TOOL_RESULT_TEXTS.has(value.trim());
}

export function isSilentAssistantText(text: string): boolean {
  const strippedText = parseReplyTag(text).strippedText;
  let hasSilentTag = false;
  let hasNoReplyTag = false;
  const visibleText = transformMarkdownProse(strippedText, value => {
    hasSilentTag ||= SILENT_TAG_TEST_RE.test(value);
    hasNoReplyTag ||= NO_REPLY_TEST_RE.test(value);
    return value.replace(SILENT_TAG_RE, '').replace(NO_REPLY_RE, '');
  });
  if (hasSilentTag && visibleText.trim().length === 0) {
    return true;
  }
  if (hasNoReplyTag) {
    return true;
  }
  return false;
}
