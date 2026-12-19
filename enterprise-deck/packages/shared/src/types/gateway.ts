export type ChannelType =
  | 'telegram'
  | 'feishu'
  | 'discord'
  | 'slack'
  | 'whatsapp'
  | 'line'
  | 'verdent_app';

export type ChannelStatus = 'initial' | 'connected' | 'disconnected' | 'needs_attention';

export type ChannelSessionType = 'bot_dm' | 'group' | 'channel' | 'thread';

export interface ChannelState {
  type: ChannelType;
  displayName: string;
  status: ChannelStatus;
}

export interface GatewayChannelConfig {
  [key: string]: unknown;
}

export type GatewayBindingStatus = 'active' | 'failed' | 'deleted';

export type GatewayBotHealthStatus = 'active' | 'disconnected';

export interface GatewayManagerBotBinding {
  id: string;
  channelType: ChannelType;
  accountId: string;
  managerSessionId: string;
  config?: GatewayChannelConfig;
  displayName?: string;
  status: GatewayBindingStatus;
  healthStatus?: GatewayBotHealthStatus;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface GatewayConversationBinding {
  id: string;
  botBindingId: string;
  channelType: ChannelType;
  accountId: string;
  conversationId: string;
  allowListId: string;
  sessionType: ChannelSessionType;
  managerSessionId: string;
  title?: string;
  status: GatewayBindingStatus;
  lastReadMessageId?: number;
  lastMessageAt?: number;
  unreadCount?: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface GatewayBindingsConfig {
  version: 1;
  managerBots: GatewayManagerBotBinding[];
  conversationBindings: GatewayConversationBinding[];
  directory?: Partial<Record<ChannelType, GatewayChannelDirectory>>;
}

export interface GatewayRouteIndexEntry {
  id: string;
  channelType: ChannelType;
  accountId: string;
  conversationId: string;
  allowListId: string;
  managerSessionId: string;
  status: GatewayBindingStatus;
  updatedAt: number;
  deletedAt?: number;
}

export interface GatewayBotAccountIndexEntry {
  id: string;
  channelType: ChannelType;
  accountId: string;
  managerSessionId: string;
  status: GatewayBindingStatus;
  healthStatus?: GatewayBotHealthStatus;
  updatedAt: number;
  deletedAt?: number;
}

export interface GatewayRouteIndexConfig {
  version: 1;
  routes: GatewayRouteIndexEntry[];
  botAccounts: GatewayBotAccountIndexEntry[];
}

export interface GatewayPairingApproveOptions {
  sessionName?: string;
  managerSessionId?: string;
}

export interface GatewayDirectoryEntry {
  id: string;
  displayName: string;
  username?: string;
  accountId: string;
  sessionType?: ChannelSessionType;
  lastSeenAt: string;
}

export interface GatewayAccountDirectory {
  targets?: Record<string, GatewayDirectoryEntry>;
  users?: Record<string, GatewayDirectoryEntry>;
}

export interface GatewayChannelDirectory extends GatewayAccountDirectory {
  accounts?: Record<string, GatewayAccountDirectory>;
}

export interface SlackChannelConfig extends GatewayChannelConfig {
  botToken: string;
  appToken?: string;
  signingSecret?: string;
  mode?: 'socket' | 'http';
  webhookPath?: string;

  channels?: Record<
    string,
    {
      enabled?: boolean;
      requireMention?: boolean;
      allowBots?: boolean;
    }
  >;

  dm?: {
    enabled?: boolean;
    policy?: 'open' | 'allowlist' | 'pairing' | 'disabled';
    allowFrom?: string[];
  };

  allowFrom?: string[];

  historyLimit?: number;
  replyToMode?: 'off' | 'first' | 'all';
  requireMention?: boolean;

  streaming?: {
    mode?: 'off' | 'partial' | 'block' | 'progress';
    nativeStreaming?: boolean;
    throttleMs?: number;
    maxChars?: number;
  };

  textChunkLimit?: number;
  mediaMaxMb?: number;
}

export interface TelegramChannelConfig extends GatewayChannelConfig {
  botToken: string;
  mode?: 'polling' | 'webhook';
  webhookUrl?: string;

  groups?: Record<
    string,
    {
      enabled?: boolean;
      requireMention?: boolean;
    }
  >;

  dm?: {
    enabled?: boolean;
    policy?: 'open' | 'allowlist' | 'disabled';
    allowFrom?: string[];
  };

  allowFrom?: string[];

  historyLimit?: number;
  replyToMode?: 'off' | 'first' | 'all';
  requireMention?: boolean;

  textChunkLimit?: number;
  mediaMaxMb?: number;
}

export interface FeishuChannelConfig extends GatewayChannelConfig {
  appId: string;
  appSecret: string;
  encryptKey?: string;
  verificationToken?: string;
  domain?: 'feishu' | 'lark' | string;
  connectionMode?: 'websocket' | 'webhook';
  webhookHost?: string;
  webhookPort?: number;
  webhookPath?: string;
  botName?: string;

  groups?: Record<
    string,
    {
      enabled?: boolean;
      requireMention?: boolean;
    }
  >;

  dm?: {
    enabled?: boolean;
    policy?: 'open' | 'allowlist' | 'disabled';
    allowFrom?: string[];
  };

  allowFrom?: string[];

  requireMention?: boolean;
  textChunkLimit?: number;
}

export interface DiscordChannelConfig extends GatewayChannelConfig {
  /** Discord bot token (required) */
  botToken: string;
  /** Restrict to a specific guild (server); omit to listen on all guilds */
  guildId?: string;
  /** Require @mention to trigger in guild channels (defaults to true); DMs always trigger regardless */
  requireMention?: boolean;
  /** Max characters per message chunk; Discord limit is 2000, default 1900 */
  textChunkLimit?: number;

  /** Per-channel overrides (key = Discord channel ID) */
  channels?: Record<
    string,
    {
      enabled?: boolean;
      requireMention?: boolean;
    }
  >;

  allowFrom?: string[];

  /** DM policy */
  dm?: {
    enabled?: boolean;
    policy?: 'open' | 'allowlist' | 'pairing' | 'disabled';
    allowFrom?: string[];
  };
}
