import type { GatewayConversationBinding } from '@verdent/shared';
import { describe, expect, it } from 'vitest';

import type { GatewayChannelInfo } from '@/utils/parseGatewayHeader';
import { getLinkedConversationDisplayName } from './imChannelLinkedLabels';

const baseBinding = {
  id: 'binding-1',
  botBindingId: 'bot-1',
  channelType: 'feishu',
  accountId: 'default',
  conversationId: 'feishu:default:oc_1',
  allowListId: 'oc_1',
  sessionType: 'group',
  managerSessionId: 'manager-1',
  title: '吴霞',
  status: 'active',
  createdAt: 1,
  updatedAt: 2,
} satisfies GatewayConversationBinding;

const baseChannel = {
  channelId: 'oc_1',
  conversationId: 'feishu:default:oc_1',
  channelType: 'feishu',
  sender: '吴霞',
  target: 'Verdie-dawang',
  lastMessage: '',
  messageCount: 1,
  sessionId: 'manager-1',
} satisfies GatewayChannelInfo;

describe('imChannelLinkedLabels', () => {
  it('uses the sidebar channel target before the binding title', () => {
    expect(getLinkedConversationDisplayName(baseBinding, [baseChannel])).toBe('Verdie-dawang');
  });

  it('matches placeholder binding channels by binding id', () => {
    expect(
      getLinkedConversationDisplayName(baseBinding, [
        {
          ...baseChannel,
          bindingId: 'binding-1',
          channelId: 'binding:binding-1',
          conversationId: 'feishu:default:other',
          target: 'Linked placeholder',
        },
      ]),
    ).toBe('Linked placeholder');
  });

  it('falls back to the binding label when no sidebar channel matches', () => {
    expect(
      getLinkedConversationDisplayName(baseBinding, [
        {
          ...baseChannel,
          channelId: 'oc_2',
          conversationId: 'feishu:default:oc_2',
          sessionId: 'manager-2',
        },
      ]),
    ).toBe('吴霞');
  });

  it('does not show Slack internal ids as fallback labels', () => {
    expect(
      getLinkedConversationDisplayName(
        {
          ...baseBinding,
          channelType: 'slack',
          conversationId: 'slack:default:C0BEF3PASF3',
          allowListId: 'C0BEF3PASF3',
          title: 'C0BEF3PASF3',
        },
        [],
      ),
    ).toBe('Slack');
  });
});