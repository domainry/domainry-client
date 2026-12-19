import type { GatewayMessageHandle, UserMessageBody } from '@verdent/shared';
import { GATEWAY_EMPTY_BODY_PLACEHOLDER } from '@verdent/shared';
import { messageSerializer } from '@verdent/shared/functions';

export interface GatewayHeaderInfo {
  channelType: string;
  sender: string;
  target: string;
  conversation?: string;
  thread?: string;
  attachments?: string;
  bodyText: string;
}

export interface GatewayChannelInfo {
  sessionId?: string;
  channelId: string;
  conversationId: string;
  accountId?: string;
  bindingId?: string;
  channelType: string;
  handle?: GatewayMessageHandle;
  sender: string;
  target: string;
  lastMessage: string;
  lastMessageIsFromAgent?: boolean;
  messageCount: number;
  lastTimestamp?: number;
  lastMessageId?: number;
  isPlaceholder?: boolean;
  needsPairing?: boolean;
  isLoading?: boolean;
  unread?: boolean;
}

// Supports two header formats:
//   New: <Gateway>\nChannel Name: ...\n...\n</Gateway>\nbody
//   Legacy: [Gateway channelType]\nSender: ...\n...\n\nbody

const GATEWAY_XML_PREFIX = '<Gateway>';
const GATEWAY_XML_SUFFIX = '</Gateway>';
const GATEWAY_LEGACY_PREFIX = '[Gateway ';

export function isGatewayMessage(text: string): boolean {
  return text.startsWith(GATEWAY_XML_PREFIX) || text.startsWith(GATEWAY_LEGACY_PREFIX);
}

export function parseGatewayHeader(text: string): GatewayHeaderInfo | null {
  if (text.startsWith(GATEWAY_XML_PREFIX)) return parseXmlGatewayHeader(text);
  if (text.startsWith(GATEWAY_LEGACY_PREFIX)) return parseLegacyGatewayHeader(text);
  return null;
}

function parseXmlGatewayHeader(text: string): GatewayHeaderInfo | null {
  const endTag = `${GATEWAY_XML_SUFFIX}\n`;
  const endIndex = text.indexOf(endTag);
  if (endIndex === -1) return null;

  const headerBlock = text.slice(GATEWAY_XML_PREFIX.length + 1, endIndex);
  const bodyText = text.slice(endIndex + endTag.length);

  const fields = parseHeaderLines(headerBlock.split('\n'));
  if (!fields.channelType || !fields.sender || !fields.target) return null;

  return { ...fields, bodyText };
}

function parseLegacyGatewayHeader(text: string): GatewayHeaderInfo | null {
  const sep = '\n\n';
  const sepIndex = text.indexOf(sep);
  if (sepIndex === -1) return null;

  const headerBlock = text.slice(0, sepIndex);
  const bodyText = text.slice(sepIndex + sep.length);

  const lines = headerBlock.split('\n');
  const gatewayLine = lines[0]?.trim().match(/^\[Gateway\s+(\w+)\]$/);
  if (!gatewayLine) return null;

  const fields = parseHeaderLines(lines.slice(1));
  fields.channelType = gatewayLine[1] ?? '';
  if (!fields.channelType || !fields.sender || !fields.target) return null;

  return { ...fields, bodyText };
}

function parseHeaderLines(lines: string[]): Omit<GatewayHeaderInfo, 'bodyText'> {
  let channelType = '';
  let sender = '';
  let target = '';
  let conversation: string | undefined;
  let thread: string | undefined;
  let attachments: string | undefined;

  for (const line of lines) {
    if (line === undefined || line.length === 0) continue;

    if (line.startsWith('Channel Name:')) {
      channelType = line.slice('Channel Name:'.length).trim();
    } else if (line.startsWith('Sender:')) {
      sender = line.slice('Sender:'.length).trim();
    } else if (line.startsWith('Target:')) {
      target = line.slice('Target:'.length).trim();
    } else if (line.startsWith('Conversation:')) {
      conversation = line.slice('Conversation:'.length).trim();
    } else if (line.startsWith('Thread:')) {
      thread = line.slice('Thread:'.length).trim();
    } else if (line.startsWith('Attachments:')) {
      attachments = line.slice('Attachments:'.length).trim();
    }
  }

  return { channelType, sender, target, conversation, thread, attachments };
}

export function getGatewayConversationId(info: GatewayHeaderInfo): string {
  return info.conversation?.trim() || `${info.channelType}:${info.sender}:${info.target}`;
}

