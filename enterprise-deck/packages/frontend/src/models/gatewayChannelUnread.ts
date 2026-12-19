export function isGatewayChannelUnread(input: {
  lastMessageId?: number;
  readMessageId?: number;
  selected?: boolean;
  legacyUnread?: boolean;
}): boolean {
  if (input.selected) return false;
  if (input.legacyUnread) return true;
  if (typeof input.lastMessageId !== 'number') return false;
  return input.lastMessageId > (input.readMessageId ?? 0);
}
