import { Attribute, Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';

export interface SuggestionElementOptions {
  name: string;
  prefix: string;
  className?: string;
  nodeIdentityAttribute: string;
  /** 节点携带的数据对应的 html 属性值: data-xxx */
  dataAttrs: string[];
  reactElement: React.ComponentType<ReactNodeViewProps<HTMLElement>>;
}

export const createSuggestionElement = (options: SuggestionElementOptions) => {
  return Node.create({
    name: options.name,

    group: 'inline',

    inline: true,

    atom: true,

    selectable: false,

    addAttributes() {
      const attributes: Record<string, Attribute> = {};

      options.dataAttrs.forEach(attr => {
        attributes[attr] = {
          default: null,
          parseHTML: element => element.getAttribute(`data-${attr}`),
          renderHTML: attributes => {
            if (!attributes[attr]) {
              return {};
            }
            return {
              [`data-${attr}`]: attributes[attr],
            };
          },
        };
      });

      return attributes;
    },

    renderText({ node }) {
      return `${options.prefix}${node.attrs.text ?? this.name}`;
    },

    parseHTML() {
      return [
        {
          tag: `span[${options.nodeIdentityAttribute}]`,
        },
      ];
    },

    renderHTML({ node, HTMLAttributes }) {
      const dataAttributes: Record<string, string> = {
        [options.nodeIdentityAttribute]: '',
        'data-verdent-node': '',
      };

      options.dataAttrs.forEach(attr => {
        if (node.attrs[attr]) {
          dataAttributes[`data-${attr}`] = node.attrs[attr];
        }
      });

      return [
        'span',
        mergeAttributes(dataAttributes, HTMLAttributes),
        `${options.prefix}${node.attrs.title}`,
      ];
    },

    addNodeView() {
      return ReactNodeViewRenderer(options.reactElement);
    },

    addKeyboardShortcuts() {
      return {
        'Cmd-Backspace': ({ editor }) => {
          const { state, dispatch } = editor.view;
          const { selection } = state;
          const { $from } = selection;

          // Cmd+Backspace (macOS only) 删除光标前的内容
          // 找到当前段落的范围
          const paragraphStart = $from.start($from.depth);

          // 检查当前段落是否包含 suggestionElement
          const currentParagraph = $from.node($from.depth);
          let hasSuggestionElement = false;

          currentParagraph.descendants(node => {
            if (node.type.name === options.name) {
              hasSuggestionElement = true;
              return false; // 停止遍历
            }
            return true;
          });

          // 如果当前段落包含 suggestionElement，删除光标前的内容
          if (hasSuggestionElement) {
            // 从段落开始到光标位置删除内容
            const deleteStart = paragraphStart;
            const deleteEnd = $from.pos;

            // 只有当光标不在段落开始位置时才删除
            if (deleteEnd > deleteStart) {
              const tr = state.tr.delete(deleteStart, deleteEnd);
              dispatch(tr);
            }
            return true;
          }

          // 如果没有 suggestionElement，允许默认行为
          return false;
        },
      };
    },
  });
};
