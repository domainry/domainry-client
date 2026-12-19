import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, type ReactNodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import { useLayoutEffect, useRef } from 'react';

export interface InlinePlaceholderAttrs {
  placeholder: string;
  value: string;
}

export interface InlinePlaceholderOptions {
  onSend?: () => void;
}

const InlinePlaceholderView = (props: ReactNodeViewProps<HTMLInputElement>) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const attrs = props.node.attrs as InlinePlaceholderAttrs & { autoFocus?: boolean };
  const options = props.extension.options as InlinePlaceholderOptions;
  const visibleText = attrs.value || attrs.placeholder;

  useLayoutEffect(() => {
    if (attrs.autoFocus) {
      inputRef.current?.focus();
    }
  }, [attrs.autoFocus]);

  const moveSelectionOutside = (position: 'before' | 'after') => {
    const nodePosition = props.getPos();
    if (typeof nodePosition !== 'number') return;
    props.editor
      .chain()
      .focus()
      .setTextSelection(nodePosition + (position === 'after' ? props.node.nodeSize : 0))
      .run();
  };

  return (
    <NodeViewWrapper
      as='span'
      className='inline-placeholder-node'
      data-inline-placeholder
      data-placeholder={attrs.placeholder}
      data-value={attrs.value}
    >
      <span className='inline-placeholder-measure' aria-hidden='true'>
        {visibleText}
      </span>
      <input
        ref={inputRef}
        value={attrs.value}
        placeholder={attrs.placeholder}
        aria-label={attrs.placeholder}
        onChange={event => props.updateAttributes({ value: event.currentTarget.value })}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            options.onSend?.();
            return;
          }
          if (event.key === 'Backspace' && attrs.value.length === 0) {
            event.preventDefault();
            props.deleteNode();
            props.editor.commands.focus();
            return;
          }
          if (event.key === 'ArrowLeft' && event.currentTarget.selectionStart === 0) {
            event.preventDefault();
            moveSelectionOutside('before');
            return;
          }
          if (
            event.key === 'ArrowRight' &&
            event.currentTarget.selectionStart === attrs.value.length
          ) {
            event.preventDefault();
            moveSelectionOutside('after');
          }
        }}
      />
    </NodeViewWrapper>
  );
};

export const InlinePlaceholderExtension = Node.create<InlinePlaceholderOptions>({
  name: 'inlinePlaceholder',
  priority: 200,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,

  addOptions() {
    return {
      onSend: undefined,
    };
  },

  addAttributes() {
    return {
      placeholder: {
        default: '',
        parseHTML: element => element.getAttribute('data-placeholder') ?? '',
      },
      value: {
        default: '',
        parseHTML: element => element.getAttribute('data-value') ?? '',
      },
      autoFocus: {
        default: false,
        rendered: false,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-inline-placeholder]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = node.attrs as InlinePlaceholderAttrs;
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-inline-placeholder': '',
        'data-placeholder': attrs.placeholder,
        'data-value': attrs.value,
      }),
      attrs.value,
    ];
  },

  renderText({ node }) {
    return (node.attrs as InlinePlaceholderAttrs).value;
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlinePlaceholderView);
  },

  addKeyboardShortcuts() {
    const focusInput = (position: number, caret: 'start' | 'end') => {
      const nodeDom = this.editor.view.nodeDOM(position);
      if (!(nodeDom instanceof HTMLElement)) return false;
      const input = nodeDom.matches('input') ? nodeDom : nodeDom.querySelector('input');
      if (!(input instanceof HTMLInputElement)) return false;

      input.focus();
      const caretPosition = caret === 'start' ? 0 : input.value.length;
      input.setSelectionRange(caretPosition, caretPosition);
      return true;
    };

    return {
      ArrowRight: () => {
        const { selection } = this.editor.state;
        if (!selection.empty || selection.$from.nodeAfter?.type.name !== this.name) {
          return false;
        }
        return focusInput(selection.$from.pos, 'start');
      },
      ArrowLeft: () => {
        const { selection } = this.editor.state;
        const nodeBefore = selection.$from.nodeBefore;
        if (!selection.empty || nodeBefore?.type.name !== this.name) {
          return false;
        }
        return focusInput(selection.$from.pos - nodeBefore.nodeSize, 'end');
      },
    };
  },
});
