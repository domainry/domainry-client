/**
 * DiffEditorPane - Renders a diff editor using Monaco's built-in diff editor
 *
 * Refactored to use service/store pattern like FileExplorer.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DiffEditor } from '@monaco-editor/react';
import { Button } from '@verdent/design';
import { useService } from '@verdent/service-store-sdk';
import { isBinaryExtension } from '@verdent/shared/utils';
import { FileCode2 } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { appController } from '../../../models/AppController';
import { normalizeEditorSettings } from '../../SettingsPage/SettingsDefaults';
import { ThemeStore } from '../../../models/theme';
import { AddToChatWidget } from '../../../services/addToChat';
import type { DiffEditorInput } from '../../../services/editor/DiffEditorInput';
import type { DiffEditorModel } from '../../../services/editor/DiffEditorModel';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { FileEditorInput } from '../../../services/editor/FileEditorInput';
import type { TextEditorModel } from '../../../services/editor/TextEditorModel';
import { SaveConflictResolution } from '../../../services/editor/TextEditorModel';
import { MonacoThemeService } from '../../../services/theme';
import { getLanguageFromFilePath } from '../../../utils/fileLanguage';
import { useAddToChat } from '../../AddToChat';
import { appViewModel } from '../../AppViewModel';
import { useMonacoVisibilityFix } from '../hooks';
import { normalizeLineNumber } from '../registry/utils';
import { DiffEditorToolbar, type DiffViewMode } from './DiffEditorToolbar';
import { SaveConflictModal } from './SaveConflictModal';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

export interface DiffEditorPaneProps {
  input: DiffEditorInput;
  tabState?: IEditorTabState;
  editorGroup?: EditorGroup;
}

export const DiffEditorPane = observer((props: DiffEditorPaneProps) => {
  useLingui();
  const { input, tabState, editorGroup } = props;

  const { editorGroupStore: store, editorGroupService, editorService } = useWorkspaceEditor();
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const modifiedChangeDisposableRef = useRef<monaco.IDisposable | null>(null);
  const addToChatWidgetRef = useRef<AddToChatWidget | null>(null);
  const preferences = normalizeEditorSettings(appController.settings?.editor);
  const themeService = useService(MonacoThemeService);
  const themeStore = useService(ThemeStore);

  const [isResolving, setIsResolving] = useState(false);
  const [viewMode, setViewMode] = useState<DiffViewMode>(
    () => appController.settings?.diff?.viewMode ?? 'side-by-side',
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 修复应用切换到后台再恢复时编辑器显示空白的问题
  useMonacoVisibilityFix(diffEditorRef);

  // 获取 AddToChatService
  const addToChatService = useAddToChat();

  // 使用响应式订阅当前主题名称
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());

  // Subscribe to loading/error states using input.id
  const isLoading = store.useStore(s => s.loadingEditors.get(input.id) ?? false);
  const error = store.useStore(s => s.editorErrors.get(input.id) ?? null);

  // Save conflict context (for Compare diff opened from conflict dialog)
  const conflictContext = input.saveConflictContext;

  // Conflict modal state for modified side (for external modification during editing)
  const [showSaveConflictModal, setShowSaveConflictModal] = useState(false);

  // Get modified input for conflict tracking
  const modifiedInput = input.modified as FileEditorInput | undefined;
  const modifiedInputId = modifiedInput?.id;

  // Subscribe to save conflict state of modified side
  const saveConflict = store.useStore(s =>
    modifiedInputId ? (s.saveConflicts.get(modifiedInputId) ?? null) : null,
  );

  // Handle conflict resolution
  const handleResolveConflict = useCallback(
    async (resolution: SaveConflictResolution) => {
      if (!conflictContext || !editorGroup || isResolving) return;

      setIsResolving(true);
      try {
        const sourceInput = editorService.findInputById(conflictContext.sourceInputId);
        if (!sourceInput) {
          console.error('Source input not found:', conflictContext.sourceInputId);
          return;
        }

        await editorGroupService.resolveSaveConflict(sourceInput, resolution);

        // Close diff tab
        const tabIndex = editorGroup.tabs.findIndex(tab => tab.input.id === input.id);
        if (tabIndex !== -1) {
          editorGroup.closeEditor(tabIndex);
        }

        // Navigate to source file
        await editorService.openFile(conflictContext.filePath);
      } catch (error) {
        console.error('Failed to resolve conflict:', error);
      } finally {
        setIsResolving(false);
      }
    },
    [conflictContext, editorGroup, editorGroupService, editorService, input.id, isResolving],
  );

  // Load diff model on mount
  useEffect(() => {
    let mounted = true;

    const loadModel = async () => {
      try {
        const state = store.getState();
        state.setEditorLoading(input.id, true);
        state.setEditorError(input.id, null);

        await input.resolve();

        if (!mounted) return;
      } catch (err) {
        console.error('Failed to load diff:', err);
        if (mounted) {
          const errorMessage = err instanceof Error ? err.message : t`Failed to load diff`;
          store.getState().setEditorError(input.id, errorMessage);
        }
      } finally {
        if (mounted) {
          store.getState().setEditorLoading(input.id, false);
        }
      }
    };

    void loadModel();

    return () => {
      mounted = false;
    };
  }, [input, store]);

  // Monitor save conflict and sync modal visibility
  useEffect(() => {
    setShowSaveConflictModal(!!saveConflict);
  }, [saveConflict]);

  // Handle save conflict resolution (for external modification during editing)
  const handleResolveSaveConflict = async (resolution: 'overwrite' | 'revert' | 'compare') => {
    if (!modifiedInput) return;

    try {
      await editorGroupService.resolveSaveConflict(
        modifiedInput,
        resolution as SaveConflictResolution,
        'default',
      );
      setShowSaveConflictModal(false);
    } catch (err) {
      // Keep modal open to allow retry
      setShowSaveConflictModal(true);
      appViewModel.showErrorToast(t`Failed to resolve conflict`, err);
    }
  };

  // Get model from input (using MobX observable)
  const model = input.model as DiffEditorModel | null;

  // Handle before mount - 确保主题在 Monaco 加载后注册
  const handleBeforeMount = (_monaco: typeof import('monaco-editor')) => {
    themeService.applyTheme();
  };

  // Handle diff editor mount
  const handleDiffEditorDidMount = (editor: monaco.editor.IStandaloneDiffEditor) => {
    diffEditorRef.current = editor;

    // Configure diff editor
    editor.updateOptions({
      enableSplitViewResizing: true,
      renderIndicators: true,
      originalEditable: false, // Original side is read-only
    });

    // Jump to first diff and center it vertically (VS Code style)
    const jumpToFirstDiff = () => {
      const lineChanges = editor.getLineChanges();
      if (lineChanges && lineChanges.length > 0) {
        const firstChange = lineChanges[0];
        const modifiedEditor = editor.getModifiedEditor();

        const startLine = firstChange.modifiedStartLineNumber || 1;
        const endLine = firstChange.modifiedEndLineNumber || startLine;

        modifiedEditor.setPosition(new monaco.Position(startLine, 1));
        modifiedEditor.revealRangeInCenter(new monaco.Range(startLine, 1, endLine, 1));
      }
    };

    // Wait for diff computation to complete
    const diffComputationDisposable = editor.onDidUpdateDiff(() => {
      jumpToFirstDiff();
      diffComputationDisposable.dispose();
    });

    // Also try immediately in case diff is already computed
    jumpToFirstDiff();

    const modifiedEditor = editor.getModifiedEditor();
    modifiedChangeDisposableRef.current?.dispose();
    modifiedChangeDisposableRef.current = modifiedEditor.onDidChangeModelContent(() => {
      handleModifiedChange(modifiedEditor.getValue());
    });

    // Add to Chat 的核心逻辑（供 widget 和快捷键共用）
    const handleAddToChat = () => {
      const selection = modifiedEditor.getSelection();
      const model = modifiedEditor.getModel();
      if (!model || !selection || selection.isEmpty()) return;

      // 从 input.modified 获取文件路径
      const filePath =
        'filePath' in input.modified && typeof input.modified.filePath === 'string'
          ? input.modified.filePath
          : 'unknown';

      const code = model.getValueInRange(selection);
      addToChatService.sendCodeToChat({
        filePath,
        code,
        startLine: selection.startLineNumber,
        endLine: selection.endLineNumber,
      });

      if (addToChatWidgetRef.current) {
        addToChatWidgetRef.current.hide();
      }
    };

    // Add File to Chat：把整个文件加入到聊天
    const handleAddFileToChat = () => {
      const filePath =
        'filePath' in input.modified && typeof input.modified.filePath === 'string'
          ? input.modified.filePath
          : 'unknown';
      addToChatService.sendCodeToChat({
        filePath,
      });
    };

    // Add to Chat Widget 管理
    addToChatWidgetRef.current = new AddToChatWidget(modifiedEditor, handleAddToChat);
    modifiedEditor.addContentWidget(addToChatWidgetRef.current);

    modifiedEditor.onDidChangeCursorSelection(() => {
      const selection = modifiedEditor.getSelection();

      if (selection && !selection.isEmpty()) {
        addToChatWidgetRef.current!.updatePosition(selection);
      } else {
        addToChatWidgetRef.current!.hide();
      }
    });

    // 添加快捷键：⌘L (Cmd+L on Mac, Ctrl+L on Windows/Linux)
    modifiedEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => {
      handleAddToChat();
    });

    // 添加右键菜单项：Add File to Chat（添加整个文件）
    modifiedEditor.addAction({
      id: 'add-file-to-chat',
      label: t`Add File to Chat`,
      contextMenuGroupId: 'navigation',
      contextMenuOrder: 1.6,
      run: () => {
        handleAddFileToChat();
      },
    });

    // Jump to initial line number if provided (e.g., from conflict compare)
    const lineNumber = normalizeLineNumber(tabState?.initialLineNumber);
    if (lineNumber !== null) {
      modifiedEditor.revealLineInCenter(lineNumber);
      modifiedEditor.setPosition({ lineNumber, column: 1 });
    }
  };

  // Handle modified side content change
  const handleModifiedChange = (value: string | undefined) => {
    if (!modifiedModel || value === undefined) return;
    // Skip if content is already the same (e.g., triggered by external reload)
    if (modifiedModel.content === value) return;
    // Only update if not readonly
    if (!modifiedModel.readonly) {
      modifiedModel.updateContent(value);
    }
  };

  // Handle view mode change and persist to settings
  const handleViewModeChange = useCallback((mode: DiffViewMode) => {
    setViewMode(mode);
    appController.updateSettings({
      diff: { ...appController.settings?.diff, viewMode: mode },
    });
  }, []);

  // Handle fullscreen change
  const handleFullscreenChange = useCallback((fullscreen: boolean) => {
    setIsFullscreen(fullscreen);
  }, []);

  // Handle open file in editor
  const handleOpenFile = useCallback(() => {
    const filePath =
      'filePath' in input.modified && typeof input.modified.filePath === 'string'
        ? input.modified.filePath
        : '';
    if (filePath) {
      editorService.openFile(filePath);
    }
  }, [input.modified, editorService]);

  // 组件卸载时清理资源
  useEffect(() => {
    return () => {
      // 清理 AddToChatWidget
      if (addToChatWidgetRef.current) {
        try {
          addToChatWidgetRef.current.dispose();
        } catch (err) {
          console.warn('Failed to dispose AddToChatWidget:', err);
        }
        addToChatWidgetRef.current = null;
      }

      // 清理内容变化监听器（我们创建的资源）
      if (modifiedChangeDisposableRef.current) {
        try {
          modifiedChangeDisposableRef.current.dispose();
        } catch (err) {
          console.warn('Failed to dispose modified change listener:', err);
        }
        modifiedChangeDisposableRef.current = null;
      }

      // 先重置 DiffEditor model（关键修复：防止 TextModel 在 DiffEditorWidget 还持有引用时被 dispose）
      // 必须在 @monaco-editor/react 自动清理 DiffEditor 之前执行
      if (diffEditorRef.current) {
        try {
          diffEditorRef.current.setModel(null);
        } catch (err) {
          console.warn('Failed to reset diff editor model:', err);
        }
      }

      // 清空引用
      // @monaco-editor/react 会在组件卸载时自动清理 DiffEditor 实例
      diffEditorRef.current = null;
    };
  }, []);

  if (isLoading) {
    return (
      <div className='flex items-center justify-center h-full text-default-500'>
        <div className='text-xs'>{t`Loading diff…`}</div>
      </div>
    );
  }

  if (error || !model) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>
        <div className='text-center'>
          <div className='text-sm font-medium mb-2'>{t`Failed to load diff`}</div>
          <div className='text-xs'>{error || t`Something went wrong`}</div>
        </div>
      </div>
    );
  }

  const originalModel = model.originalModel as TextEditorModel | undefined;
  const modifiedModel = model.modifiedModel as TextEditorModel | undefined;

  if (!originalModel || !modifiedModel) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>
        <div className='text-xs'>{t`Invalid diff model`}</div>
      </div>
    );
  }

  // Determine language from the modified file
  const language =
    'filePath' in input.modified && typeof input.modified.filePath === 'string'
      ? getLanguageFromFilePath(input.modified.filePath)
      : 'plaintext';
  const diffLanguage = language === 'go' ? 'plaintext' : language;

  // 检测是否为二进制文件
  const filePath =
    'filePath' in input.modified && typeof input.modified.filePath === 'string'
      ? input.modified.filePath
      : '';

  const isBinary = filePath ? isBinaryExtension(filePath) : false;

  // 二进制文件显示占位符
  if (isBinary) {
    return (
      <div className='flex flex-col items-center justify-center h-full gap-2 bg-default-50 dark:bg-default-100'>
        <FileCode2 size={32} className='text-default-400' />
        <span className='text-default-500 text-sm'>{t`Binary file not shown`}</span>
        <span className='text-default-400 text-xs'>{filePath.split('/').pop()}</span>
      </div>
    );
  }

  const editorContent = (
    <div className={`flex flex-col ${isFullscreen ? 'h-full' : 'h-full'}`}>
      {conflictContext && (
        <div className='flex items-center justify-between px-3 py-2 bg-clear-50 border-b border-clear-200'>
          <span className='text-[13px] text-clear-700'>
            <Trans>Save Conflict: Choose which version to keep</Trans>
          </span>
          <div className='flex gap-2'>
            <Button
              size='sm'
              variant='flat'
              className='text-[12px] rounded-[4px] bg-clear-100'
              onPress={() => handleResolveConflict(SaveConflictResolution.Revert)}
              isDisabled={isResolving}
            >
              <Trans>Revert</Trans>
            </Button>
            <Button
              size='sm'
              variant='solid'
              className='text-[12px] rounded-[4px] bg-clear-900 text-clear-reverse-800'
              onPress={() => handleResolveConflict(SaveConflictResolution.Overwrite)}
              isLoading={isResolving}
            >
              <Trans>Overwrite</Trans>
            </Button>
          </div>
        </div>
      )}
      <DiffEditorToolbar
        filePath={filePath}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        isFullscreen={isFullscreen}
        onFullscreenChange={handleFullscreenChange}
        onOpenFile={handleOpenFile}
        telemetryPage='code'
      />
      <div className='flex-1'>
        <DiffEditor
          height='100%'
          language={diffLanguage}
          original={originalModel.content}
          modified={modifiedModel.content}
          beforeMount={handleBeforeMount}
          onMount={handleDiffEditorDidMount}
          theme={themeName}
          keepCurrentOriginalModel={true}
          keepCurrentModifiedModel={true}
          options={{
            fontSize: preferences.fontSize,
            cursorStyle: preferences.cursorStyle,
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
            readOnly: modifiedModel.readonly,
            renderSideBySide: viewMode === 'side-by-side',
            useInlineViewWhenSpaceIsLimited: false,
            renderSideBySideInlineBreakpoint: 0,
            enableSplitViewResizing: true,
            scrollbar: {
              verticalScrollbarSize: 8,
              horizontalScrollbarSize: 8,
              useShadows: false,
            },
            unicodeHighlight: {
              ambiguousCharacters: false,
            },
          }}
        />
      </div>
      {showSaveConflictModal && modifiedInput && (
        <SaveConflictModal
          isOpen={showSaveConflictModal}
          fileName={modifiedInput.getName()}
          onResolve={handleResolveSaveConflict}
          onClose={() => setShowSaveConflictModal(false)}
        />
      )}
    </div>
  );

  if (isFullscreen) {
    const container = document.getElementById('session-layout-area');
    if (container) {
      return createPortal(
        <div className='absolute inset-0 z-[19] bg-[var(--color-background-deck-module-background-v2)]'>
          {editorContent}
        </div>,
        container,
      );
    }
  }

  return editorContent;
});

DiffEditorPane.displayName = 'DiffEditorPane';
