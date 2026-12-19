/**
 * FileEditorPane - Renders a single file in Monaco editor
 *
 * Refactored to use service/store pattern like FileExplorer.
 */

import { patchEditorForCrossFileNavigation } from '@/services/editor/CodeEditorService';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Editor } from '@monaco-editor/react';
import { useService } from '@verdent/service-store-sdk';
import { FileCode2 } from 'lucide-react';
import { reaction } from 'mobx';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoldEditorIcon } from '../../../generated/icons';
import { appController } from '../../../models/AppController';
import { normalizeEditorSettings } from '../../SettingsPage/SettingsDefaults';
import { ThemeStore } from '../../../models/theme';
import { joinPath, relativePath } from '../../../platform/common/path';
import { AddToChatWidget } from '../../../services/addToChat';
import { DirtyDiffController } from '../../../services/editor/DirtyDiffService';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { LineBlameController } from '../../../services/editor/LineBlameService';
import type {
  DocumentContentChange,
  TextEditorModel,
} from '../../../services/editor/TextEditorModel';
import { SaveConflictResolution } from '../../../services/editor/TextEditorModel';
import { MonacoThemeService } from '../../../services/theme';
import { getLanguageFromFilePath } from '../../../utils/fileLanguage';
import { useAddToChat } from '../../AddToChat';
import { useMonacoVisibilityFix } from '../hooks';
import { CodeEditorLoadingSkeleton } from './CodeEditorLoadingSkeleton';
import { FileBreadcrumb } from './FileBreadcrumb';
import { SaveConflictModal } from './SaveConflictModal';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

export interface FileEditorPaneProps {
  input: FileEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
  onEditorMount?: (editor: monaco.editor.IStandaloneCodeEditor) => void;
}

