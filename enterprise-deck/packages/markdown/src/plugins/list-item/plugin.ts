import { Ctx } from '@milkdown/ctx';
import {
  bulletListSchema,
  listItemSchema,
  orderedListSchema,
  paragraphSchema,
} from '@milkdown/kit/preset/commonmark';
import { $command } from '@milkdown/kit/utils';
import { Fragment, Node } from '@milkdown/prose/model';
import { EditorState, Transaction } from '@milkdown/prose/state';

interface ListContext {
  listNode: Node;
  listPos: number;
  listItemIndex: number;
  parentListItemNode: Node | null;
  parentListItemPos: number;
  parentListNode: Node | null;
  parentListPos: number;
  parentListItemIndex: number;
}

function findListContext(doc: Node, listItemPos: number): ListContext | null {
  const $pos = doc.resolve(listItemPos);
  let listNode: Node | null = null;
  let listPos = -1;
  let listItemIndex = -1;

  for (let depth = $pos.depth; depth >= 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === 'bullet_list' || node.type.name === 'ordered_list') {
      listNode = node;
      listPos = $pos.before(depth);
      listItemIndex = $pos.index(depth);
      break;
    }
  }

  if (!listNode) {
    return null;
  }

  let parentListItemNode: Node | null = null;
  let parentListItemPos = -1;
  let parentListNode: Node | null = null;
  let parentListPos = -1;
  let parentListItemIndex = -1;

  const $listPos = doc.resolve(listPos);
  for (let depth = $listPos.depth; depth > 0; depth--) {
    const node = $listPos.node(depth);
    if (node.type.name === 'list_item') {
      parentListItemNode = node;
      parentListItemPos = $listPos.before(depth);
      break;
    }
  }

  if (parentListItemNode && parentListItemPos !== -1) {
    const $parentPos = doc.resolve(parentListItemPos);
    for (let depth = $parentPos.depth; depth >= 0; depth--) {
      const node = $parentPos.node(depth);
      if (node.type.name === 'bullet_list' || node.type.name === 'ordered_list') {
        parentListNode = node;
        parentListPos = $parentPos.before(depth);
        parentListItemIndex = $parentPos.index(depth);
        break;
      }
    }
  }

  return {
    listItemIndex,
    listNode,
    listPos,
    parentListItemNode,
    parentListItemPos,
    parentListItemIndex,
    parentListNode,
    parentListPos,
  };
}

// 将列表中的某一项list-item解除list标识
function unwrapListItem(
  ctx: Ctx,
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  listItemNode: Node,
): boolean {
  const collectParagraphsFromListItem = (node: any, paragraphType: any, result: any[]): void => {
    node.forEach((child: any) => {
      if (child.type.name === 'paragraph') {
        result.push(paragraphType.create(null, child.content));
      } else if (child.type.name === 'bullet_list' || child.type.name === 'ordered_list') {
        child.forEach((listItem: any) => {
          collectParagraphsFromListItem(listItem, paragraphType, result);
        });
      }
    });
  };

  let listItemPos = -1;
  state.doc.descendants((node, pos) => {
    if (node === listItemNode) {
      listItemPos = pos;
      return false;
    }
    return true;
  });
  if (listItemPos === -1) {
    return false;
  }

  const listContext = findListContext(state.doc, listItemPos);
  if (!listContext) {
    return false;
  }
  const {
    listNode,
    listPos,
    listItemIndex,
    parentListItemNode,
    parentListNode,
    parentListPos,
    parentListItemIndex,
  } = listContext;

  const listItemType = listItemSchema.type(ctx);
  const tr = state.tr;

  if (listItemIndex > 0) {
    const prevSiblingItem = listNode.child(listItemIndex - 1);

    const prevSiblingChildren: any[] = [];
    prevSiblingItem.forEach(child => {
      prevSiblingChildren.push(child);
    });

    listItemNode.forEach(child => {
      prevSiblingChildren.push(child);
    });

    const newPrevSibling = listItemType.create(prevSiblingItem.attrs, prevSiblingChildren);

    const newListItems: any[] = [];
    listNode.forEach((child, _, index) => {
      if (index === listItemIndex - 1) {
        newListItems.push(newPrevSibling);
      } else if (index !== listItemIndex) {
        newListItems.push(child);
      }
    });

    const listEnd = listPos + listNode.nodeSize;
    const newList = listNode.type.create(listNode.attrs, newListItems);

    tr.replaceWith(listPos, listEnd, newList);
  } else {
    if (!parentListItemNode) {
      const paragraphType = paragraphSchema.type(ctx);
      const listEnd = listPos + listNode.nodeSize;

      const paragraphs: any[] = [];
      collectParagraphsFromListItem(listItemNode, paragraphType, paragraphs);

      const remainingItems: any[] = [];
      listNode.forEach((item, _, index) => {
        if (index > listItemIndex) {
          remainingItems.push(item);
        }
      });

      const newNodes: any[] = [...paragraphs];
      if (remainingItems.length > 0) {
        const newList = listNode.type.create(listNode.attrs, remainingItems);
        newNodes.push(newList);
      }

      tr.replaceWith(listPos, listEnd, Fragment.from(newNodes));
    } else {
      if (!parentListNode) {
        return false;
      }

      const outerItemChildren: any[] = [];

      parentListItemNode.forEach(child => {
        if (child === listNode) {
          listItemNode.forEach(c => {
            outerItemChildren.push(c);
          });

          const remainingItems: any[] = [];
          listNode.forEach((item, _, index) => {
            if (index > listItemIndex) {
              remainingItems.push(item);
            }
          });

          if (remainingItems.length > 0) {
            const newList = listNode.type.create(listNode.attrs, remainingItems);
            outerItemChildren.push(newList);
          }
        } else {
          outerItemChildren.push(child);
        }
      });

      const newOuterItem = listItemType.create(parentListItemNode.attrs, outerItemChildren);

      const newOuterListItems: any[] = [];
      parentListNode.forEach((child, _, index) => {
        if (index === parentListItemIndex) {
          newOuterListItems.push(newOuterItem);
        } else {
          newOuterListItems.push(child);
        }
      });

      const outerListEnd = parentListPos + parentListNode.nodeSize;
      const newOuterList = parentListNode.type.create(parentListNode.attrs, newOuterListItems);

      tr.replaceWith(parentListPos, outerListEnd, newOuterList);
    }
  }

  if (dispatch) {
    dispatch(tr.scrollIntoView());
  }
  return true;
}

