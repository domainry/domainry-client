import type { UserMessageBlock, UserMessageContent } from '@verdent/shared';

function shouldKeepDocNode(node: UserMessageContent): boolean {
  if (node.type !== 'text') {
    return node.type !== 'img';
  }

  return node.text.length > 0;
}

export function normalizeUserMessageBlocksForDoc(blocks: UserMessageBlock[]): UserMessageBlock[] {
  const normalizedBlocks = blocks
    .map(block => {
      const normalizedContent = block.content.filter(shouldKeepDocNode);
      return {
        originalContentLength: block.content.length,
        block: {
          ...block,
          content: normalizedContent,
        },
      };
    })
    .filter(({ originalContentLength, block }) => {
      if (originalContentLength === 0) {
        return true;
      }

      return block.content.length > 0;
    })
    .map(({ block }) => block);

  const hasMeaningfulContent = normalizedBlocks.some(block =>
    block.content.some(node => node.type !== 'text' || node.text.trim().length > 0),
  );

  return hasMeaningfulContent ? normalizedBlocks : [];
}