export const FileEditorPane = observer((props: FileEditorPaneProps) => {
  useLingui();
  const { input, tabState, editorGroup, onEditorMount } = props;

  const { editorGroupStore: store, editorGroupService, editorService } = useWorkspaceEditor();
  const editorInstanceRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const disposablesRef = useRef<monaco.IDisposable[]>([]);
  const addToChatWidgetRef = useRef<AddToChatWidget | null>(null);
  const lineBlameRef = useRef<LineBlameController | null>(null);
  const dirtyDiffRef = useRef<DirtyDiffController | null>(null);
  const prevInputRef = useRef<FileEditorInput | null>(null);
  const inputRef = useRef<FileEditorInput>(input);
  inputRef.current = input;
  const preferences = normalizeEditorSettings(appController.settings?.editor);
  const themeService = useService(MonacoThemeService);
  const themeStore = useService(ThemeStore);

  // Conflict modal state
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [editorMountId, setEditorMountId] = useState(0);

  // 修复应用切换到后台再恢复时编辑器显示空白的问题
  useMonacoVisibilityFix(editorInstanceRef);

  // 获取 AddToChatService（使用 ref 避免 onMount 闭包中引用过期的 service）
  const addToChatService = useAddToChat();
  const addToChatServiceRef = useRef(addToChatService);
  addToChatServiceRef.current = addToChatService;

  // 使用响应式订阅当前主题名称
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());

  // Subscribe to loading/error states using input.id
  const isLoading = store.useStore(s => s.loadingEditors.get(input.id) ?? false);
  const error = store.useStore(s => s.editorErrors.get(input.id) ?? null);

  // Subscribe to save conflict state
  const saveConflict = store.useStore(s => s.saveConflicts.get(input.id) ?? null);

  // Handle input switch: save old viewState, restore new viewState
  useEffect(() => {
    const editor = editorInstanceRef.current;
    const prevInput = prevInputRef.current;

    if (editor && prevInput && prevInput !== input) {
      // Save viewState of previous input before switching
      const viewState = editor.saveViewState();
      if (viewState) {
        editorGroup.updateViewState(prevInput, viewState);
      }
    }

    // Update ref to current input
    prevInputRef.current = input;

    // Restore viewState for current input after model switch
    const currentTab = editorGroup.tabs.find(t => t.input.matches(input));
    const savedViewState = currentTab?.viewState;

    if (editor && savedViewState) {
      requestAnimationFrame(() => {
        if (editorInstanceRef.current) {
          editorInstanceRef.current.restoreViewState(savedViewState);
        }
      });
    }
  }, [input, editorGroup]);

  // Load model on mount or input change
  useEffect(() => {
    let mounted = true;

    const loadModel = async () => {
      // 快速路径：如果 model 已存在且可用，直接返回（避免切换 tab 时的闪烁）
      const existingModel = input.model;
      const state = store.getState();
      const shouldShowLoading = !existingModel || existingModel.isDisposed;

      if (shouldShowLoading) {
        state.setEditorLoading(input.id, true);
      }
      state.setEditorError(input.id, null);

      try {
        // 始终调用 resolve 以便刷新引用计数，防止模型被延迟释放
        await input.resolve();
      } finally {
        if (mounted && shouldShowLoading) {
          state.setEditorLoading(input.id, false);
        }
      }
    };

    // 使用 void 避免未处理的 Promise 警告，错误会被上层 Error Boundary 捕获
    void loadModel().catch(err => {
      // 仅在组件未卸载时设置错误状态
      if (mounted) {
        console.error('Failed to load file:', input.filePath, err);
        const errorMessage = err instanceof Error ? err.message : 'Failed to load file';
        store.getState().setEditorError(input.id, errorMessage);
      }
    });

    return () => {
      mounted = false;

      // 释放 model 引用（与 mount 时的 resolve() 配对）
      // 确保引用计数精确：mount +1, unmount -1
      // 检查 input 是否已经 disposed，避免与 dispose() 中的释放重复
      if (!input.isDisposed && input.releaseResources) {
        input.releaseResources();
      }

      store.getState().setEditorLoading(input.id, false);
    };
  }, [input, store]);

  // Cleanup editor-level disposables on unmount
  useEffect(() => {
    return () => {
      disposablesRef.current.forEach(d => d.dispose());
      disposablesRef.current = [];
      if (addToChatWidgetRef.current) {
        addToChatWidgetRef.current.dispose();
        addToChatWidgetRef.current = null;
      }
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
      if (highlightDecorationRef.current) {
        highlightDecorationRef.current.clear();
        highlightDecorationRef.current = null;
      }
      editorInstanceRef.current = null;
    };
  }, []);

  // Get model from input (using MobX observable)
  const model = input.model as TextEditorModel | null;
  const language = useMemo(() => getLanguageFromFilePath(input.filePath), [input.filePath]);

  const editorOptions = useMemo(
    () => ({
      fontSize: preferences.fontSize,
      cursorStyle: preferences.cursorStyle,
      tabSize: preferences.tabSize,
      wordWrap: preferences.wordWrap ? ('on' as const) : ('off' as const),
      minimap: { enabled: false },
      lineNumbers: preferences.showLineNumbers ? ('on' as const) : ('off' as const),
      renderWhitespace: preferences.renderWhitespace,
      smoothScrolling: preferences.smoothScrolling,
      mouseWheelZoom: preferences.mouseWheelZoom,
      cursorBlinking: preferences.cursorBlinking,
      folding: preferences.folding,
      renderLineHighlight: preferences.renderLineHighlight,
      bracketPairColorization: { enabled: preferences.bracketPairColorization },
      stickyScroll: { enabled: preferences.stickyScroll },
      readOnly: model?.readonly ?? false,
      roundedSelection: false,
      scrollBeyondLastLine: false,
      automaticLayout: false,
      padding: { top: 12 },
      fixedOverflowWidgets: true,
      insertSpaces: true,
      formatOnPaste: preferences.formatOnPaste,
      formatOnType: preferences.formatOnType,
      guides: {
        indentation: preferences.highlightActiveIndentGuide,
        highlightActiveIndentation: preferences.highlightActiveIndentGuide,
      },
      unicodeHighlight: {
        ambiguousCharacters: false,
      },
    }),
    [
      preferences.fontSize,
      preferences.cursorStyle,
      preferences.tabSize,
      preferences.wordWrap,
      preferences.showMinimap,
      preferences.showLineNumbers,
      preferences.renderWhitespace,
      preferences.smoothScrolling,
      preferences.mouseWheelZoom,
      preferences.cursorBlinking,
      preferences.folding,
      preferences.renderLineHighlight,
      preferences.bracketPairColorization,
      preferences.stickyScroll,
      preferences.formatOnPaste,
      preferences.formatOnType,
      preferences.highlightActiveIndentGuide,
      model?.readonly,
    ],
  );
  const highlightDecorationRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const highlightTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Monitor save conflict and show modal
  useEffect(() => {
    if (saveConflict) {
      setShowConflictModal(true);
    }
  }, [saveConflict]);

  // Handle save conflict resolution
  const handleResolveConflict = async (resolution: 'overwrite' | 'revert' | 'compare') => {
    setShowConflictModal(false);

    try {
      await editorGroupService.resolveSaveConflict(
        input,
        resolution as SaveConflictResolution,
        'default',
      );
    } catch (error) {
      console.error('Failed to resolve conflict:', error);
      // Error is already set in store by service
    }
  };

  // Handle before mount - 确保主题在 Monaco 加载后注册
  const handleBeforeMount = (_: typeof import('monaco-editor')) => {
    themeService.applyTheme();
  };

  // Handle editor mount
  const handleEditorDidMount = (editor: monaco.editor.IStandaloneCodeEditor) => {
    editorInstanceRef.current = editor;
    onEditorMount?.(editor);

    // Manual layout via ResizeObserver + rAF to avoid minimap flicker.
    // Monaco's automaticLayout clears the minimap canvas in the ResizeObserver
    // callback but defers the redraw to the next rAF, causing a visible blank frame.
    // By driving layout ourselves inside rAF, clear + redraw happen in the same frame.
    // https://cybercreate.feishu.cn/wiki/J0aaw2Vl2ipynjkJ5SNcgaGyn3g
    const editorDomNode = editor.getContainerDomNode();
    if (editorDomNode) {
      let rafId: number | null = null;
      const resizeObserver = new ResizeObserver(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          const ed = editorInstanceRef.current;
          if (ed) {
            ed.layout();
            ed.render(true);
          }
        });
      });
      resizeObserver.observe(editorDomNode);
      disposablesRef.current.push({
        dispose: () => {
          resizeObserver.disconnect();
          if (rafId !== null) cancelAnimationFrame(rafId);
        },
      });
    }

    // Patch editor for cross-file navigation (Go to Definition / References)
    patchEditorForCrossFileNavigation(editor, editorService, 'default');

    // Priority: initialLineNumber (first-time positioning) > viewState (full state restore) > position (cursor only)
    // Use typeof and range check to ensure valid 1-based line number for Monaco
    const initialLine = tabState.initialLineNumber;
    if (typeof initialLine === 'number' && initialLine >= 1) {
      // First-time file open: scroll and highlight target line
      const startLine: number = initialLine;
      // Validate endLine: must be a number >= startLine, otherwise fallback to startLine
      const rawEnd = tabState.initialLineNumberEnd;
      const endLine: number =
        typeof rawEnd === 'number' && rawEnd >= startLine ? rawEnd : startLine;

      // Show context: reveal a few lines above the target for better readability
      const revealLine = Math.max(1, startLine - 5);
      editor.revealLineNearTop(revealLine);

      // Set cursor to the actual target line
      editor.setPosition({ lineNumber: startLine, column: 1 });

      const decorations = editor.createDecorationsCollection([
        {
          range: new monaco.Range(startLine, 1, endLine, Number.MAX_SAFE_INTEGER),
          options: {
            isWholeLine: true,
            className: 'line-highlight-animation',
            linesDecorationsClassName: 'line-highlight-gutter',
          },
        },
      ]);

      highlightDecorationRef.current = decorations;

      highlightTimerRef.current = setTimeout(() => {
        decorations.clear();
        if (highlightDecorationRef.current === decorations) {
          highlightDecorationRef.current = null;
        }
        // Clear initial line number to prevent re-highlighting on tab switch
        editorGroup.clearInitialLineNumber(input);
        highlightTimerRef.current = null;
      }, 2000);
    } else if (tabState.viewState) {
      // Restore full state when switching tabs (includes scroll position and cursor)
      // restoreViewState already contains all state, no extra reveal needed
      editor.restoreViewState(tabState.viewState);
    } else if (
      tabState.position &&
      typeof tabState.position.lineNumber === 'number' &&
      typeof tabState.position.column === 'number'
    ) {
      // 仅设置光标位置，不滚动（避免不必要的跳转）
      editor.setPosition(tabState.position);
    }

    // 保存编辑器状态变化（使用 inputRef 确保始终引用当前文件）
    const cursorPositionDisposable = editor.onDidChangeCursorPosition(() => {
      const position = editor.getPosition();
      if (position) {
        editorGroup.updatePosition(inputRef.current, position);
      }
    });
    disposablesRef.current.push(cursorPositionDisposable);

    const scrollChangeDisposable = editor.onDidScrollChange(() => {
      const viewState = editor.saveViewState();
      if (viewState) {
        editorGroup.updateViewState(inputRef.current, viewState);
      }
    });
    disposablesRef.current.push(scrollChangeDisposable);

    // 从 editor 当前 model URI 推导相对文件路径，确保始终与显示内容一致
    const getFilePathFromEditor = (): string => {
      const editorModel = editor.getModel();
      if (editorModel?.uri.scheme === 'file') {
        const derived = relativePath(inputRef.current.workingDir, editorModel.uri.fsPath);
        if (derived) return derived;
      }
      return inputRef.current.filePath;
    };

    const handleAddToChat = () => {
      const selection = editor.getSelection();
      const editorModel = editor.getModel();
      if (!editorModel || !selection || selection.isEmpty()) return;

      const code = editorModel.getValueInRange(selection);
      addToChatServiceRef.current.sendCodeToChat({
        filePath: getFilePathFromEditor(),
        code,
        startLine: selection.startLineNumber,
        endLine: selection.endLineNumber,
      });

      if (addToChatWidgetRef.current) {
        addToChatWidgetRef.current.hide();
      }
    };

    const handleAddFileToChat = () => {
      addToChatServiceRef.current.sendCodeToChat({
        filePath: getFilePathFromEditor(),
      });
    };

    addToChatWidgetRef.current = new AddToChatWidget(editor, handleAddToChat);
    editor.addContentWidget(addToChatWidgetRef.current);

    const cursorSelectionDisposable = editor.onDidChangeCursorSelection(() => {
      const widget = addToChatWidgetRef.current;
      if (!widget) return;

      const selection = editor.getSelection();
      if (selection && !selection.isEmpty()) {
        widget.updatePosition(selection);
      } else {
        widget.hide();
      }
    });
    disposablesRef.current.push(cursorSelectionDisposable);

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => {
      handleAddToChat();
    });

    const addFileToChatAction = editor.addAction({
      id: 'add-file-to-chat',
      label: t`Add File to Chat`,
      contextMenuGroupId: 'navigation',
      contextMenuOrder: 1.6,
      run: () => {
        handleAddFileToChat();
      },
    });
    disposablesRef.current.push(addFileToChatAction);

    // LSP integration（使用 inputRef 确保更新当前文件的 model）
    const contentChangeDisposable = editor.onDidChangeModelContent(event => {
      const currentModel = inputRef.current.model as TextEditorModel | null;
      if (!currentModel) return;

      const editorModel = editor.getModel();
      if (!editorModel) return;

      const lspChanges: DocumentContentChange[] = event.changes.map(change => ({
        range: {
          start: {
            line: change.range.startLineNumber - 1,
            character: change.range.startColumn - 1,
          },
          end: {
            line: change.range.endLineNumber - 1,
            character: change.range.endColumn - 1,
          },
        },
        rangeOffset: change.rangeOffset,
        rangeLength: change.rangeLength,
        text: change.text,
      }));

      currentModel.updateContent(editorModel.getValue(), lspChanges);
    });
    disposablesRef.current.push(contentChangeDisposable);

    // Blame/DirtyDiff 由独立的 useEffect 管理（依赖 input 变化时重建）
    setEditorMountId(c => c + 1);
  };

  // Blame / DirtyDiff：依赖具体文件路径，切换文件时需要销毁旧的、创建新的
  useEffect(() => {
    if (!editorMountId) return;
    const editor = editorInstanceRef.current;
    if (!editor) return;

    const currentModel = input.model as TextEditorModel | null;
    const inputDisposables: monaco.IDisposable[] = [];

    // Line Blame
    if (currentModel && !currentModel.readonly && !input.gitRef && preferences.lineBlame !== false) {
      const blameController = new LineBlameController(
        editor,
        input.projectId,
        input.workingDir,
        input.filePath,
        (sha, summary) => {
          void editorService.openAllChanges(
            undefined,
            undefined,
            undefined,
            sha,
            input.projectId,
            undefined,
            undefined,
            summary,
          );
        },
        (sha, filePath) => {
          void editorService.openFileAtRevision(filePath, sha);
        },
        currentModel.modelTransport,
      );
      lineBlameRef.current = blameController;

      inputDisposables.push(
        editor.onDidChangeCursorPosition(() => blameController.onCursorPositionChanged()),
        editor.onDidChangeModelContent(() => blameController.onContentChanged()),
      );

      if (currentModel) {
        const blameSaveDisposer = reaction(
          () => currentModel.isDirty,
          (dirty, prevDirty) => {
            if (!dirty && prevDirty) blameController.onFileSaved();
          },
        );
        inputDisposables.push({ dispose: blameSaveDisposer });
      }
    }

    // Dirty Diff
    if (currentModel && !currentModel.readonly && !input.gitRef && preferences.dirtyDiff !== false) {
      const dirtyDiffController = new DirtyDiffController(
        editor,
        input.projectId,
        input.workingDir,
        input.filePath,
        currentModel?.modelTransport,
      );
      dirtyDiffRef.current = dirtyDiffController;

      inputDisposables.push(
        editor.onDidChangeModelContent(() => dirtyDiffController.onContentChanged()),
      );

      if (currentModel) {
        const dirtyDiffSaveDisposer = reaction(
          () => currentModel.isDirty,
          (dirty, prevDirty) => {
            if (!dirty && prevDirty) dirtyDiffController.onFileSaved();
          },
        );
        inputDisposables.push({ dispose: dirtyDiffSaveDisposer });
      }
    }

    return () => {
      inputDisposables.forEach(d => d.dispose());
      if (lineBlameRef.current) {
        lineBlameRef.current.dispose();
        lineBlameRef.current = null;
      }
      if (dirtyDiffRef.current) {
        dirtyDiffRef.current.dispose();
        dirtyDiffRef.current = null;
      }
    };
  }, [input, editorMountId, preferences.lineBlame, preferences.dirtyDiff, editorService]);

  // Monitor initialLineNumber changes to handle navigation when tab is already open
  useEffect(() => {
    const editor = editorInstanceRef.current;
    const initialLine = tabState.initialLineNumber;
    // Use typeof and range check to ensure valid 1-based line number for Monaco
    if (!editor || typeof initialLine !== 'number' || initialLine < 1) return;

    const startLine: number = initialLine;
    // Validate endLine: must be a number >= startLine, otherwise fallback to startLine
    const rawEnd = tabState.initialLineNumberEnd;
    const endLine: number = typeof rawEnd === 'number' && rawEnd >= startLine ? rawEnd : startLine;

    // Show context: reveal a few lines above the target for better readability
    const revealLine = Math.max(1, startLine - 5);
    editor.revealLineNearTop(revealLine);

    // Set cursor to the actual target line
    editor.setPosition({ lineNumber: startLine, column: 1 });

    const decorations = editor.createDecorationsCollection([
      {
        range: new monaco.Range(startLine, 1, endLine, Number.MAX_SAFE_INTEGER),
        options: {
          isWholeLine: true,
          className: 'line-highlight-animation',
          linesDecorationsClassName: 'line-highlight-gutter',
        },
      },
    ]);

    const timer = setTimeout(() => {
      decorations.clear();
      // Clear initial line number to prevent re-highlighting on tab switch
      editorGroup.clearInitialLineNumber(input);
    }, 2000);

    return () => {
      clearTimeout(timer);
      decorations.clear();
      // Clear initial line number when component unmounts to prevent re-highlighting
      editorGroup.clearInitialLineNumber(input);
    };
  }, [tabState.initialLineNumber, tabState.initialLineNumberEnd, editorGroup, input]);

  if (isLoading) {
    return <CodeEditorLoadingSkeleton filePath={input.filePath} />;
  }

  if (error || !model) {
    return (
      <div className='flex items-center justify-center h-full text-danger'>
        <div className='text-center'>
          <div className='text-sm font-medium mb-2'>Failed to load file</div>
          <div className='text-xs'>{error || 'Unknown error'}</div>
        </div>
      </div>
    );
  }

  if (model.isUnavailable) {
    return (
      <div
        role='status'
        className='flex h-full w-full flex-col items-center justify-center gap-4 px-6 text-center'
      >
        <BoldEditorIcon size={32} className='text-clear-700' />
        <div className='max-w-xs space-y-1'>
          <div className='text-sm font-semibold text-clear-800'>{t`File unavailable`}</div>
          <div className='text-xs text-clear-600'>{t`The file may have been moved or deleted.`}</div>
        </div>
      </div>
    );
  }

  // 二进制文件显示占位符
  if (model.isBinary) {
    const fileName = input.filePath.split('/').pop() || '';
    return (
      <div className='flex flex-col items-center justify-center h-full gap-2 bg-default-50 dark:bg-default-100'>
        <FileCode2 size={32} className='text-default-400' />
        <span className='text-default-500 text-sm'>{t`Binary file not shown`}</span>
        <span className='text-default-400 text-xs'>{fileName}</span>
      </div>
    );
  }

  return (
    <>
      <div className='flex h-full flex-col overflow-hidden'>
        <FileBreadcrumb filePath={input.filePath} />
        <div className='flex-1 overflow-hidden'>
          <Editor
            height='100%'
            path={monaco.Uri.file(joinPath(input.workingDir, input.filePath)).toString()}
            language={language}
            value={model.content}
            beforeMount={handleBeforeMount}
            onMount={handleEditorDidMount}
            theme={themeName}
            options={editorOptions}
          />
        </div>
      </div>

      {/* Save Conflict Modal */}
      <SaveConflictModal
        isOpen={showConflictModal}
        fileName={input.getName()}
        onResolve={handleResolveConflict}
        onClose={() => setShowConflictModal(false)}
      />
    </>
  );
});

FileEditorPane.displayName = 'FileEditorPane';
