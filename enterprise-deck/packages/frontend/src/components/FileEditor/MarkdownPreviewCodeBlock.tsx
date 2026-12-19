import { mergeAttributes, type NodeViewRendererProps } from '@tiptap/core';
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight';
import { NodeViewWrapper, type ReactNodeViewProps, ReactNodeViewRenderer } from '@tiptap/react';
import { MermaidBlock } from '../MermaidBlock';

const MERMAID_LANGUAGE = 'mermaid';

function isMermaidLanguage(language: unknown): boolean {
  return language === MERMAID_LANGUAGE;
}

const MermaidCodeBlockView = ({ node }: ReactNodeViewProps) => (
  <NodeViewWrapper className='not-prose my-4' contentEditable={false}>
    <MermaidBlock code={node.textContent} />
  </NodeViewWrapper>
);

/**
 * CodeBlockLowlight variant for the read-only markdown preview.
 * ```mermaid fences are rendered as diagrams via the shared MermaidBlock;
 * every other language keeps the default `pre > code` structure so lowlight
 * decorations and existing styles continue to apply.
 */
export const MarkdownPreviewCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    const renderMermaid = ReactNodeViewRenderer(MermaidCodeBlockView, {
      update: ({ newNode, updateProps }) => {
        if (!isMermaidLanguage(newNode.attrs.language)) {
          return false;
        }
        updateProps();
        return true;
      },
    });

    return (props: NodeViewRendererProps) => {
      if (isMermaidLanguage(props.node.attrs.language)) {
        return renderMermaid(props);
      }

      const language: string | null = props.node.attrs.language ?? null;
      const dom = document.createElement('pre');
      const attributes = mergeAttributes(this.options.HTMLAttributes, props.HTMLAttributes);
      for (const [key, value] of Object.entries(attributes)) {
        if (value !== null && value !== undefined) {
          dom.setAttribute(key, String(value));
        }
      }

      const contentDOM = document.createElement('code');
      if (language && this.options.languageClassPrefix) {
        contentDOM.className = `${this.options.languageClassPrefix}${language}`;
      }
      dom.appendChild(contentDOM);

      return {
        dom,
        contentDOM,
        update: updatedNode =>
          updatedNode.type === props.node.type && updatedNode.attrs.language === language,
      };
    };
  },
});
