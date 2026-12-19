import { GATEWAY_EMPTY_BODY_PLACEHOLDER } from '../utils/gatewayEmptyBody.js';

export const CODE_REVIEW_FIX_DETAILS_MARKER = '[Reply Format Required]';
export const CODE_REVIEW_FIX_REQUEST_ID_PREFIX = 'Code Review Fix Request:';
const LEGACY_CODE_REVIEW_FIX_INSTRUCTION = 'Fix the following selected code review issues:';
const TASK_INSTRUCTION_RE = /\s+---\s+\[Reply Format Required\][\s\S]*$/;
const SYSTEM_NOTIFICATION_RE = /<system-notification>[\s\S]*?<\/system-notification>\s*/g;
const KNOWLEDGE_REPLACEMENT_INSTRUCTION_RE =
  /\s*Knowledge\s+block\s*\[KNOWLEDGE_REPLACEMENT\]([\s\S]*?)\[\/KNOWLEDGE_REPLACEMENT\]/gi;
const KNOWLEDGE_REPLACEMENT_ENVELOPE_RE =
  /\[KNOWLEDGE_REPLACEMENT\]([\s\S]*?)\[\/KNOWLEDGE_REPLACEMENT\]/g;
const NOTIFICATION_HEADER_RE = /^\s*(\[[^\]]*Notification\])\s*/;
const SYSTEM_ONLY_TAG_PREFIXES = ['<verdent-env>', '<system-reminder>'] as const;
const COMPRESSION_MARKERS = [
  '<compression_context>',
  '**CONTEXT COMPRESSION OCCURRED**',
  '# STRUCTURED CONTEXT',
] as const;
const GATEWAY_XML_PREFIX = '<Gateway>';
const GATEWAY_XML_SUFFIX = '</Gateway>';
const GATEWAY_LEGACY_PREFIX = '[Gateway ';

interface GatewayTextParseResult {
  bodyText: string;
}

export function normalizeVisibleUserText(text: string): string {
  const gatewayBody = parseGatewayTextBody(text)?.bodyText ?? text;
  if (isRuntimeOnlyUserText(gatewayBody)) return '';

  const visibleText = gatewayBody
    .replace(SYSTEM_NOTIFICATION_RE, '')
    .replace(TASK_INSTRUCTION_RE, '')
    .replace(KNOWLEDGE_REPLACEMENT_INSTRUCTION_RE, '$1')
    .replace(KNOWLEDGE_REPLACEMENT_ENVELOPE_RE, '$1')
    .trim();
  if (visibleText === GATEWAY_EMPTY_BODY_PLACEHOLDER || isRuntimeOnlyUserText(visibleText)) {
    return '';
  }
  return visibleText;
}

export function isVisibleUserText(text: string): boolean {
  return normalizeVisibleUserText(text).length > 0;
}

export function isCodeReviewFixRequestText(text: string): boolean {
  const markerIndex = text.indexOf(CODE_REVIEW_FIX_DETAILS_MARKER);
  if (markerIndex === -1) return false;
  const hiddenInstructions = text.slice(markerIndex + CODE_REVIEW_FIX_DETAILS_MARKER.length);
  return (
    hiddenInstructions.includes(CODE_REVIEW_FIX_REQUEST_ID_PREFIX) ||
    hiddenInstructions.includes(LEGACY_CODE_REVIEW_FIX_INSTRUCTION)
  );
}

export function extractCodeReviewFixRequestId(text: string): string | null {
  if (!isCodeReviewFixRequestText(text)) return null;
  const escapedPrefix = CODE_REVIEW_FIX_REQUEST_ID_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.match(new RegExp(`${escapedPrefix}\\s*([^\\s]+)`))?.[1] ?? null;
}

export function isRuntimeOnlyUserText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (isUserNotificationText(trimmed)) return true;
  if (SYSTEM_ONLY_TAG_PREFIXES.some(prefix => trimmed.startsWith(prefix))) return true;
  if (COMPRESSION_MARKERS.some(marker => trimmed.slice(0, 300).includes(marker))) return true;
  return false;
}

export function getUserNotificationPrefix(text: string): string | null {
  const match = text.match(NOTIFICATION_HEADER_RE);
  return match?.[1] ?? null;
}

export function isUserNotificationText(text: string): boolean {
  return getUserNotificationPrefix(text) !== null;
}

export function stripUserNotificationPrefix(text: string): string {
  const trimmed = text.trimStart();
  const prefix = getUserNotificationPrefix(trimmed);
  if (!prefix) return text;
  return trimmed.slice(prefix.length).trimStart();
}

function parseGatewayTextBody(text: string): GatewayTextParseResult | null {
  if (text.startsWith(GATEWAY_XML_PREFIX)) return parseXmlGatewayTextBody(text);
  if (text.startsWith(GATEWAY_LEGACY_PREFIX)) return parseLegacyGatewayTextBody(text);
  return null;
}

function parseXmlGatewayTextBody(text: string): GatewayTextParseResult | null {
  const endTag = `${GATEWAY_XML_SUFFIX}\n`;
  const endIndex = text.indexOf(endTag);
  if (endIndex === -1) return null;

  const headerBlock = text.slice(GATEWAY_XML_PREFIX.length + 1, endIndex);
  const fields = parseGatewayHeaderLines(headerBlock.split('\n'));
  if (!fields.hasChannelType || !fields.hasSender || !fields.hasTarget) return null;

  return { bodyText: text.slice(endIndex + endTag.length) };
}

function parseLegacyGatewayTextBody(text: string): GatewayTextParseResult | null {
  const sep = '\n\n';
  const sepIndex = text.indexOf(sep);
  if (sepIndex === -1) return null;

  const headerBlock = text.slice(0, sepIndex);
  const lines = headerBlock.split('\n');
  const gatewayLine = lines[0]?.trim().match(/^\[Gateway\s+(\w+)\]$/);
  if (!gatewayLine) return null;

  const fields = parseGatewayHeaderLines(lines.slice(1));
  if (!fields.hasSender || !fields.hasTarget) return null;

  return { bodyText: text.slice(sepIndex + sep.length) };
}

function parseGatewayHeaderLines(lines: string[]): {
  hasChannelType: boolean;
  hasSender: boolean;
  hasTarget: boolean;
} {
  let hasChannelType = false;
  let hasSender = false;
  let hasTarget = false;

  for (const line of lines) {
    if (line.startsWith('Channel Name:') && line.slice('Channel Name:'.length).trim()) {
      hasChannelType = true;
    } else if (line.startsWith('Sender:') && line.slice('Sender:'.length).trim()) {
      hasSender = true;
    } else if (line.startsWith('Target:') && line.slice('Target:'.length).trim()) {
      hasTarget = true;
    }
  }

  return { hasChannelType, hasSender, hasTarget };
}