// 有序列表的切换
export const toggleOrderList = $command('toggle-order-list', (ctx: Ctx) => {
  return () => (state, dispatch) => {
    const { selection } = state;
    const { from, to } = selection;

    const collectParagraphs = (
      doc: Node,
      fromPos: number,
      toPos: number,
    ): { node: Node; pos: number; depth: number; index: number }[] => {
      const items: { node: Node; pos: number; depth: number; index: number }[] = [];
      const seen = new Set<Node>();

      doc.nodesBetween(fromPos, toPos, (node, pos) => {
        if (node.type.name === 'paragraph' && !seen.has(node)) {
          seen.add(node);
          const $pos = doc.resolve(pos);
          const parentNode = $pos.node($pos.depth);

          if (parentNode.type.name === 'list_item') {
            const paragraphIndex = $pos.index($pos.depth);
            if (paragraphIndex === 0) {
              return true;
            }
          }

          const index = $pos.index($pos.depth);
          items.push({ node, pos, depth: $pos.depth, index });
        }
        return true;
      });

      items.sort((a, b) => {
        if (a.depth !== b.depth) {
          return b.depth - a.depth;
        }
        return b.index - a.index;
      });

      return items;
    };

    const safeFrom = Math.min(from, state.doc.content.size);
    let currentSafeTo = Math.min(to, state.doc.content.size);

    let paragraphs = collectParagraphs(state.doc, safeFrom, currentSafeTo);

    if (paragraphs.length === 0) {
      const collectListItems = (
        doc: Node,
        fromPos: number,
        toPos: number,
      ): { node: Node; depth: number; index: number }[] => {
        const items: { node: Node; depth: number; index: number }[] = [];
        const seen = new Set<Node>();

        doc.nodesBetween(fromPos, toPos, (node, pos) => {
          if (node.type.name === 'paragraph') {
            const $pos = doc.resolve(pos);
            for (let depth = $pos.depth; depth > 0; depth--) {
              const parentNode = $pos.node(depth);
              if (parentNode.type.name === 'list_item') {
                const paragraphIndex = $pos.index(depth);
                if (paragraphIndex !== 0) {
                  break;
                }
                if (!seen.has(parentNode)) {
                  seen.add(parentNode);
                  const index = $pos.index(depth - 1);
                  items.push({ node: parentNode, depth, index });
                }
                break;
              }
            }
          }
          return true;
        });

        items.sort((a, b) => {
          if (a.depth !== b.depth) {
            return b.depth - a.depth;
          }
          return b.index - a.index;
        });

        return items;
      };

      const safeFrom = from;
      let currentSafeTo = to;

      let listItems = collectListItems(state.doc, safeFrom, currentSafeTo);
      if (listItems.length === 0) {
        return false;
      }

      let currentState = state;
      while (listItems.length > 0) {
        const { node } = listItems[0];
        const result = unwrapListItem(
          ctx,
          currentState,
          tr => {
            currentState = currentState.apply(tr);
          },
          node,
        );
        if (!result) {
          break;
        }
        currentSafeTo = Math.min(currentSafeTo - 2, currentState.doc.content.size);
        listItems = collectListItems(currentState.doc, safeFrom, currentSafeTo);
      }

      if (dispatch && currentState !== state) {
        dispatch(
          state.tr.replace(
            0,
            state.doc.content.size,
            currentState.doc.slice(0, currentState.doc.content.size),
          ),
        );
      }

      return currentState !== state;
    }

    const listItemType = listItemSchema.type(ctx);
    const orderedListType = orderedListSchema.type(ctx);

    let currentState = state;
    while (paragraphs.length > 0) {
      const { node: paragraphNode, pos: paragraphPos } = paragraphs[0];
      const paragraphEnd = paragraphPos + paragraphNode.nodeSize;

      const newListItem = listItemType.create(null, [paragraphNode]);

      const $pos = currentState.doc.resolve(paragraphPos);
      const parentNode = $pos.parent;
      const indexInParent = $pos.index();

      const prevSibling = indexInParent > 0 ? parentNode.child(indexInParent - 1) : null;
      const nextSibling =
        indexInParent < parentNode.childCount - 1 ? parentNode.child(indexInParent + 1) : null;

      const prevIsOrderedList = prevSibling?.type.name === 'ordered_list';
      const nextIsOrderedList = nextSibling?.type.name === 'ordered_list';

      let tr;
      if (prevIsOrderedList && nextIsOrderedList) {
        const prevStart = paragraphPos - prevSibling.nodeSize;
        const nextEnd = paragraphEnd + nextSibling.nodeSize;
        const mergedChildren: Node[] = [];
        prevSibling.forEach(child => mergedChildren.push(child));
        mergedChildren.push(newListItem);
        nextSibling.forEach(child => mergedChildren.push(child));
        const mergedList = orderedListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(prevStart, nextEnd, mergedList);
      } else if (prevIsOrderedList) {
        const prevStart = paragraphPos - prevSibling.nodeSize;
        const mergedChildren: Node[] = [];
        prevSibling.forEach(child => mergedChildren.push(child));
        mergedChildren.push(newListItem);
        const mergedList = orderedListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(prevStart, paragraphEnd, mergedList);
      } else if (nextIsOrderedList) {
        const nextEnd = paragraphEnd + nextSibling.nodeSize;
        const mergedChildren: Node[] = [newListItem];
        nextSibling.forEach(child => mergedChildren.push(child));
        const mergedList = orderedListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(paragraphPos, nextEnd, mergedList);
      } else {
        const newOrderedList = orderedListType.create(null, [newListItem]);
        tr = currentState.tr.replaceWith(paragraphPos, paragraphEnd, newOrderedList);
      }

      currentState = currentState.apply(tr);

      currentSafeTo += 2;
      paragraphs = collectParagraphs(currentState.doc, safeFrom, currentSafeTo);
    }

    if (dispatch && currentState !== state) {
      dispatch(
        state.tr
          .replace(
            0,
            state.doc.content.size,
            currentState.doc.slice(0, currentState.doc.content.size),
          )
          .scrollIntoView(),
      );
    }
    return currentState !== state;
  };
});

