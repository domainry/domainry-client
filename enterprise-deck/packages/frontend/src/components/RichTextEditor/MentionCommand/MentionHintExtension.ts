import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const mentionHintPluginKey = new PluginKey('mentionHint');

export const MentionHintExtension = Extension.create<
  Record<string, never>,
  { hint: string | null }
>({
  name: 'mentionHint',

  addStorage() {
    return {
      hint: null,
    };
  },

  addCommands() {
    return {
      setMentionHint:
        (hint: string | null) =>
        ({ editor, tr, dispatch }) => {
          if (dispatch) {
            editor.storage.mentionHint.hint = hint;
            // Force decoration refresh by dispatching a metadata transaction
            tr.setMeta(mentionHintPluginKey, { hint });
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    const extensionStorage = this.storage;

    return [
      new Plugin({
        key: mentionHintPluginKey,

        props: {
          decorations: state => {
            const hint = extensionStorage.hint;
            if (!hint) return DecorationSet.empty;

            const decorations: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name !== 'paragraph') return;

              let hasMention = false;
              let hasTextContent = false;

              node.forEach(child => {
                if (child.type.name === 'mention') {
                  hasMention = true;
                } else if (child.isText && child.text && child.text.trim().length > 0) {
                  hasTextContent = true;
                }
              });

              if (hasMention && !hasTextContent) {
                const deco = Decoration.node(pos, pos + node.nodeSize, {
                  class: 'has-mention-hint',
                  'data-mention-hint': hint,
                });
                decorations.push(deco);
              }
            });

            return DecorationSet.create(state.doc, decorations);
          },
        },

        appendTransaction(_transactions, oldState, newState) {
          if (!extensionStorage.hint) return null;
          if (oldState.doc.eq(newState.doc)) return null;

          // Check if mention still exists and no real text content typed
          let hasMention = false;
          let hasTextContent = false;

          newState.doc.descendants(node => {
            if (node.type.name === 'mention') {
              hasMention = true;
            } else if (node.isText && node.text && node.text.trim().length > 0) {
              hasTextContent = true;
            }
          });

          // Clear hint when mention is deleted or user typed real text
          if (!hasMention || hasTextContent) {
            extensionStorage.hint = null;
          }

          return null;
        },
      }),
    ];
  },
});
