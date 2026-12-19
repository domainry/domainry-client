const LEGACY_GATEWAY_TARGET_PREFIXES = new Set(['chat', 'user', 'channel']);

export interface CanonicalGatewayConversationIdOptions {
  defaultAccountId?: string;
}

/**
 * 将历史上多种 gateway conversationId 形态统一为当前三段式：
 * `${channelType}:${accountId}:${targetId}[:threadId]`。
 */
export function canonicalizeGatewayConversationId(
  conversationId: string,
  options: CanonicalGatewayConversationIdOptions = {},
): string {
  const trimmed = conversationId.trim();
  if (!trimmed) return trimmed;

  const defaultAccountId = options.defaultAccountId?.trim() || 'default';
  const parts = trimmed.split(':');
  if (parts.length < 2) return trimmed;

  const channelType = parts[0];
  if (!channelType) return trimmed;

  if (parts.length === 2) {
    return [channelType, defaultAccountId, parts[1]].join(':');
  }

  if (parts.length === 3) {
    const maybeLegacyPrefix = parts[1];
    if (LEGACY_GATEWAY_TARGET_PREFIXES.has(maybeLegacyPrefix)) {
      return [channelType, defaultAccountId, parts[2]].join(':');
    }
    return trimmed;
  }

  const maybeLegacyPrefix = parts[2];
  if (!LEGACY_GATEWAY_TARGET_PREFIXES.has(maybeLegacyPrefix)) {
    return trimmed;
  }

  return [parts[0], parts[1] || defaultAccountId, ...parts.slice(3)].join(':');
}
