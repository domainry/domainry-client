import { Extension } from '@tiptap/core';
import './types/editor';

export interface KeyboardShortcutOptions {
  onSend: () => void;
  onSteer?: () => void;
  enterMode: 'send' | 'newline';
  onHistoryPrev?: () => void;
  onHistoryNext?: () => void;
  isHistoryNavigating?: () => boolean;
  removeLastImageAttachment?: () => boolean;
  restoreLastRemovedImageAttachment?: () => boolean;
}

export const KeyboardShortcutExtension = Extension.create<KeyboardShortcutOptions>({
  name: 'keyboardShortcut',
  priority: 100,

  addOptions() {
    return {
      onSend: () => {},
      enterMode: 'send',
    };
  },

  addKeyboardShortcuts() {
    return {
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        if (
          selection.empty &&
          selection.from === 1 &&
          this.options.removeLastImageAttachment?.()
        ) {
          return true;
        }
        return false;
      },
      'Mod-z': ({ editor }) => {
        const { selection } = editor.state;
        if (!editor.isEmpty || !selection.empty || selection.from !== 1) {
          return false;
        }
        return this.options.restoreLastRemovedImageAttachment?.() ?? false;
      },
      Enter: ({ editor }) => {
        if (this.options.enterMode === 'send') {
          this.options.onSend();
        } else {
          editor.chain().focus().splitBlock().run();
        }
        return true;
      },
      'Shift-Enter': ({ editor }) => {
        editor.chain().focus().splitBlock().run();
        return true;
      },
      'Mod-Shift-Enter': () => {
        if (!this.options.onSteer) return false;
        this.options.onSteer();
        return true;
      },
      ArrowUp: ({ editor }) => {
        const isEmpty = editor.getText() === '';
        const isNavigating = this.options.isHistoryNavigating?.() ?? false;

        if (isEmpty && this.options.onHistoryPrev) {
          this.options.onHistoryPrev();
          return true;
        }

        if (isNavigating && this.options.onHistoryPrev) {
          const { $from } = editor.state.selection;
          if ($from.pos === 1) {
            this.options.onHistoryPrev();
            return true;
          }
        }

        return false;
      },
      ArrowDown: ({ editor }) => {
        const isEmpty = editor.getText() === '';
        const isNavigating = this.options.isHistoryNavigating?.() ?? false;

        if (isEmpty && this.options.onHistoryNext) {
          this.options.onHistoryNext();
          return true;
        }

        if (isNavigating && this.options.onHistoryNext) {
          const { $from } = editor.state.selection;
          if ($from.pos === editor.state.doc.content.size - 1) {
            this.options.onHistoryNext();
            return true;
          }
        }

        return false;
      },
    };
  },
});
