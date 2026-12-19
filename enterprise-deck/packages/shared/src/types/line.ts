/** Durable LINE webhook delivery relayed through FullServer's existing tRPC WS. */
export interface LineDeliveryAttachment {
  kind: 'image';
  id: string;
  name?: string;
  mimeType?: string;
  url: string;
}

export interface LineDeliveryEnvelope {
  id: string;
  botUserId: string;
  webhookEventId: string;
  messageId: string;
  sourceType: 'user' | 'group' | 'room';
  sourceId: string;
  senderUserId: string;
  /** Optional profile data supplied by the integration relay. */
  botDisplayName?: string;
  /** Group name for groups; never use a user's name as the bot DM title. */
  sourceDisplayName?: string;
  senderDisplayName?: string;
  text: string;
  messageType?: 'text' | 'image';
  attachments?: LineDeliveryAttachment[];
  eventTimestamp: number;
  conversationId: string;
  callbackUrl: string;
  callbackToken: string;
  /** Stable desktop device selected by the integration routing service. */
  assignedDeviceId: string;
}

export interface LineDeliveryAcceptResult {
  deliveryId: string;
  duplicate: boolean;
  /** True only after the user turn exists in SQLite and integration may ACK. */
  durablyAccepted: boolean;
  /** True when the relay may ACK, including a successfully returned pairing-code reply. */
  shouldAck: boolean;
  sessionId?: string;
}

export interface LineBotConnection {
  destinationBotUserId: string;
  basicId?: string;
  displayName: string;
  managerSessionId: string;
}
