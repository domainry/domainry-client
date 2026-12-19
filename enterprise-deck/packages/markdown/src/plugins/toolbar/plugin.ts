import type { Ctx } from '@milkdown/kit/ctx';
import type { EditorView } from '@milkdown/kit/prose/view';
import { Plugin } from '@milkdown/kit/prose/state';
import { $prose } from '@milkdown/kit/utils';

import { ToolPluginView } from './view';

export const createToolbarPlugin = $prose((ctx: Ctx) => {
  const plugin: Plugin = new Plugin({ view: (view: EditorView) => new ToolPluginView(ctx, view) });
  return plugin;
});
