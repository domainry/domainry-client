import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DiffEditor, DiffEditorProps } from '@monaco-editor/react';
import { useService } from '@verdent/service-store-sdk';
import * as Diff from 'diff';
import { FileCode2, GitBranch } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { simpleHashString } from '@/utils/hash';
import type { SubmoduleStatus } from '@verdent/shared';
import { appController } from '../../models/AppController';
import { ThemeStore } from '../../models/theme';
import { joinPath } from '../../platform/common/path';
import { AddToChatWidget } from '../../services/addToChat';
import { DiffEditorPoolService } from '../../services/DiffEditorPoolService';
import { monacoLspBridge } from '../../services/lsp/MonacoLspBridge';
import { useAddToChat } from '../AddToChat';
import { useMonacoVisibilityFix, type MonacoEditor } from '../FileEditor/hooks';
import { DiffFileHeader } from './DiffFileHeader';
import { DIFF_FILE_FRAME_CLASS_NAME } from './diffFileHeaderStyles';
import type { EditorPanelPage } from './logEditorPanel';
import type { DiffEntry } from './types';
import { getFileLanguage } from './utils';

export type DiffEditorRef = Parameters<NonNullable<DiffEditorProps['onMount']>>[0];

const PLACEHOLDER_HEIGHT = 128;
const HEADER_HEIGHT = 42;

// 大文件阈值：超过此值时启用降级渲染
const LARGE_FILE_LINE_THRESHOLD = 5000;
const LARGE_FILE_CHAR_THRESHOLD = 500000;

// 超大文件阈值：超过此值时默认不加载，需用户确认
const VERY_LARGE_FILE_LINE_THRESHOLD = 10000;
const VERY_LARGE_FILE_CHAR_THRESHOLD = 1000000;

const isSubmoduleFile = (status: SubmoduleStatus | undefined): boolean =>
  status === 'yes' || status === 'unknown';

// 跨平台换行符分割：兼容 \n (Unix) 和 \r\n (Windows)
const splitLines = (text: string): string[] => text.split(/\r?\n/);

// 统计行数（跨平台兼容）
const countLines = (text: string | undefined): number =>
  typeof text === 'string' ? splitLines(text).length : 0;

const checkIsLargeFile = (original: string | undefined, modified: string | undefined): boolean => {
  const maxLength = Math.max(original?.length || 0, modified?.length || 0);
  const maxLines = Math.max(countLines(original), countLines(modified));
  return maxLines > LARGE_FILE_LINE_THRESHOLD || maxLength > LARGE_FILE_CHAR_THRESHOLD;
};

const checkIsVeryLargeFile = (
  original: string | undefined,
  modified: string | undefined,
): boolean => {
  const maxLength = Math.max(original?.length || 0, modified?.length || 0);
  const maxLines = Math.max(countLines(original), countLines(modified));
  return maxLines > VERY_LARGE_FILE_LINE_THRESHOLD || maxLength > VERY_LARGE_FILE_CHAR_THRESHOLD;
};

// 提取差异区域：使用 diff 库正确识别变更，只保留变更行及上下文
// 关键：遍历 diff 结果逐块构建输出，确保未变更行两边一一对应
const CONTEXT_LINES = 5;

interface ChangeAnchor {
  origIdx: number;
  modIdx: number;
  origCount: number;
  modCount: number;
}

