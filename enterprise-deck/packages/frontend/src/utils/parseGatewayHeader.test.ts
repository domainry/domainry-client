import { describe, expect, it } from 'vitest';

import type { GatewayMessageHandle, UserMessageBlock, UserMessageBody } from '@verdent/shared';
import { GATEWAY_EMPTY_BODY_PLACEHOLDER } from '@verdent/shared';

import { getGatewayConversationAccountId, stripGatewayPrefix } from './parseGatewayHeader';

function makeMessage(blocks: UserMessageBlock[]): UserMessageBody {
  return { thinkLevel: 0, content: blocks };
}

const GATEWAY_HEADER = [
  '<Gateway>',
  'Channel Name: lark',
  'Sender: alice',
  'Target: bot',
  'Conversation: lark:alice:bot',
  '</Gateway>',
].join('\n');

describe('stripGatewayPrefix', () => {
  it('keeps real body text after stripping the gateway header', () => {
    const message = makeMessage([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: `${GATEWAY_HEADER}\nhello world` }],
      },
    ]);

    const stripped = stripGatewayPrefix(message);

    expect(stripped.content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'hello world' }] },
    ]);
  });

  it('returns input unchanged when there is no gateway header', () => {
    const message = makeMessage([
      { type: 'paragraph', content: [{ type: 'text', text: 'just a normal message' }] },
    ]);

    expect(stripGatewayPrefix(message)).toBe(message);
  });

  it('replaces the gateway empty-body placeholder with an empty paragraph', () => {
    const message = makeMessage([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: `${GATEWAY_HEADER}\n${GATEWAY_EMPTY_BODY_PLACEHOLDER}` }],
      },
    ]);

    const stripped = stripGatewayPrefix(message);

    expect(stripped.content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: '' }] },
    ]);
  });

  it('preserves the existing empty-body layout for other IM channels', () => {
    const attachment: UserMessageBlock = {
      type: 'paragraph',
      content: [{ type: 'img', path: '/tmp/image.png', alt: 'image', size: 123, mimeType: 'image/png' }],
    };
    const message = makeMessage([
      { type: 'paragraph', content: [{ type: 'text', text: `${GATEWAY_HEADER}\n` }] },
      attachment,
    ]);
    expect(stripGatewayPrefix(message).content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: '' }] },
      attachment,
    ]);
  });

  it('drops the leading empty paragraph when the gateway empty-body placeholder precedes attachment blocks', () => {
    const attachmentBlock: UserMessageBlock = {
      type: 'paragraph',
      content: [
        {
          type: 'mention',
          mentionType: 'file',
          path: '/tmp/example.csv',
          name: 'example.csv',
        } as unknown as UserMessageBlock['content'][number],
        { type: 'text', text: '  please analyze' },
      ],
    };
    const message = makeMessage([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: `${GATEWAY_HEADER}\n${GATEWAY_EMPTY_BODY_PLACEHOLDER}` }],
      },
      attachmentBlock,
    ]);

    const stripped = stripGatewayPrefix(message);

    expect(stripped.content).toEqual([attachmentBlock]);
  });
});

describe('LINE group bot mention display', () => {
  const handle: GatewayMessageHandle = {
    channelType: 'line',
    accountId: 'line-bot',
    sessionType: 'group',
    sender: { id: 'alice' },
    target: { id: 'group' },
    routing: { originatingChannel: 'line', originatingTarget: 'group' },
  };
  const context = { handle, botDisplayName: 'verdent-test-1' };
  const lineHeader = GATEWAY_HEADER.replace('Channel Name: lark', 'Channel Name: line');

  function messageWithText(text: string, header = lineHeader): UserMessageBody {
    return makeMessage([
      { type: 'paragraph', content: [{ type: 'text', text: `${header}\n${text}` }] },
    ]);
  }

  it('removes only the leading known bot mention while preserving the stored message and attachments', () => {
    const message = messageWithText('@verdent-test-1 你好 @alice\n请看附件');
    const attachment: UserMessageBlock = {
      type: 'paragraph',
      content: [
        { type: 'img', path: '/tmp/line-image.png', alt: 'image', size: 123, mimeType: 'image/png' },
        { type: 'text', text: 'attachment caption' },
      ],
    };
    message.content.push(attachment);
    const original = structuredClone(message);

    const result = stripGatewayPrefix(message, context);

    expect(result.content[0]).toEqual({
      type: 'paragraph',
      content: [{ type: 'text', text: '你好 @alice\n请看附件' }],
    });
    expect(result.content[1]).toBe(attachment);
    expect(message).toEqual(original);
  });

  it.each([
    '@alice 你好 @verdent-test-1',
    '@verdent-test-10 你好',
    '请问 @verdent-test-1 在吗',
    'email@verdent-test-1.example',
  ])('preserves content that is not a leading exact bot mention: %s', text => {
    const result = stripGatewayPrefix(messageWithText(text), context);
    expect(result.content[0]?.content).toEqual([{ type: 'text', text }]);
  });

  it('handles names literally and removes only the mention and separating whitespace', () => {
    const result = stripGatewayPrefix(messageWithText('  @Bot [a+b] \n你好  '), {
      handle,
      botDisplayName: 'Bot [a+b]',
    });
    expect(result.content[0]?.content).toEqual([{ type: 'text', text: '你好  ' }]);
  });

  it('renders a bot-only mention as an empty body', () => {
    const result = stripGatewayPrefix(messageWithText('@verdent-test-1'), context);
    expect(result.content[0]?.content).toEqual([{ type: 'text', text: '' }]);
  });

  it('drops a bot-only paragraph without losing the following image', () => {
    const message = messageWithText('@verdent-test-1');
    const attachment: UserMessageBlock = {
      type: 'paragraph',
      content: [{ type: 'img', path: '/tmp/line-image.png', alt: 'image', size: 123, mimeType: 'image/png' }],
    };
    message.content.push(attachment);
    expect(stripGatewayPrefix(message, context).content).toEqual([attachment]);
    expect(message.content).toHaveLength(2);
  });

  it('keeps mentions when identity is unknown, in DMs, and on other IM channels', () => {
    const text = '@verdent-test-1 你好';
    const message = messageWithText(text);
    const results = [
      stripGatewayPrefix(message),
      stripGatewayPrefix(message, { handle }),
      stripGatewayPrefix(message, { handle, botDisplayName: ' ' }),
      stripGatewayPrefix(message, { ...context, handle: { ...handle, sessionType: 'bot_dm' } }),
      stripGatewayPrefix(message, { ...context, handle: { ...handle, channelType: 'slack' } }),
      stripGatewayPrefix(messageWithText(text, GATEWAY_HEADER), context),
    ];
    for (const result of results) {
      expect(result.content[0]?.content).toEqual([{ type: 'text', text }]);
    }
    const plainMessage = makeMessage([
      { type: 'paragraph', content: [{ type: 'text', text }] },
    ]);
    expect(stripGatewayPrefix(plainMessage, context)).toBe(plainMessage);
  });
});

describe('getGatewayConversationAccountId', () => {
  it('returns the account segment from canonical conversation ids', () => {
    expect(getGatewayConversationAccountId('feishu:wuxia-test-account:oc_group')).toBe(
      'wuxia-test-account',
    );
  });

  it('falls back to default for legacy two-segment conversation ids', () => {
    expect(getGatewayConversationAccountId('feishu:oc_group')).toBe('default');
  });
});
