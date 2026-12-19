import { describe, expect, it } from 'vitest';

import { canonicalizeGatewayConversationId } from '../gatewayConversationId.js';

describe('canonicalizeGatewayConversationId', () => {
  it('keeps canonical account-scoped ids unchanged', () => {
    expect(canonicalizeGatewayConversationId('slack:default:U123')).toBe('slack:default:U123');
    expect(canonicalizeGatewayConversationId('feishu:default:oc_123')).toBe(
      'feishu:default:oc_123',
    );
  });

  it('removes legacy target prefixes from account-scoped ids', () => {
    expect(canonicalizeGatewayConversationId('slack:default:user:U123')).toBe(
      'slack:default:U123',
    );
    expect(canonicalizeGatewayConversationId('feishu:default:chat:oc_123')).toBe(
      'feishu:default:oc_123',
    );
  });

  it('adds the default account for no-account ids', () => {
    expect(canonicalizeGatewayConversationId('feishu:ou_123')).toBe('feishu:default:ou_123');
    expect(canonicalizeGatewayConversationId('feishu:user:ou_123')).toBe(
      'feishu:default:ou_123',
    );
  });

  it('preserves thread suffixes', () => {
    expect(canonicalizeGatewayConversationId('slack:T123:channel:C456:T789')).toBe(
      'slack:T123:C456:T789',
    );
  });
});