export function getGatewayConversationAccountId(conversationId: string): string {
  const parts = conversationId.trim().split(':');
  if (parts.length < 3) return 'default';
  return parts[1]?.trim() || 'default';
}

export function getLegacyGatewayChannelChatId(info: GatewayHeaderInfo): string | null {
  const conversationId = info.conversation?.trim();
  if (!conversationId) return null;

  const parts = conversationId.split(':');
  if (parts.length < 3 || parts[0] !== info.channelType) {
    return null;
  }

  const targetType = parts[1];
  if (targetType !== 'chat' && targetType !== 'channel' && targetType !== 'user') {
    return null;
  }

  return parts[2] || null;
}

export function buildGatewayConversationId(channelType: string, channelChatId: string): string {
  return `${channelType}:${channelChatId}`;
}

export function buildGatewayScopedUserMessage(
  userMessage: UserMessageBody,
  channel: Pick<GatewayChannelInfo, 'conversationId' | 'channelType' | 'sender' | 'target'>,
): UserMessageBody {
  const bodyText = messageSerializer.userMessageToText(userMessage).trim();
  const lines = [
    '<Gateway>',
    `Channel Name: ${channel.channelType}`,
    `Sender: ${channel.sender}`,
    `Target: ${channel.target}`,
    `Conversation: ${channel.conversationId}`,
    '</Gateway>',
    bodyText || GATEWAY_EMPTY_BODY_PLACEHOLDER,
  ];

  return {
    ...userMessage,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: lines.join('\n') }],
      },
    ],
  };
}

export interface GatewayMessageDisplayContext {
  handle?: GatewayMessageHandle;
  botDisplayName?: string;
}

function stripLineGroupBotMention(
  bodyText: string,
  channelType: string,
  context?: GatewayMessageDisplayContext,
): string {
  const botName = context?.botDisplayName?.trim();
  if (
    channelType !== 'line' ||
    context?.handle?.channelType !== 'line' ||
    context.handle.sessionType !== 'group' ||
    !botName
  ) {
    return bodyText;
  }

  const text = bodyText.trimStart();
  const mention = `@${botName}`;
  if (!text.startsWith(mention)) return bodyText;
  const remainder = text.slice(mention.length);
  // A full-name boundary prevents removing mentions of similarly named users.
  if (remainder && !/^\s/u.test(remainder)) return bodyText;
  return remainder.trimStart();
}

/** Return a display-only copy without routing headers or a known LINE group bot invocation. */
export function stripGatewayPrefix(
  userMessage: UserMessageBody,
  context?: GatewayMessageDisplayContext,
): UserMessageBody {
  const firstBlock = userMessage.content[0];
  if (!firstBlock) return userMessage;

  const firstItem = firstBlock.content[0];
  if (!firstItem || firstItem.type !== 'text') return userMessage;

  const parsed = parseGatewayHeader(firstItem.text);
  if (!parsed) return userMessage;

  const hasImageAttachment = userMessage.content.some(block =>
    block.content.some(item => item.type === 'img'),
  );
  const bodyText = hasImageAttachment
    ? parsed.bodyText
        .replace(/\s*!\[image\]\s*/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : parsed.bodyText;
  // Treat the gateway empty-body fallback as truly empty in display layer.
  // GATEWAY_EMPTY_BODY_PLACEHOLDER is an internal placeholder produced by
  // GatewayAgentInputBuilder / buildGatewayScopedUserMessage so the LLM
  // never receives an empty user body. It must not leak into the UI when
  // a turn is re-rendered (e.g. after rollback + resend with file refs).
  const isFallbackEmpty = bodyText.trim() === GATEWAY_EMPTY_BODY_PLACEHOLDER;
  const displayBody = isFallbackEmpty
    ? ''
    : stripLineGroupBotMention(bodyText, parsed.channelType, context);

  const restBlocks = userMessage.content.slice(1);
  // When a placeholder or bot invocation is removed and there are follow-up
  // blocks (e.g. file/image attachments), drop the leading empty paragraph
  // entirely to avoid rendering a stray blank line above attachments.
  const removedEntireBody = isFallbackEmpty || (bodyText !== displayBody && !displayBody);
  if (removedEntireBody && restBlocks.length > 0) {
    return { ...userMessage, content: restBlocks };
  }

  return {
    ...userMessage,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: displayBody }],
      },
      ...restBlocks,
    ],
  };
}
