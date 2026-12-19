import { canonicalizeGatewayConversationId } from '@verdent/shared/utils';

export function normalizeGatewayChannelConversationId(conversationId: string): string {
  return canonicalizeGatewayConversationId(conversationId);
}

export function isCanonicalGatewayChannelSession(conversationId: string): boolean {
  return normalizeGatewayChannelConversationId(conversationId) === conversationId;
}

export function shouldReplaceGatewayChannelEntry(params: {
  existingIsCanonical?: boolean;
  incomingIsCanonical: boolean;
}): boolean {
  return params.incomingIsCanonical || !params.existingIsCanonical;
}
