import { describe, expect, it } from 'vitest';

import {
  isCanonicalGatewayChannelSession,
  normalizeGatewayChannelConversationId,
  shouldReplaceGatewayChannelEntry,
} from './gatewayChannelConversationId';

describe('gatewayChannelConversationId', () => {
  it('normalizes legacy IM conversation ids to the canonical session id', () => {
    expect(normalizeGatewayChannelConversationId('slack:default:user:U123')).toBe(
      'slack:default:U123',
    );
  });

  it('detects canonical channel sessions', () => {
    expect(isCanonicalGatewayChannelSession('slack:default:U123')).toBe(true);
    expect(isCanonicalGatewayChannelSession('slack:default:user:U123')).toBe(false);
  });

  it('keeps canonical sidebar entries over legacy duplicates', () => {
    expect(
      shouldReplaceGatewayChannelEntry({
        existingIsCanonical: true,
        incomingIsCanonical: false,
      }),
    ).toBe(false);
    expect(
      shouldReplaceGatewayChannelEntry({
        existingIsCanonical: false,
        incomingIsCanonical: true,
      }),
    ).toBe(true);
  });
});
