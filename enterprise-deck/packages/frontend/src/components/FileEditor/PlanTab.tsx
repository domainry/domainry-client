import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Link } from '@tiptap/extension-link';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import type { Editor } from '@tiptap/react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import type { PlanTab as PlanTabType } from '@verdent/shared';
import { Check, Copy, Download, Edit3, Eye } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Markdown } from 'tiptap-markdown';
import { appController } from '../../models/AppController';
import type { EditorTabModel } from '../../models/EditorTabModel';
import type { SessionModel } from '../../models/SessionModel';
import { ipcService } from '../../services/IPCService';
import type { TabComponentProps } from './registry/types';
import './tiptap.css';

type PlanTabProps = TabComponentProps<PlanTabType>;

// Helper to safely get markdown content from tiptap editor
function getEditorMarkdown(editor: Editor | null, fallback: string): string {
  if (!editor) return fallback;
  const storage = editor.storage as { markdown?: { getMarkdown?: () => string } };
  return storage.markdown?.getMarkdown?.() ?? fallback;
}

// Helper to find session and editorTabModel by sessionId
function findSessionContext(sessionId: string): {
  session: SessionModel;
  editorTabModel: EditorTabModel;
} | null {
  for (const project of appController.projects) {
    for (const workspace of project.workspaces) {
      const session = workspace.sessions.find(s => s.id === sessionId);
      if (session) {
        return {
          session,
          editorTabModel: workspace.layout.editorTabModel,
        };
      }
    }
  }
  return null;
}

export const PlanTab = observer(({ tab, context }: PlanTabProps) => {
  useLingui();
  const [isCopySuccess, setIsCopySuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: {
            levels: [1, 2, 3, 4, 5, 6],
          },
          link: false,
        }),
        Link.configure({
          openOnClick: false,
          HTMLAttributes: {
            class: 'underline cursor-pointer',
          },
        }),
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
      content: tab.markdown,
      editable: tab.editable,
      editorProps: {
        attributes: {
          spellcheck: 'false',
          class: ['tiptap prose prose-sm max-w-none p-6 min-h-full'].join(' '),
        },
      },
      onUpdate: ({ editor: ed }) => {
        if (tab.editable) {
          // Content updated - could be used for dirty tracking if needed
          const _markdown = getEditorMarkdown(ed, tab.markdown);
          void _markdown;
        }
      },
    },
    [tab.id, tab.editable],
  );

  useEffect(() => {
    if (editor) {
      editor.commands.setContent(tab.markdown);
    }
  }, [editor, tab.markdown]);

  const handleCopy = useCallback(async () => {
    try {
      const content = getEditorMarkdown(editor, tab.markdown);
      await navigator.clipboard.writeText(content);
      setIsCopySuccess(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setIsCopySuccess(false), 1500);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  }, [editor, tab.markdown]);

  const handleDownload = useCallback(async () => {
    const content = getEditorMarkdown(editor, tab.markdown);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `plan-${timestamp}.md`;
    const dirPath = '.verdent/plans';
    const filePath = `${dirPath}/${fileName}`;

    try {
      // Ensure directory exists
      await ipcService.file.createDirectory(context.projectId, dirPath);
      // Write file
      await ipcService.file.writeFile(context.projectId, filePath, content);
    } catch (error) {
      console.error('Failed to save plan:', error);
    }
  }, [editor, tab.markdown, context.projectId]);

  const handleRun = useCallback(async () => {
    if (isSubmitting) return;

    const sessionContext = findSessionContext(tab.sessionId);
    if (!sessionContext) {
      console.error('Session not found:', tab.sessionId);
      return;
    }

    const { session, editorTabModel } = sessionContext;

    setIsSubmitting(true);
    try {
      // FIXME 废弃文件
      await session.approvePlan(tab.toolReqId, undefined);
      editorTabModel.closeTab(tab.id, true);
    } catch (error) {
      console.error('Failed to run plan:', error);
    } finally {
      setIsSubmitting(false);
    }
  }, [tab, isSubmitting]);

  return (
    <div className='plan-tab-wrapper markdown-preview-wrapper flex flex-col h-full dark:bg-[#1e1e1e]'>
      {/* Header / Toolbar */}
      <div className='plan-tab-header flex items-center justify-between px-3 py-2 border-b border-clear-100'>
        <div className='flex items-center gap-2'>
          <span className='text-sm font-semibold text-clear-800 truncate max-w-[300px]'>
            {tab.title}
          </span>
          {tab.editable ? (
            <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-clear-100 text-clear-700'>
              <Edit3 size={10} />
              <Trans>Edit mode</Trans>
            </span>
          ) : (
            <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-clear-100 text-clear-500'>
              <Eye size={10} />
              <Trans>View only</Trans>
            </span>
          )}
        </div>
        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={handleDownload}
            className='w-7 h-7 flex items-center justify-center rounded hover:bg-clear-100 text-clear-500 hover:text-clear-800 transition-colors'
            aria-label={t`Download`}
          >
            <Download size={16} />
          </button>
          <button
            type='button'
            onClick={handleCopy}
            className='w-7 h-7 flex items-center justify-center rounded hover:bg-clear-100 text-clear-500 hover:text-clear-800 transition-colors'
            aria-label={t`Copy`}
          >
            {isCopySuccess ? <Check size={16} className='text-success-500' /> : <Copy size={16} />}
          </button>
          {tab.editable && (
            <button
              type='button'
              onClick={handleRun}
              disabled={isSubmitting}
              className='px-3 py-1 rounded text-sm font-semibold bg-clear-800 text-clear-reverse-800 hover:bg-clear-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors'
            >
              {isSubmitting ? <Trans>Running…</Trans> : <Trans>Build</Trans>}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className='flex-1 overflow-auto'>
        <EditorContent editor={editor} className='h-full' />
      </div>
    </div>
  );
});
