import { Trans } from '@lingui/react/macro';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Editor } from '@monaco-editor/react';
import type { FileEditorTab } from '@verdent/shared';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import type * as monaco from 'monaco-editor';
import { useCallback, useRef } from 'react';
import { toastController } from '@/components/Toast';
import { appController } from '../../../../models/AppController';
import { normalizeEditorSettings } from '../../../SettingsPage/SettingsDefaults';
import { ThemeStore } from '../../../../models/theme';
import { ipcService } from '../../../../services/IPCService';
import { confirmDialog } from '../../../../utils/dialog';
import { joinPathSegments } from '../../../../utils/filePath';
import type { TabComponentProps, TabDescriptor } from '../types';
import {
  getFileNameFromPath,
  getLanguageFromExtension,
  getMonacoOptions,
  isValidPosition,
} from '../utils';

interface FileTabParams {
  path: string;
  content?: string;
  lineNumber?: number;
}

const FileEditorComponent = observer(({ tab, context }: TabComponentProps<FileEditorTab>) => {
  useLingui();
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const preferences = normalizeEditorSettings(appController.settings?.editor);
  const themeStore = useService(ThemeStore);
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());

  const handleEditorMount = useCallback(
    (editor: monaco.editor.IStandaloneCodeEditor) => {
      editorRef.current = editor;

      // Restore tab-specific editor state
      if (isValidPosition(tab.position)) {
        editor.setPosition(tab.position);
        editor.revealPositionInCenter(tab.position);
      }

      if (tab.viewState) {
        editor.restoreViewState(tab.viewState as monaco.editor.ICodeEditorViewState);
      }

      // Notify parent about editor mount (for global editor management)
      context.onMonacoMount?.(editor);
    },
    [tab.position, tab.viewState, context],
  );

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      const content = value ?? '';
      const project = appController.activeProject;
      if (!project) return;

      const layout = project.activeSessionLayout;
      if (!layout) return;

      layout.editorTabModel.updateTabContent(tab.id, content);
    },
    [tab.id],
  );

  // Use Monaco options from context if provided, otherwise use default
  const monacoOptions = context.monacoOptions ?? getMonacoOptions(preferences, tab.isUnavailable);

  return (
    <Editor
      height='100%'
      path={tab.filePath}
      defaultLanguage={getLanguageFromExtension(tab.filePath)}
      defaultValue={tab.content}
      theme={themeName}
      options={monacoOptions}
      onMount={handleEditorMount}
      onChange={handleEditorChange}
      loading={
        <div className='flex items-center justify-center h-full'>
          <div className='text-default-400'>{t`Loading editor…`}</div>
        </div>
      }
    />
  );
});

export const fileTabDescriptor: TabDescriptor<FileEditorTab, FileTabParams> = {
  type: 'file',

  getId: params => params.path,

  create: async (params, ctx) => {
    if (!params.path || typeof params.path !== 'string') {
      throw new Error(t`Invalid file path parameter`);
    }

    let content = params.content;

    // Load content from file system if not provided
    if (content === undefined && ctx.projectId) {
      const effectiveProjectPath = ctx.workingDir;

      try {
        const fullPath = joinPathSegments(effectiveProjectPath, params.path);
        content = await (ctx.transport ?? ipcService).file.readFile(ctx.projectId, fullPath);
      } catch (error) {
        console.error('Failed to load file:', error);
        content = '';
      }
    } else if (content === undefined) {
      content = '';
    }

    return {
      type: 'file',
      id: params.path,
      filePath: params.path,
      fileName: getFileNameFromPath(params.path),
      content,
      originalContent: content,
      isDirty: false,
      position: params.lineNumber ? { lineNumber: params.lineNumber, column: 1 } : undefined,
    };
  },

  Component: FileEditorComponent,

  save: async (tab, ctx) => {
    if (!ctx.projectId) {
      throw new Error(t`No active project`);
    }

    try {
      const fullPath = joinPathSegments(ctx.workingDir, tab.filePath);
      await (ctx.transport ?? ipcService).file.writeFile(ctx.projectId, fullPath, tab.content);

      toastController.success({
        title: t`File saved`,
        description: tab.fileName,
      });
    } catch (error) {
      toastController.error({
        title: t`Failed to save file`,
        description: String(error),
      });
      throw error;
    }
  },

  beforeClose: async tab => {
    if (tab.isDirty) {
      const confirmed = await confirmDialog(
        t`"${tab.fileName}" has unsaved changes. Close anyway?`,
      );
      return confirmed;
    }
    return true;
  },

  capabilities: {
    showFileIcon: true,
    showWarningIcon: tab => {
      if (tab.type !== 'file') return false;
      return !!(tab as FileEditorTab).isUnavailable;
    },
  },
};
