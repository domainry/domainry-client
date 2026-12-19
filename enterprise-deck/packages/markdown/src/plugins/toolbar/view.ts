import type { Ctx } from '@milkdown/kit/ctx';
import { TooltipProvider } from '@milkdown/kit/plugin/tooltip';
import type { EditorState, PluginView } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import { I18nProvider } from '@lingui/react';
import { createElement } from 'react';
import { createRoot, Root } from 'react-dom/client';

import ToolBar from '@/components/ToolBar';
import { markdownI18nCtx } from '@/plugins/i18n';

export class ToolPluginView implements PluginView {
  #tooltipProvider: TooltipProvider;
  #ctx: Ctx;
  #markdownRoot: HTMLElement;
  #focusCheckFrame: number | null = null;
  root: Root;
  dom: HTMLDivElement;

  constructor(ctx: Ctx, view: EditorView) {
    this.#ctx = ctx;
    this.#markdownRoot = view.dom.parentElement ?? view.dom;
    this.dom = document.createElement('div');
    this.root = createRoot(this.dom);
    this.render(false);
    this.dom.style.cssText = 'position: absolute';

    this.#tooltipProvider = new TooltipProvider({
      content: this.dom,
      debounce: 20,
      offset: 10,
    });

    this.#tooltipProvider.onShow = () => {
      this.render(true);
    };

    this.#tooltipProvider.onHide = () => {
      this.render(false);
    };

    this.#markdownRoot.addEventListener('focusout', this.handleFocusOut);
    this.update(view);
  }

  update = (view: EditorView, prevState?: EditorState) => {
    this.#tooltipProvider.update(view, prevState);
  };

  hide = () => {
    this.#tooltipProvider.hide();
  };

  handleFocusOut = () => {
    if (this.#focusCheckFrame !== null) {
      cancelAnimationFrame(this.#focusCheckFrame);
    }

    this.#focusCheckFrame = requestAnimationFrame(() => {
      this.#focusCheckFrame = null;
      const activeElement = document.activeElement;
      if (!this.isFocusInside(activeElement)) {
        this.hide();
      }
    });
  };

  isFocusInside = (activeElement: Element | null) => {
    if (!activeElement) return false;
    if (this.#markdownRoot.contains(activeElement)) return true;
    if (this.dom.contains(activeElement)) return true;
    return activeElement.closest('.verd-dropdown') !== null;
  };

  render = (isShow: boolean) => {
    this.root.render(
      createElement(
        I18nProvider,
        { i18n: this.#ctx.get(markdownI18nCtx.key) },
        createElement(ToolBar, { ctx: this.#ctx, isShow, onHide: this.hide }),
      ),
    );
  };

  destroy = () => {
    this.#markdownRoot.removeEventListener('focusout', this.handleFocusOut);
    if (this.#focusCheckFrame !== null) {
      cancelAnimationFrame(this.#focusCheckFrame);
    }
    this.#tooltipProvider.destroy();
    this.root.unmount();
  };
}
