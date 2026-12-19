import { Link } from '@tiptap/extension-link';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import type { MarkdownPreviewTab as MarkdownPreviewTabType } from '@verdent/shared';
import { common, createLowlight } from 'lowlight';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { Markdown } from 'tiptap-markdown';
import { resolvePath } from '../../platform/common/path';
import type { EditorService } from '../../services/editor';
import { MarkdownPreviewCodeBlock } from './MarkdownPreviewCodeBlock';
import type { TabComponentProps } from './registry/types';
import './tiptap.css';

// Create lowlight instance with common languages
const lowlight = createLowlight(common);

interface MarkdownPreviewTabProps extends TabComponentProps<MarkdownPreviewTabType> {
  editorService?: EditorService;
}

function isExternalLink(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href);
}

function decodeAnchorFragment(href: string): string {
  const fragment = href.slice(1);
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

function createHeadingSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

function scrollToHeading(view: EditorView, href: string) {
  const targetSlug = decodeAnchorFragment(href);
  const slugCounts = new Map<string, number>();
  let targetPosition: number | undefined;

  view.state.doc.descendants((node, position) => {
    if (node.type.name !== 'heading') {
      return;
    }

    const baseSlug = createHeadingSlug(node.textContent);
    const duplicateIndex = slugCounts.get(baseSlug) ?? 0;
    slugCounts.set(baseSlug, duplicateIndex + 1);
    const slug = duplicateIndex === 0 ? baseSlug : `${baseSlug}-${duplicateIndex}`;

    if (slug === targetSlug) {
      targetPosition = position;
      return false;
    }
  });

  if (targetPosition === undefined) {
    return;
  }

  const domNode = view.nodeDOM(targetPosition);
  const element = domNode instanceof HTMLElement ? domNode : domNode?.parentElement;
  element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Strip YAML frontmatter from markdown content.
 * SKILL.md files (per https://agentskills.io/specification) use YAML frontmatter
 * for metadata (name, description, etc.). This metadata should not be rendered
 * in preview, consistent with VSCode's markdown preview behavior.
 */
function stripYamlFrontmatter(markdown: string): string {
  const frontmatterRegex = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;
  return markdown.replace(frontmatterRegex, '');
}

function createCustomLink(workingDir: string, editorService?: EditorService) {
  return Link.extend({
    addProseMirrorPlugins() {
      const plugins = this.parent?.() || [];

      if (!editorService) {
        return plugins;
      }

      const clickHandler = new Plugin({
        key: new PluginKey('markdownLinkClickHandler'),
        props: {
          handleClick(view, pos, event) {
            const target = event.target as HTMLElement;
            const link = target.closest('a');

            if (!link) {
              return false;
            }

            const href = link.getAttribute('href');
            if (!href || isExternalLink(href)) {
              return false;
            }

            event.preventDefault();

            if (href.startsWith('#')) {
              scrollToHeading(view, href);
              return true;
            }

            const resolvedPath = resolvePath(workingDir, href);
            void editorService.openFile(resolvedPath, 'default');

            return true;
          },
        },
      });

      return [...plugins, clickHandler];
    },
  }).configure({
    openOnClick: !editorService,
    HTMLAttributes: {
      class: 'underline cursor-pointer',
    },
  });
}

export const MarkdownPreviewTab = observer(
  ({ tab, context, editorService }: MarkdownPreviewTabProps) => {
    const workingDir = context.workingDir;

    const customLink = useMemo(
      () => createCustomLink(workingDir, editorService),
      [workingDir, editorService],
    );

    const editor = useEditor(
      {
        extensions: [
          StarterKit.configure({
            heading: {
              levels: [1, 2, 3, 4, 5, 6],
            },
            // A custom Link extension below owns relative-file navigation.
            link: false,
            // Disable default codeBlock, we use MarkdownPreviewCodeBlock (lowlight + mermaid) instead
            codeBlock: false,
          }),
          MarkdownPreviewCodeBlock.configure({
            lowlight,
          }),
          customLink,
          Markdown,
          Table.configure({
            resizable: true,
          }),
          TableRow,
          TableCell.extend({
            addAttributes() {
              return {
                ...this.parent?.(),
                textAlign: {
                  default: null,
                  parseHTML: element =>
                    element.getAttribute('data-text-align') || element.style.textAlign || null,
                  renderHTML: attributes => {
                    if (!attributes.textAlign) {
                      return {};
                    }
                    return {
                      'data-text-align': attributes.textAlign,
                      style: `text-align: ${attributes.textAlign}`,
                    };
                  },
                },
              };
            },
          }),
          TableHeader.extend({
            addAttributes() {
              return {
                ...this.parent?.(),
                textAlign: {
                  default: null,
                  parseHTML: element =>
                    element.getAttribute('data-text-align') || element.style.textAlign || null,
                  renderHTML: attributes => {
                    if (!attributes.textAlign) {
                      return {};
                    }
                    return {
                      'data-text-align': attributes.textAlign,
                      style: `text-align: ${attributes.textAlign}`,
                    };
                  },
                },
              };
            },
          }),
          TaskList,
          TaskItem.configure({
            nested: true,
          }),
        ],
        content: stripYamlFrontmatter(tab.markdown),
        editable: false,
        editorProps: {
          attributes: {
            spellcheck: 'false',
            class: ['tiptap prose prose-sm max-w-none p-6 min-h-full'].join(' '),
          },
        },
      },
      [tab.id, customLink],
    );

    useEffect(() => {
      if (editor) {
        editor.commands.setContent(stripYamlFrontmatter(tab.markdown));
      }
    }, [editor, tab.markdown]);

    return (
      <div className='markdown-preview-wrapper flex flex-col h-full'>
        <div className='flex-1 overflow-auto'>
          <EditorContent editor={editor} className='h-full' />
        </div>
      </div>
    );
  },
);
