/**
 * FileConflictEditorPane - 带 Git 合并冲突的文件编辑器
 *
 * 扩展标准文件编辑器，增加冲突解决功能：
 * - 高亮冲突区域（current/incoming）
 * - 为每个冲突显示操作按钮
 * - 提供冲突间导航
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Editor } from '@monaco-editor/react';
import { useService } from '@verdent/service-store-sdk';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ConflictArrowDownIcon,
  ConflictArrowRightIcon,
  GitGenerateIcon,
  WarnNoodelIcon,
} from '../../../generated/icons';

import { useGPU } from '@/contexts/gpu';
import { Tooltip } from '@verdent/design';
import { appController } from '../../../models/AppController';
import { normalizeEditorSettings } from '../../SettingsPage/SettingsDefaults';
import { ThemeStore } from '../../../models/theme';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { FileEditorInput } from '../../../services/editor/FileEditorInput';
import type { TextEditorModel } from '../../../services/editor/TextEditorModel';
import { ConflictMarkerService } from '../../../services/editor/conflict';
import { MonacoThemeService } from '../../../services/theme';
import { getLanguageFromFilePath } from '../../../utils/fileLanguage';
import { isMac } from '../../../utils/platform';
import { useAddToChat } from '../../AddToChat/useAddToChat';
import { useMonacoVisibilityFix } from '../hooks';
import { isValidPosition } from '../registry/utils';
import { EditorToolbarContext } from './EditorToolbarContext';
import { FileBreadcrumb } from './FileBreadcrumb';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';
import './conflict.css';

export interface FileConflictEditorPaneProps {
  input: FileEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

export const FileConflictEditorPane = observer((props: FileConflictEditorPaneProps) => {
  useLingui();
  const { input, tabState, editorGroup } = props;

  const { editorGroupStore: store, editorService } = useWorkspaceEditor();
  const addToChatService = useAddToChat();
  const editorInstanceRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const conflictServiceRef = useRef<ConflictMarkerService | null>(null);
  const { shouldUseBackdropFilter } = useGPU();
  const preferences = normalizeEditorSettings(appController.settings?.editor);
  const themeService = useService(MonacoThemeService);
  const themeStore = useService(ThemeStore);
  const toolbarContext = useContext(EditorToolbarContext);

  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [currentConflictIndex, setCurrentConflictIndex] = useState(1);

  useMonacoVisibilityFix(editorInstanceRef);

  const themeName = themeStore.useStore(() => themeStore.currentThemeName());
  const isLoading = store.useStore(s => s.loadingEditors.get(input.id) ?? false);
  const error = store.useStore(s => s.editorErrors.get(input.id) ?? null);

  useEffect(() => {
    let mounted = true;

    const loadModel = async () => {
      const existingModel = input.model;
      const state = store.getState();
      const shouldShowLoading = !existingModel || existingModel.isDisposed;

      if (shouldShowLoading) {
        state.setEditorLoading(input.id, true);
      }
      state.setEditorError(input.id, null);

      try {
        await input.resolve();
      } finally {
        if (mounted && shouldShowLoading) {
          state.setEditorLoading(input.id, false);
        }
      }
    };

    void loadModel().catch(err => {
      if (mounted) {
        console.error('Failed to load file:', input.filePath, err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load file';
        store.getState().setEditorError(input.id, errorMessage);
      }
    });

    return () => {
      mounted = false;
      editorInstanceRef.current = null;
      store.getState().setEditorLoading(input.id, false);
      conflictServiceRef.current?.dispose();
      conflictServiceRef.current = null;
    };
  }, [input, store]);

  const model = input.model as TextEditorModel | null;
  const language = useMemo(() => getLanguageFromFilePath(input.filePath), [input.filePath]);

  const handleBeforeMount = (_: typeof import('monaco-editor')) => {
    themeService.applyTheme();
  };

  const handleEditorDidMount = (editor: monaco.editor.IStandaloneCodeEditor) => {
    editorInstanceRef.current = editor;

    if (!model) return;

    // 创建并初始化冲突服务（包含所有业务逻辑）
    conflictServiceRef.current = new ConflictMarkerService(editor);
    conflictServiceRef.current.initialize({
      filePath: input.filePath,
      model,
      editorService,
    });

    // 注册索引变化回调
    conflictServiceRef.current.onIndexChange((index, total) => {
      setCurrentConflictIndex(index);
      setUnresolvedCount(total);
    });

    // 初始化冲突数量
    const initialCount = conflictServiceRef.current.getUnresolvedCount();
    setUnresolvedCount(initialCount);
    if (initialCount > 0) {
      setCurrentConflictIndex(1);
    }

    // 注册快捷键：Alt+↑ 上一个冲突，Alt+↓ 下一个冲突
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.UpArrow, () => {
      conflictServiceRef.current?.goToPreviousConflict();
    });
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.DownArrow, () => {
      conflictServiceRef.current?.goToNextConflict();
    });

    // Ctrl+Z 撤销
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyZ, () => {
      editor.trigger('keyboard', 'undo', null);
    });

    // 恢复编辑器状态
    if (tabState.viewState) {
      editor.restoreViewState(tabState.viewState);
    } else if (isValidPosition(tabState.position)) {
      editor.setPosition(tabState.position);
    } else {
      // 首次打开（无保存的视图状态），自动跳转到第一个冲突
      conflictServiceRef.current?.revealFirstConflict();
    }

    // 保存编辑器状态变化
    editor.onDidChangeCursorPosition(() => {
      const position = editor.getPosition();
      if (position) {
        editorGroup.updatePosition(input, position);
      }
    });

    editor.onDidScrollChange(() => {
      const viewState = editor.saveViewState();
      if (viewState) {
        editorGroup.updateViewState(input, viewState);
      }
    });
  };

  const handleAIMerge = () => {
    if (unresolvedCount === 0) return;
    addToChatService.insertAIMergeMessage({
      filePath: input.filePath,
      conflictCount: unresolvedCount,
    });
  };

  if (isLoading) {
    return (
      <div className='flex items-center justify-center h-full text-default-500'>
        <div className='text-xs'>{t`Loading file…`}</div>
      </div>
    );
  }

  if (error || !model) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>
        <div className='text-center'>
          <div className='text-sm font-medium mb-2'>{t`Failed to load file`}</div>
          <div className='text-xs'>{error || t`Something went wrong`}</div>
        </div>
      </div>
    );
  }

  return (
    <div className='flex h-full flex-col overflow-hidden bg-white dark:bg-transparent'>
      <FileBreadcrumb filePath={input.filePath} />

      {unresolvedCount > 0 && (
        <div
          className={`flex items-center justify-between gap-3 h-[28px] pr-[4px] pl-[11px] mx-4 mt-[7px] mb-0 shrink-0 overflow-hidden rounded-md bg-[rgba(0,0,0,0.06)] dark:bg-[rgba(255,255,255,0.04)] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.04)] ${shouldUseBackdropFilter ? 'backdrop-blur-[15px]' : ''}`}
        >
          <Tooltip content={t`Unresolved merge conflicts`} placement='bottom' closeDelay={0}>
            <div className='flex items-center gap-2 min-w-0 flex-1'>
              <div className='flex items-center justify-center size-4 flex-shrink-0'>
                <WarnNoodelIcon size={16} className='text-[#F79E42]' />
              </div>
              <span className='text-xs text-[rgba(0,0,0,0.85)] dark:text-clear-800 font-normal truncate'>
                <Trans>Unresolved merge conflicts</Trans>
              </span>
            </div>
          </Tooltip>

          <div className='flex items-center gap-3 flex-shrink-0 h-[18px]'>
            <div className='flex items-center gap-1'>
              <span className='text-xs text-[rgba(0,0,0,0.85)] dark:text-clear-800 tabular-nums'>
                <Trans>Conflict {currentConflictIndex}/</Trans>
                <span className='text-[rgba(0,0,0,0.45)] dark:text-clear-600'>
                  {unresolvedCount}
                </span>
              </span>
              <div className='flex items-center gap-0.5 ml-1'>
                <Tooltip
                  content={t`Previous Conflict (${isMac() ? '⌥' : 'Alt'}+↑)`}
                  placement='top'
                  closeDelay={0}
                >
                  <button
                    onClick={() => conflictServiceRef.current?.goToPreviousConflict()}
                    className='p-0.5 rounded-[3px] hover:bg-[rgba(0,0,0,0.06)] dark:hover:bg-clear-100 text-[rgba(0,0,0,0.85)] dark:text-clear-700 transition-colors'
                  >
                    <ConflictArrowDownIcon size={12} className='rotate-180' />
                  </button>
                </Tooltip>
                <Tooltip
                  content={t`Next Conflict (${isMac() ? '⌥' : 'Alt'}+↓)`}
                  placement='top'
                  closeDelay={0}
                >
                  <button
                    onClick={() => conflictServiceRef.current?.goToNextConflict()}
                    className='p-0.5 rounded-[3px] hover:bg-[rgba(0,0,0,0.06)] dark:hover:bg-clear-100 text-[rgba(0,0,0,0.85)] dark:text-clear-700 transition-colors'
                  >
                    <ConflictArrowDownIcon size={12} />
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className='w-px h-3 bg-[rgba(0,0,0,0.1)] dark:bg-clear-200' />

            <button
              onClick={handleAIMerge}
              className='flex items-center gap-1.5 px-1.5 py-0 rounded-[3px] text-[12px] font-semibold leading-[18px] text-[rgba(0,0,0,0.65)] dark:text-[rgba(255,255,255,0.65)] hover:text-[rgba(0,0,0,0.85)] dark:hover:text-[rgba(255,255,255,0.85)] hover:bg-[rgba(0,0,0,0.06)] dark:hover:bg-clear-100 transition-colors'
            >
              <GitGenerateIcon size={14} />
              <span>
                <Trans>Resolve with AI</Trans>
              </span>
              <ConflictArrowRightIcon size={12} />
            </button>
          </div>
        </div>
      )}

      <div className='flex-1 overflow-hidden relative'>
        <Editor
          height='100%'
          language={language}
          defaultValue={model.content}
          beforeMount={handleBeforeMount}
          onMount={handleEditorDidMount}
          theme={themeName}
          options={{
            fontSize: preferences.fontSize,
            cursorStyle: preferences.cursorStyle,
            tabSize: preferences.tabSize,
            wordWrap: preferences.wordWrap ? 'on' : 'off',
            minimap: { enabled: false },
            lineNumbers: preferences.showLineNumbers ? 'on' : 'off',
            renderWhitespace: preferences.renderWhitespace,
            smoothScrolling: preferences.smoothScrolling,
            mouseWheelZoom: preferences.mouseWheelZoom,
            cursorBlinking: preferences.cursorBlinking,
            folding: preferences.folding,
            renderLineHighlight: preferences.renderLineHighlight,
            bracketPairColorization: { enabled: preferences.bracketPairColorization },
            stickyScroll: { enabled: preferences.stickyScroll },
            readOnly: false,
            roundedSelection: false,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12 },
            fixedOverflowWidgets: true,
            insertSpaces: true,
            formatOnPaste: preferences.formatOnPaste,
            formatOnType: preferences.formatOnType,
            glyphMargin: true,
            guides: {
              indentation: preferences.highlightActiveIndentGuide,
              highlightActiveIndentation: preferences.highlightActiveIndentGuide,
            },
            unicodeHighlight: {
              ambiguousCharacters: false,
            },
          }}
        />
      </div>
    </div>
  );
});
