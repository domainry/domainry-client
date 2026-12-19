import { UserMessageBlock } from '@verdent/shared';
import { splitTextToParagraphs } from '../RichTextEditor/textUtils';
import { TEXT_SELECTABLE_ATTR } from './constants';

export function textToDraftContent(text: string): UserMessageBlock[] {
  return splitTextToParagraphs(text);
}

export function isInSelectableContainer(node: Node | null): boolean {
  if (!node) return false;
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement && current.hasAttribute(TEXT_SELECTABLE_ATTR)) {
      return true;
    }
    current = current.parentNode;
  }
  return false;
}