const extractDiffRegions = (
  original: string | undefined,
  modified: string | undefined,
): { original: string; modified: string; isTruncated: boolean } => {
  const origText = original || '';
  const modText = modified || '';

  if (!origText && !modText) {
    return { original: '', modified: '', isTruncated: false };
  }

  const changes = Diff.diffLines(origText, modText, { newlineIsToken: false });

  const hasChanges = changes.some(part => part.added || part.removed);
  if (!hasChanges) {
    return { original: origText, modified: modText, isTruncated: false };
  }

  const originalLines = splitLines(origText);
  const modifiedLines = splitLines(modText);

  // 第一遍：收集所有变更锚点
  const anchors: ChangeAnchor[] = [];
  let origIdx = 0;
  let modIdx = 0;

  for (let i = 0; i < changes.length; i++) {
    const part = changes[i];
    const lineCount = part.count || 0;

    if (part.added || part.removed) {
      // 处理连续的 removed + added（修改场景）
      let origCount = 0;
      let modCount = 0;

      if (part.removed) {
        origCount = lineCount;
        // 检查下一个是否是 added（修改场景）
        if (i + 1 < changes.length && changes[i + 1].added) {
          modCount = changes[i + 1].count || 0;
          i++; // 跳过下一个
        }
      } else {
        modCount = lineCount;
      }

      anchors.push({ origIdx, modIdx, origCount, modCount });
      origIdx += origCount;
      modIdx += modCount;
    } else {
      origIdx += lineCount;
      modIdx += lineCount;
    }
  }

  // 第二遍：基于锚点计算需要包含的行范围
  interface IncludeRange {
    origStart: number;
    origEnd: number;
    modStart: number;
    modEnd: number;
  }

  const ranges: IncludeRange[] = [];
  for (const anchor of anchors) {
    // 变更块在 original 中的范围
    const changeOrigStart = anchor.origIdx;
    const changeOrigEnd = anchor.origIdx + Math.max(0, anchor.origCount - 1);
    // 变更块在 modified 中的范围
    const changeModStart = anchor.modIdx;
    const changeModEnd = anchor.modIdx + Math.max(0, anchor.modCount - 1);

    // 计算上下文范围（从锚点位置向前后扩展）
    const contextOrigStart = Math.max(0, changeOrigStart - CONTEXT_LINES);
    const contextOrigEnd = Math.min(originalLines.length - 1, changeOrigEnd + CONTEXT_LINES);
    const contextModStart = Math.max(0, changeModStart - CONTEXT_LINES);
    const contextModEnd = Math.min(modifiedLines.length - 1, changeModEnd + CONTEXT_LINES);

    const range: IncludeRange = {
      origStart: contextOrigStart,
      origEnd: contextOrigEnd,
      modStart: contextModStart,
      modEnd: contextModEnd,
    };

    // 合并重叠区域
    if (ranges.length > 0) {
      const last = ranges[ranges.length - 1];
      if (range.origStart <= last.origEnd + 1 || range.modStart <= last.modEnd + 1) {
        last.origEnd = Math.max(last.origEnd, range.origEnd);
        last.modEnd = Math.max(last.modEnd, range.modEnd);
        continue;
      }
    }
    ranges.push(range);
  }

  // 第三遍：重新遍历 diff 结果，按范围提取内容
  const extractedOriginal: string[] = [];
  const extractedModified: string[] = [];
  const separator = t`... (unchanged lines omitted) ...`;

  let currentOrigIdx = 0;
  let currentModIdx = 0;
  let rangeIdx = 0;

  for (const part of changes) {
    const lineCount = part.count || 0;

    if (rangeIdx >= ranges.length) break;

    const range = ranges[rangeIdx];

    if (part.added) {
      // 新增行：只在 modified 中，检查是否在当前范围内
      for (let i = 0; i < lineCount; i++) {
        const modLine = currentModIdx + i;
        if (modLine >= range.modStart && modLine <= range.modEnd) {
          extractedModified.push(modifiedLines[modLine] ?? '');
        }
      }
      currentModIdx += lineCount;
    } else if (part.removed) {
      // 删除行：只在 original 中
      for (let i = 0; i < lineCount; i++) {
        const origLine = currentOrigIdx + i;
        if (origLine >= range.origStart && origLine <= range.origEnd) {
          extractedOriginal.push(originalLines[origLine] ?? '');
        }
      }
      currentOrigIdx += lineCount;
    } else {
      // 未变更行：两边都要提取，保持对应
      for (let i = 0; i < lineCount; i++) {
        const origLine = currentOrigIdx + i;
        const modLine = currentModIdx + i;

        // 检查是否超出当前范围，需要切换到下一个范围
        if (origLine > range.origEnd && modLine > range.modEnd) {
          if (rangeIdx + 1 < ranges.length) {
            rangeIdx++;
            extractedOriginal.push(separator);
            extractedModified.push(separator);
          }
        }

        const activeRange = ranges[rangeIdx];
        if (!activeRange) break;

        const inOrigRange = origLine >= activeRange.origStart && origLine <= activeRange.origEnd;
        const inModRange = modLine >= activeRange.modStart && modLine <= activeRange.modEnd;

        if (inOrigRange && inModRange) {
          extractedOriginal.push(originalLines[origLine] ?? '');
          extractedModified.push(modifiedLines[modLine] ?? '');
        }
      }
      currentOrigIdx += lineCount;
      currentModIdx += lineCount;
    }
  }

  const isTruncated =
    ranges.length > 0 &&
    (ranges[0].origStart > 0 ||
      ranges[0].modStart > 0 ||
      ranges[ranges.length - 1].origEnd < originalLines.length - 1 ||
      ranges[ranges.length - 1].modEnd < modifiedLines.length - 1);

  return {
    original: extractedOriginal.join('\n'),
    modified: extractedModified.join('\n'),
    isTruncated,
  };
};

