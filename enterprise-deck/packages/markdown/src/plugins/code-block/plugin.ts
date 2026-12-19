import { $view as milkdownView } from '@milkdown/kit/utils';
import { codeBlockSchema } from '@milkdown/preset-commonmark';

import { CodeBlockView } from './view';

export const codeBlockPlugin = milkdownView(codeBlockSchema.node, ctx => {
  return (node, view, getPos) => {
    const dom = new CodeBlockView(node, view, getPos, ctx);
    return dom;
  };
});
