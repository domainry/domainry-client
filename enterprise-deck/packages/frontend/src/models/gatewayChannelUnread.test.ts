import { describe, expect, it } from 'vitest';

import { isGatewayChannelUnread } from './gatewayChannelUnread';

describe('isGatewayChannelUnread', () => {
  it('marks a channel unread when its latest message is newer than the read cursor', () => {
    expect(isGatewayChannelUnread({ lastMessageId: 12, readMessageId: 10 })).toBe(true);
  });

  it('does not mark the selected channel unread', () => {
    expect(isGatewayChannelUnread({ lastMessageId: 12, readMessageId: 10, selected: true })).toBe(
      false,
    );
  });

  it('keeps legacy channel session unread state', () => {
    expect(isGatewayChannelUnread({ legacyUnread: true })).toBe(true);
  });
});