interface DiffFileBlockProps {
  file: DiffEntry;
  /** Project ID for LSP routing */
  projectId?: number;
  viewerInstanceId: string;
  isDarkMode: boolean;
  isExpanded?: boolean;
  isVisible?: boolean;
  onToggleExpansion: (filePath: string, isExpanded: boolean) => void;
  onOpenFileInEditor?: (filePath: string) => void;
  diffEditorOptions: monaco.editor.IDiffEditorOptions;
  largeDiffEditorOptions: monaco.editor.IDiffEditorOptions;
  targetLine?: number;
  targetLineEnd?: number;
  isHighlighted?: boolean;
  editorPool: DiffEditorPoolService;
  telemetryPage?: EditorPanelPage;
}

const DiffFileBlockComponent: React.FC<DiffFileBlockProps> = ({
  file,
  projectId,
  viewerInstanceId,
  isDarkMode,
  isExpanded: isExpandedProp = false,
  isVisible = false,
  onToggleExpansion,
  onOpenFileInEditor,
  diffEditorOptions,
  largeDiffEditorOptions,
  // TODO: 行级跳转功能待实现，当前仅支持文件级跳转高亮
  targetLine: _targetLine,
  targetLineEnd: _targetLineEnd,
  isHighlighted = false,
  editorPool,
  telemetryPage,
}) => {
  useLingui();
  const themeStore = useService(ThemeStore);
  const themeName = themeStore.useStore(() => themeStore.currentThemeName());
  const isExpanded = isExpandedProp;
  const [shouldMountEditor, setShouldMountEditor] = useState(false);
  const [isHeightStable, setIsHeightStable] = useState(false);
  // 编辑器挂载版本号，被池驱逐后重新显示时递增，强制重新挂载
  const [mountVersion, setMountVersion] = useState(0);

  // 检测是否为大文件，启用降级渲染
  const isLargeFile = useMemo(
    () => checkIsLargeFile(file.original, file.modified),
    [file.original, file.modified],
  );

  // 检测是否为超大文件，自动裁剪只显示变更区域
  const isVeryLargeFile = useMemo(
    () => checkIsVeryLargeFile(file.original, file.modified),
    [file.original, file.modified],
  );

  // 对超大文件提取差异区域，只渲染有变更的部分
  // Initial value is always null to avoid synchronous blocking of the main thread;
  // computation is deferred to useEffect with a debounce.
  // `sourceKey` pins the truncated result to a specific (original, modified)
  // pair so we never render a stale truncation against a newer diff during
  // streaming updates.
  const [truncatedContent, setTruncatedContent] = useState<
    | (ReturnType<typeof extractDiffRegions> & { sourceKey: string })
    | null
  >(null);

  // Track whether the first truncation for the current file has been
  // computed. The first pass runs with 0ms delay so the editor can mount
  // immediately; subsequent updates (streaming chunks) are debounced 300ms
  // to avoid repeated expensive diff calls. Without the first-run flag,
  // streaming chunks <300ms apart would keep resetting the timer and the
  // editor would never mount until the stream ends.
  const hasComputedOnceRef = useRef(false);

  useEffect(() => {
    if (!isVeryLargeFile) {
      setTruncatedContent(null);
      hasComputedOnceRef.current = false;
      return;
    }
    const original = file.original;
    const modified = file.modified;
    const sourceKey = `${simpleHashString(original)}-${simpleHashString(modified)}`;
    const delay = hasComputedOnceRef.current ? 300 : 0;
    const timer = setTimeout(() => {
      try {
        const result = extractDiffRegions(original, modified);
        setTruncatedContent({ ...result, sourceKey });
        hasComputedOnceRef.current = true;
      } catch (err) {
        console.error('[DiffFileBlock] extractDiffRegions failed', err);
        setTruncatedContent(null);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [isVeryLargeFile, file.original, file.modified]);

  // Only use truncated content when it matches the current source hashes.
  // Otherwise it belongs to a previous streaming frame and would flash a
  // stale diff into Monaco until the debounced recompute finishes.
  const activeTruncatedContent =
    truncatedContent && truncatedContent.sourceKey === `${simpleHashString(file.original)}-${simpleHashString(file.modified)}`
      ? truncatedContent
      : null;

  // 根据文件大小选择配置
  const effectiveOptions = isLargeFile ? largeDiffEditorOptions : diffEditorOptions;

  // Monaco 编辑器高度（初始值基于行数估算，限制最大 200px 避免闪动）
  const [editorHeight, setEditorHeight] = useState<number>(() => {
    const maxLines = Math.max(countLines(file.original) || 1, countLines(file.modified) || 1);
    return Math.min(maxLines * 22, 200);
  });

  const editorRef = useRef<MonacoEditor>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentSizeDisposableRef = useRef<monaco.IDisposable | undefined>(undefined);
  const addToChatWidgetRef = useRef<AddToChatWidget | null>(null);
  const originalModelRef = useRef<monaco.editor.ITextModel | undefined>(undefined);
  const modifiedModelRef = useRef<monaco.editor.ITextModel | undefined>(undefined);

  const addToChatService = useAddToChat();
  useMonacoVisibilityFix(editorRef);

  const contentHashes = useMemo(() => {
    const originalHash = simpleHashString(file.original);
    const modifiedHash = simpleHashString(file.modified);
    return {
      original: originalHash,
      modified: modifiedHash,
      combined: `${originalHash}-${modifiedHash}`,
    };
  }, [file.original, file.modified]);


  // Stable key: do NOT include contentHashes to prevent Monaco remounting on every content update.
  // Model values are updated imperatively via useEffect below.
  const key = `${viewerInstanceId}-${file.path}`;

  const getOrCreateModels = () => {
    // 大文件使用 plaintext 跳过语法高亮，提升性能
    const language = isLargeFile ? 'plaintext' : getFileLanguage(file.path);

    // 超大文件使用裁剪后的内容
    const originalContent = activeTruncatedContent?.original ?? file.original;
    const modifiedContent = activeTruncatedContent?.modified ?? file.modified;

    const originalUri = monaco.Uri.parse(
      `inmemory://diff-original/${viewerInstanceId}/${file.path}`,
    );
    const modifiedUri = monaco.Uri.parse(
      `inmemory://diff-modified/${viewerInstanceId}/${file.path}`,
    );

    let originalModel = monaco.editor.getModel(originalUri);
    if (!originalModel || originalModel.isDisposed()) {
      originalModel = monaco.editor.createModel(originalContent, language, originalUri);
    } else {
      if (originalModel.getValue() !== originalContent) {
        originalModel.setValue(originalContent);
      }
    }
    originalModelRef.current = originalModel;

    let modifiedModel = monaco.editor.getModel(modifiedUri);
    if (!modifiedModel || modifiedModel.isDisposed()) {
      modifiedModel = monaco.editor.createModel(modifiedContent, language, modifiedUri);
    } else {
      if (modifiedModel.getValue() !== modifiedContent) {
        modifiedModel.setValue(modifiedContent);
      }
    }
    modifiedModelRef.current = modifiedModel;

    return { originalModel, modifiedModel };
  };

  const handleEditorMount = (editor: DiffEditorRef) => {
    (editorRef as React.MutableRefObject<DiffEditorRef | null>).current = editor;

    const { originalModel, modifiedModel } = getOrCreateModels();

    editor.setModel({
      original: originalModel,
      modified: modifiedModel,
    });

    // Register inmemory URIs with LSP bridge for hover/definition support
    // Build absolute file path from workspace root + relative path (cross-platform)
    // LSP is reinitialized when workspace switches, so use activeWorkspace.path
    const workspaceRoot = appController.activeProject?.activeWorkspace?.path;
    const absoluteFilePath = workspaceRoot ? joinPath(workspaceRoot, file.path) : file.path;

    if (projectId !== undefined) {
      monacoLspBridge.registerInmemoryFile(
        modifiedModel.uri.toString(),
        absoluteFilePath,
        projectId,
      );
    }

    if (containerRef.current) {
      editorPool.acquire(file.path, editor, containerRef.current);
    }

    const modifiedEditor = editor.getModifiedEditor();

    // 获取并更新编辑器高度
    const updateHeight = () => {
      const contentHeight = modifiedEditor.getContentHeight();
      if (contentHeight > 0) {
        setEditorHeight(contentHeight);
        setIsHeightStable(true);
      }
    };

    // 初始高度
    requestAnimationFrame(updateHeight);

    // 监听内容高度变化（如 hideUnchangedRegions 折叠）
    contentSizeDisposableRef.current = modifiedEditor.onDidContentSizeChange(updateHeight);

    const handleAddToChat = () => {
      // Truncated mode has incorrect line numbers, disable this feature
      if (activeTruncatedContent?.isTruncated) return;

      const selection = modifiedEditor.getSelection();
      const model = modifiedEditor.getModel();
      if (!model || !selection || selection.isEmpty()) return;

      const code = model.getValueInRange(selection);
      addToChatService.sendCodeToChat({
        filePath: file.path,
        code,
        startLine: selection.startLineNumber,
        endLine: selection.endLineNumber,
      });
    };

    if (!activeTruncatedContent?.isTruncated) {
      addToChatWidgetRef.current = new AddToChatWidget(modifiedEditor, handleAddToChat);
      modifiedEditor.addContentWidget(addToChatWidgetRef.current);
    }

    modifiedEditor.onDidChangeCursorSelection(() => {
      if (activeTruncatedContent?.isTruncated || !addToChatWidgetRef.current) return;

      const selection = modifiedEditor.getSelection();

      if (selection && !selection.isEmpty()) {
        addToChatWidgetRef.current.updatePosition(selection);
      } else {
        addToChatWidgetRef.current.hide();
      }
    });

    modifiedEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => {
      handleAddToChat();
    });
  };

  // When content changes while editor is already mounted, update models imperatively
  // instead of remounting (remounting is expensive: rebuilds Monaco PieceTree + TextLength).
  const lastAppliedHashRef = useRef<string>('');
  const lastAppliedTruncatedRef = useRef<typeof activeTruncatedContent>(null);
  useEffect(() => {
    const editor = editorRef.current as DiffEditorRef | null;
    if (!editor || !shouldMountEditor) return;
    // Avoid loading full content while waiting for debounced truncation to
    // produce a result that matches the current source hashes. Using the raw
    // `truncatedContent` here would allow a stale (older streaming frame)
    // truncation to be applied against newer content.
    if (isVeryLargeFile && !activeTruncatedContent) return;
    const hashUnchanged = lastAppliedHashRef.current === contentHashes.combined;
    const truncatedUnchanged = lastAppliedTruncatedRef.current === activeTruncatedContent;
    if (hashUnchanged && truncatedUnchanged) return;
    lastAppliedHashRef.current = contentHashes.combined;
    lastAppliedTruncatedRef.current = activeTruncatedContent;
    const { originalModel, modifiedModel } = getOrCreateModels();
    editor.setModel({ original: originalModel, modified: modifiedModel });
  }, [contentHashes.combined, shouldMountEditor, activeTruncatedContent, isVeryLargeFile]);

  // 控制编辑器挂载：展开时即挂载，不依赖 isVisible
  // isVisible 仅用于自动展开逻辑，不阻止已展开文件的编辑器挂载
  useEffect(() => {
    if (isExpanded) {
      // 检测编辑器是否已被池驱逐（dispose），如果是则需要重新挂载
      const editorDisposed = editorRef.current && !editorPool.has(file.path);
      if (editorDisposed) {
        (editorRef as React.MutableRefObject<MonacoEditor>).current = null;
        setIsHeightStable(false);
        // 递增挂载版本号，强制 DiffEditor 重新挂载
        setMountVersion(v => v + 1);
      }
      setShouldMountEditor(true);
    } else {
      setShouldMountEditor(false);
      setIsHeightStable(false);
      // 清理 contentSize 监听器
      if (contentSizeDisposableRef.current) {
        contentSizeDisposableRef.current.dispose();
        contentSizeDisposableRef.current = undefined;
      }
      editorPool.release(file.path);
      originalModelRef.current = undefined;
      modifiedModelRef.current = undefined;
      if (addToChatWidgetRef.current) {
        try {
          addToChatWidgetRef.current.dispose();
        } catch (error) {
          console.warn('[DiffFileBlock] Error disposing AddToChatWidget:', error);
        }
        addToChatWidgetRef.current = null;
      }
      (editorRef as React.MutableRefObject<MonacoEditor>).current = null;
    }
  }, [isExpanded, isVisible, file.path, editorPool]);

  // 组件卸载时清理
  useEffect(() => {
    const filePath = file.path;
    const pool = editorPool;
    // Capture inmemory URI for cleanup
    const modifiedUri = monaco.Uri.parse(
      `inmemory://diff-modified/${viewerInstanceId}/${filePath}`,
    ).toString();

    return () => {
      // Unregister from LSP bridge
      monacoLspBridge.unregisterInmemoryFile(modifiedUri);

      // 清理 contentSize 监听器
      if (contentSizeDisposableRef.current) {
        contentSizeDisposableRef.current.dispose();
        contentSizeDisposableRef.current = undefined;
      }

      // 先 dispose Monaco models，再置空 ref
      const originalModel = originalModelRef.current;
      const modifiedModel = modifiedModelRef.current;
      originalModelRef.current = undefined;
      modifiedModelRef.current = undefined;

      const widget = addToChatWidgetRef.current;
      addToChatWidgetRef.current = null;

      // 延迟 dispose 以避免在 React 渲染周期内同步 unmount
      queueMicrotask(() => {
        pool.release(filePath);

        if (originalModel && !originalModel.isDisposed()) {
          try {
            originalModel.dispose();
          } catch (error) {
            console.warn('[DiffFileBlock] Error disposing original model:', error);
          }
        }

        if (modifiedModel && !modifiedModel.isDisposed()) {
          try {
            modifiedModel.dispose();
          } catch (error) {
            console.warn('[DiffFileBlock] Error disposing modified model:', error);
          }
        }

        if (widget) {
          try {
            widget.dispose();
          } catch (error) {
            console.warn('[DiffFileBlock] Error disposing AddToChatWidget:', error);
          }
        }
      });
    };
  }, [key, file.path, editorPool, viewerInstanceId]);

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.updateOptions(effectiveOptions);
    }
  }, [effectiveOptions]);

  const renderDiffEditorBlock = () => {
    if (isSubmoduleFile(file.submoduleStatus)) {
      return (
        <div
          className='flex flex-col items-center justify-center gap-2 bg-default-50 dark:bg-default-100'
          style={{ height: PLACEHOLDER_HEIGHT }}
        >
          <GitBranch size={24} className='text-default-400' />
          <span className='text-default-500 text-xs'>
            <Trans>Submodule changes not shown</Trans>
          </span>
        </div>
      );
    }

    if (file.isBinary) {
      return (
        <div
          className='flex flex-col items-center justify-center gap-2 bg-default-50 dark:bg-default-100'
          style={{ height: PLACEHOLDER_HEIGHT }}
        >
          <FileCode2 size={24} className='text-default-400' />
          <span className='text-default-500 text-xs'>
            <Trans>Binary file not shown</Trans>
          </span>
        </div>
      );
    }

    if (!file.contentLoaded) {
      return (
        <div
          className='flex items-center justify-center bg-white dark:bg-[#1f1f1f]'
          style={{ height: PLACEHOLDER_HEIGHT }}
        >
          {file.contentLoading && (
            <div className='text-sm text-default-400'>
              <Trans>Loading diff…</Trans>
            </div>
          )}
          {file.loadError && <div className='text-sm text-danger-500'>{file.loadError}</div>}
          {!file.contentLoading && !file.loadError && (
            <div className='text-sm text-default-400'>
              <Trans>Click to load</Trans>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        ref={containerRef}
        className='relative bg-background-feed-AI-black-background-v2 transition-opacity duration-150'
        style={{ opacity: isHeightStable ? 1 : 0 }}
      >
        {activeTruncatedContent?.isTruncated && (
          <div className='px-3 py-1 text-[11px] text-default-300 dark:text-default-500 bg-transparent border-b border-clear-50 dark:border-[#333]'>
            <Trans>Showing changed regions only</Trans>
          </div>
        )}
        {shouldMountEditor && !(isVeryLargeFile && !activeTruncatedContent) ? (
          <DiffEditor
            onMount={handleEditorMount}
            key={`${key}-v${mountVersion}`}
            height={`${editorHeight}px`}
            theme={themeName}
            options={effectiveOptions}
          />
        ) : (
          <div className='h-32 flex items-center justify-center text-sm text-default-400'>
            <Trans>Preparing diff viewer…</Trans>
          </div>
        )}
      </div>
    );
  };

  // 计算 content-visibility 的预估高度
  const intrinsicHeight = isExpanded ? editorHeight + HEADER_HEIGHT : HEADER_HEIGHT;

  return (
    <div
      data-file-path={file.path}
      className={`${DIFF_FILE_FRAME_CLASS_NAME} transition-colors duration-300 ${isHighlighted ? 'border-yellow-300 dark:border-yellow-400' : 'border-border-clear-10-6-v2'}`}
      style={{
        contentVisibility: 'auto',
        containIntrinsicSize: `auto ${intrinsicHeight}px`,
      }}
    >
      <DiffFileHeader
        file={file}
        isExpanded={isExpanded}
        onToggleExpansion={onToggleExpansion}
        onOpenFileInEditor={onOpenFileInEditor}
        telemetryPage={telemetryPage}
      />

      {/* Diff Editor - Only show when expanded */}
      {isExpanded && renderDiffEditorBlock()}
    </div>
  );
};

export const DiffFileBlock = observer(DiffFileBlockComponent);