// 无序列表的切换
export const toggleBulletList = $command('toggle-bullet-list', (ctx: Ctx) => {
  return () => (state, dispatch) => {
    const { selection } = state;
    const { from, to } = selection;

    const collectParagraphs = (
      doc: Node,
      fromPos: number,
      toPos: number,
    ): { node: Node; pos: number; depth: number; index: number }[] => {
      const items: { node: Node; pos: number; depth: number; index: number }[] = [];
      const seen = new Set<Node>();

      doc.nodesBetween(fromPos, toPos, (node, pos) => {
        if (node.type.name === 'paragraph' && !seen.has(node)) {
          seen.add(node);
          const $pos = doc.resolve(pos);
          const parentNode = $pos.node($pos.depth);

          if (parentNode.type.name === 'list_item') {
            const paragraphIndex = $pos.index($pos.depth);
            if (paragraphIndex === 0) {
              return true;
            }
          }

          const index = $pos.index($pos.depth);
          items.push({ node, pos, depth: $pos.depth, index });
        }
        return true;
      });

      items.sort((a, b) => {
        if (a.depth !== b.depth) {
          return b.depth - a.depth;
        }
        return b.index - a.index;
      });

      return items;
    };

    const safeFrom = Math.min(from, state.doc.content.size);
    let currentSafeTo = Math.min(to, state.doc.content.size);

    let paragraphs = collectParagraphs(state.doc, safeFrom, currentSafeTo);

    if (paragraphs.length === 0) {
      const collectListItems = (
        doc: Node,
        fromPos: number,
        toPos: number,
      ): { node: Node; depth: number; index: number }[] => {
        const items: { node: Node; depth: number; index: number }[] = [];
        const seen = new Set<Node>();

        doc.nodesBetween(fromPos, toPos, (node, pos) => {
          if (node.type.name === 'paragraph') {
            const $pos = doc.resolve(pos);
            for (let depth = $pos.depth; depth > 0; depth--) {
              const parentNode = $pos.node(depth);
              if (parentNode.type.name === 'list_item') {
                const paragraphIndex = $pos.index(depth);
                if (paragraphIndex !== 0) {
                  break;
                }
                if (!seen.has(parentNode)) {
                  seen.add(parentNode);
                  const index = $pos.index(depth - 1);
                  items.push({ node: parentNode, depth, index });
                }
                break;
              }
            }
          }
          return true;
        });

        items.sort((a, b) => {
          if (a.depth !== b.depth) {
            return b.depth - a.depth;
          }
          return b.index - a.index;
        });

        return items;
      };

      const safeFrom = from;
      let currentSafeTo = to;

      let listItems = collectListItems(state.doc, safeFrom, currentSafeTo);
      if (listItems.length === 0) {
        return false;
      }

      let currentState = state;
      while (listItems.length > 0) {
        const { node } = listItems[0];
        const result = unwrapListItem(
          ctx,
          currentState,
          tr => {
            currentState = currentState.apply(tr);
          },
          node,
        );
        if (!result) {
          break;
        }
        currentSafeTo = Math.min(currentSafeTo - 2, currentState.doc.content.size);
        listItems = collectListItems(currentState.doc, safeFrom, currentSafeTo);
      }

      if (dispatch && currentState !== state) {
        dispatch(
          state.tr.replace(
            0,
            state.doc.content.size,
            currentState.doc.slice(0, currentState.doc.content.size),
          ),
        );
      }

      return currentState !== state;
      return false;
    }

    const listItemType = listItemSchema.type(ctx);
    const bulletListType = bulletListSchema.type(ctx);

    let currentState = state;
    while (paragraphs.length > 0) {
      const { node: paragraphNode, pos: paragraphPos } = paragraphs[0];
      const paragraphEnd = paragraphPos + paragraphNode.nodeSize;

      const newListItem = listItemType.create(null, [paragraphNode]);

      const $pos = currentState.doc.resolve(paragraphPos);
      const parentNode = $pos.parent;
      const indexInParent = $pos.index();

      const prevSibling = indexInParent > 0 ? parentNode.child(indexInParent - 1) : null;
      const nextSibling =
        indexInParent < parentNode.childCount - 1 ? parentNode.child(indexInParent + 1) : null;

      const prevIsBulletList = prevSibling?.type.name === 'bullet_list';
      const nextIsBulletList = nextSibling?.type.name === 'bullet_list';

      let tr;
      if (prevIsBulletList && nextIsBulletList) {
        const prevStart = paragraphPos - prevSibling.nodeSize;
        const nextEnd = paragraphEnd + nextSibling.nodeSize;
        const mergedChildren: Node[] = [];
        prevSibling.forEach(child => mergedChildren.push(child));
        mergedChildren.push(newListItem);
        nextSibling.forEach(child => mergedChildren.push(child));
        const mergedList = bulletListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(prevStart, nextEnd, mergedList);
      } else if (prevIsBulletList) {
        const prevStart = paragraphPos - prevSibling.nodeSize;
        const mergedChildren: Node[] = [];
        prevSibling.forEach(child => mergedChildren.push(child));
        mergedChildren.push(newListItem);
        const mergedList = bulletListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(prevStart, paragraphEnd, mergedList);
      } else if (nextIsBulletList) {
        const nextEnd = paragraphEnd + nextSibling.nodeSize;
        const mergedChildren: Node[] = [newListItem];
        nextSibling.forEach(child => mergedChildren.push(child));
        const mergedList = bulletListType.create(null, mergedChildren);
        tr = currentState.tr.replaceWith(paragraphPos, nextEnd, mergedList);
      } else {
        const newBulletList = bulletListType.create(null, [newListItem]);
        tr = currentState.tr.replaceWith(paragraphPos, paragraphEnd, newBulletList);
      }

      currentState = currentState.apply(tr);

      currentSafeTo += 2;
      paragraphs = collectParagraphs(currentState.doc, safeFrom, currentSafeTo);
    }

    if (dispatch && currentState !== state) {
      dispatch(
        state.tr
          .replace(
            0,
            state.doc.content.size,
            currentState.doc.slice(0, currentState.doc.content.size),
          )
          .scrollIntoView(),
      );
    }
    return currentState !== state;
  };
});
