import type { UserMessageBody, UserMessageContent } from '@verdent/shared';

function contentText(content: UserMessageContent): string {
  return content.type === 'text' ? content.text : '';
}

export function getUserMessagePlainText(message: UserMessageBody, maxLength?: number): string {
  const text = (message.content ?? [])
    .map(block => (block.content ?? []).map(contentText).join(''))
    .join('\n')
    .trim();

  return maxLength === undefined ? text : text.slice(0, maxLength);
}
