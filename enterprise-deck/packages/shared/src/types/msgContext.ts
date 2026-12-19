import type { ChannelSessionType, ChannelStatus, ChannelType } from './gateway.js';
import type { UserMessageBody } from './message.js';

export type GatewayAttachmentKind = 'image' | 'file' | 'audio' | 'video' | 'link';

export interface GatewayParticipantRef {
  id: string;
  displayName?: string;
  username?: string;
  isBot?: boolean;
}

export interface GatewayTargetRef {
  id: string;
  displayName?: string;
  threadId?: string | null;
}

export interface GatewayMessageAttachment {
  kind: GatewayAttachmentKind;
  id?: string;
  name?: string;
  mimeType?: string;
  sizeBytes?: number;
  url?: string;
  localPath?: string;
  /** When the attachment originates from a different message (e.g. a quoted/referenced message), store that message's ID here so the download API targets the correct message. */
  sourceMessageId?: string;
}

/**
 * Local-file reference for outbound gateway sends.
 * Channel plugins read from `localPath` and upload via platform APIs.
 */
export interface GatewayOutboundAttachment {
  /** Absolute local file path */
  localPath: string;
  /** Suggested filename including extension */
  name: string;
  mimeType?: string;
}

/** Options for sending text and/or attachments to a channel */
export interface GatewayOutboundSendOptions {
  threadId?: string;
  /** Reply to / quote this channel message id (channel-specific mapping in adapters). */
  replyToMessageId?: string;
  attachments?: GatewayOutboundAttachment[];
}

export interface GatewayRoutingInfo {
  originatingChannel: ChannelType;
  originatingTarget: string;
  threadId?: string | null;
}

export interface GatewayMessageHandle {
  channelType: ChannelType;
  accountId: string;
  sessionType: ChannelSessionType;
  messageId?: string;
  sender: GatewayParticipantRef;
  target: GatewayTargetRef;
  routing: GatewayRoutingInfo;
}

export interface GatewayMsgContext {
  correlationId: string;
  messageId: string;
  channelType: ChannelType;
  accountId: string;
  sessionId: string;
  sessionType: ChannelSessionType;
  sender: GatewayParticipantRef;
  target: GatewayTargetRef;
  text: string;
  rawText?: string;
  attachments: GatewayMessageAttachment[];
  timestamp: string;
  routing: GatewayRoutingInfo;
  rawPayload?: unknown;
  metadata?: Record<string, unknown>;
}

export function createGatewayMessageHandle(context: GatewayMsgContext): GatewayMessageHandle {
  return {
    channelType: context.channelType,
    accountId: context.accountId,
    sessionType: context.sessionType,
    messageId: context.messageId,
    sender: context.sender,
    target: context.target,
    routing: context.routing,
  };
}

export interface GatewayAgentSessionContext {
  sessionId: string;
  workspaceId: string;
  cwd: string;
  runtimeMode: 'local' | 'remote';
  resourceBucketId: string;
  channelType: ChannelType;
  accountId: string;
}

export interface GatewayDispatchResult {
  sessionId: string;
  userMessage: UserMessageBody;
  resumeAgentSessionId: string | null;
  messageId: number;
}

export interface GatewayPairingBotLink {
  url: string;
  label: string;
}

export interface GatewayPairedConversation {
  channelId: string;
  title: string;
  conversationId: string;
}

export interface GatewayChannelRuntimeState {
  type: ChannelType;
  displayName: string;
  botName?: string;
  botAvatarUrl?: string;
  status: ChannelStatus;
  running: boolean;
  accountId?: string;
  lastError?: string | null;
  reconnectAttempts?: number;
  needsPairing?: boolean;
  pairingBotLink?: GatewayPairingBotLink;
  pairedConversations?: GatewayPairedConversation[];
  updatedAt: string;
}

export type GatewayRuntimeEvent =
  | {
      type: 'channel_state';
      channel: GatewayChannelRuntimeState;
    }
  | {
      type: 'message';
      context: GatewayMsgContext;
    }
  | {
      type: 'pairing_required';
      channelType: ChannelType;
      accountId: string;
      reason?: string;
    }
  | {
      type: 'pairing_code';
      channelType: ChannelType;
      accountId: string;
      code: string;
      context?: GatewayMsgContext;
      sender?: { id: string; displayName?: string };
      target?: { id: string; displayName?: string };
      messagePreview?: string;
    }
  | {
      type: 'log';
      level: 'info' | 'warn' | 'error';
      message: string;
      channelType?: ChannelType;
      accountId?: string;
    }
  | {
      type: 'conversation_deleted';
      channelType: ChannelType;
      accountId: string;
      conversationId: string;
      allowListId: string;
      reason: 'channel_deleted' | 'bot_removed';
    };
