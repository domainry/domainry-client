import { transformMarkdownProse } from './transformMarkdownProse.js';

/**
 * Strip gateway reply directive from assistant text.
 * Agent inserts [[reply]] to force quoting the triggering message on final send.
 * The tag may appear anywhere in the text (start, middle, or on its own line).
 */
const REPLY_TAG_RE = /\[\[\s*reply\s*\]\]/i;

export function parseReplyTag(text: string): { hasReplyTag: boolean; strippedText: string } {
  if (!text) {
    return { hasReplyTag: false, strippedText: text };
  }
  let hasReplyTag = false;
  const stripped = transformMarkdownProse(text, value => {
    if (hasReplyTag) return value;
    return value.replace(REPLY_TAG_RE, () => {
      hasReplyTag = true;
      return '';
    });
  });
  if (!hasReplyTag) {
    return { hasReplyTag: false, strippedText: text };
  }
  return {
    hasReplyTag: true,
    strippedText: stripped.replace(/^\s+/, ''),
  };
}
