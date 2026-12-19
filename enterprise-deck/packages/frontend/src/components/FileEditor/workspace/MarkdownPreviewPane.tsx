/**
 * MarkdownPreviewPane - Renders markdown preview in the workspace editor.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Editor } from '@monaco-editor/react';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import React, { useEffect, useMemo } from 'react';
import { ThemeStore } from '../../../models/theme';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { MarkdownPreviewInput } from '../../../services/editor/MarkdownPreviewInput';
import { MarkdownPreviewTab } from '../../FileEditor/MarkdownPreviewTab';
import { FileBreadcrumb } from './FileBreadcrumb';
import { useWorkspaceEditor } from './useWorkspaceEditor';

export interface MarkdownPreviewPaneProps {
  input: MarkdownPreviewInput | FileEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
  mode: 'preview' | 'source';
}

export const MarkdownPreviewPane: React.FC<MarkdownPreviewPaneProps> = observer(({ input, mode }) => {
  useLingui();
  const model = input.model;
  const { editorService } = useWorkspaceEditor();
  const themeStore = useService(ThemeStore);
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());

  useEffect(() => {
    if (input instanceof FileEditorInput) {
      void input.resolve();
      return () => input.releaseResources();
    }

    if (!input.model) {
      void input.resolve();
    }
  }, [input]);

  const markdown =
    input instanceof MarkdownPreviewInput
      ? (input.model?.markdown ?? '')
      : (input.model?.content ?? '');

  const tabProps = useMemo(() => {
    return {
      tab: {
        type: 'markdown-preview' as const,
        id: input.id,
        filePath: input.filePath,
        fileName: input.getName(),
        title: input.getName(),
        markdown,
        isDirty: false as const,
      },
      editorService,
    };
  }, [input, markdown, editorService]);

  const breadcrumbPath = input.filePath ?? input.getDescription?.(2);

  if (!model) {
    return (
      <div className='flex h-full flex-col overflow-hidden'>
        {breadcrumbPath ? <FileBreadcrumb filePath={breadcrumbPath} /> : null}
        <div className='flex flex-1 items-center justify-center text-default-500'>
          <div className='text-xs'>{t`Loading markdown preview…`}</div>
        </div>
      </div>
    );
  }

  return (
    <div className='flex h-full flex-col overflow-hidden'>
      {breadcrumbPath ? <FileBreadcrumb filePath={breadcrumbPath} /> : null}
      <div className='flex-1 overflow-hidden'>
        {mode === 'source' && input instanceof MarkdownPreviewInput ? (
          <Editor
            height='100%'
            language='markdown'
            options={{
              readOnly: true,
              minimap: { enabled: false },
              lineNumbers: 'on',
              folding: true,
              wordWrap: 'on',
              scrollBeyondLastLine: false,
              padding: { top: 12 },
            }}
            path={`inmemory://markdown-source/${input.id}/${input.getName()}`}
            theme={themeName}
            value={markdown}
          />
        ) : (
          <MarkdownPreviewTab
            {...tabProps}
            context={{ projectId: input.projectId, workingDir: input.workingDir }}
          />
        )}
      </div>
    </div>
  );
});
