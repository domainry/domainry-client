import { ReactRenderer } from '@tiptap/react';

import { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion';
import { MentionContext } from './MentionContext';
import { MentionPopover, MentionPopoverRef } from './MentionPopover';

class MentionRenderer {
  renderer: ReactRenderer<MentionPopoverRef> | null = null;

  constructor(private readonly context: MentionContext) {}

  private editor: SuggestionProps['editor'] | null = null;
  private blurHandler: (() => void) | null = null;

  onStart = (props: SuggestionProps) => {
    if (!props.clientRect) return;
    this.editor = props.editor;
    this.renderer = new ReactRenderer(MentionPopover, {
      props: {
        ...props,
        onClose: this.onExit,
        context: this.context,
      },
      editor: props.editor,
    });
    document.body.appendChild(this.renderer.element);

    this.blurHandler = () => this.onExit();
    this.editor.on('blur', this.blurHandler);
  };

  onUpdate = (props: SuggestionProps) => {
    if (!this.renderer) return;
    this.renderer.updateProps({
      ...props,
      onClose: this.onExit,
      context: this.context,
    });
  };

  onKeyDown = (props: SuggestionKeyDownProps) => {
    if (!this.renderer) return false;
    return this.renderer.ref?.onKeyDown(props) || false;
  };

  onExit = () => {
    if (this.editor && this.blurHandler) {
      this.editor.off('blur', this.blurHandler);
      this.blurHandler = null;
    }
    this.editor = null;
    if (!this.renderer) return;
    this.renderer.element.remove();
    this.renderer.destroy();
    this.renderer = null;
  };
}

export function renderMentionSuggestion(context: MentionContext) {
  return () => new MentionRenderer(context);
}
