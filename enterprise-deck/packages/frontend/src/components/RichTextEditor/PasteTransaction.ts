import { Fragment, type Node as ProseMirrorNode, Slice } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';

export function insertClipboardBlocksIntoTransaction(
  transaction: Transaction,
  blocks: ProseMirrorNode[],
): void {
  if (blocks.length === 0) return;

  if (blocks.length === 1) {
    transaction.replaceSelection(new Slice(blocks[0].content, 0, 0));
    return;
  }

  transaction.replaceSelection(
    new Slice(Fragment.fromArray(blocks), 1, 1),
  );
}
