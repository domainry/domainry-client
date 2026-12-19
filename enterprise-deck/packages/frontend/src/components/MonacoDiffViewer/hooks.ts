import * as monaco from 'monaco-editor';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { appController } from '../../models/AppController';
import { ipcService } from '../../services/IPCService';
import { DiffPreferences, defaultPreferences } from './preferences';
import type { DiffEntry } from './types';

// Hook to manage diff data loading
export const useDiffEntryLoader = (
  params:
    | { type: 'session'; fromCheckpointId: string; toCheckpointId: string }
    | { type: 'sessionFull' },
) => {
  const [diffEntryItems, setDiffEntrys] = useState<DiffEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDiffData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        let diffData: DiffEntry[] = [];

        if (params.type === 'session') {
          const sessionId = appController.activeProject?.activeSession?.id;
          if (!sessionId) {
            throw new Error('No active session found');
          }

          diffData = await ipcService.sessions.getCheckpointDiff(
            sessionId,
            params.fromCheckpointId,
            params.toCheckpointId,
          );
        } else if (params.type === 'sessionFull') {
          const sessionId = appController.activeProject?.activeSession?.id;
          if (!sessionId) {
            throw new Error('No active session found');
          }
          diffData = await ipcService.sessions.getSessionFullDiff(sessionId);
        }

        const processedFiles = diffData.map(file => ({
          ...file,
        }));

        setDiffEntrys(processedFiles);
      } catch (error) {
        console.error('Failed to load diff data:', error);
        setDiffEntrys([]);
        setError(error instanceof Error ? error.message : 'Failed to load diff data');
      } finally {
        setIsLoading(false);
      }
    };

    loadDiffData();
  }, [params]);

  return {
    diffEntryItems,
    setDiffEntrys,
    isLoading,
    error,
  };
};

// export const useDiffEntryLoader = (messageId: number) => {
//   const { diffEntryItems, setDiffEntrys, isLoading, error } = useDiffDataLoader(selectedMessageId);

//   return {
//     diffEntryItems,
//     setDiffEntrys,
//     isLoading,
//     error,
//   };
// };

// Comprehensive hook to manage diff preferences, editor updates, and editor options
export const useDiffEditor = () => {
  const [preferences, setPreferences] = useState<DiffPreferences>(() => {
    const persistedPrefs = appController.settings?.diff;
    return persistedPrefs ? { ...defaultPreferences, ...persistedPrefs } : defaultPreferences;
  });

  /**
   * Update local preferences only (no IPC/persist).
   * Used for initial sync from global config during render/mount.
   */
  const setPreferencesLocal = useCallback((prefs: Partial<DiffPreferences>) => {
    setPreferences(prev => ({ ...prev, ...prefs }));
  }, []);

  const updatePreference = useCallback(
    <K extends keyof DiffPreferences>(key: K, value: DiffPreferences[K]) => {
      setPreferences(prev => ({ ...prev, [key]: value }));

      // Persist to global settings
      appController.updateSettings({
        diff: {
          ...appController.settings?.diff,
          [key]: value,
        },
      });

      // Update editor options dynamically for all editors when preferences change
      const optionsToUpdate: monaco.editor.IDiffEditorOptions = {};

      switch (key) {
        case 'hideUnchangedRegions':
          optionsToUpdate.hideUnchangedRegions = { enabled: value as boolean };
          break;
        case 'viewMode':
          optionsToUpdate.renderSideBySide = value === 'side-by-side';
          optionsToUpdate.useInlineViewWhenSpaceIsLimited = value === 'side-by-side' ? false : true;
          optionsToUpdate.renderSideBySideInlineBreakpoint =
            value === 'side-by-side' ? 0 : undefined;
          break;
        case 'fontSize':
          optionsToUpdate.fontSize = value as number;
          break;
        case 'showMinimap':
          optionsToUpdate.minimap = { enabled: value as boolean };
          break;
        case 'wordWrap':
          optionsToUpdate.wordWrap = value ? 'on' : 'off';
          optionsToUpdate.diffWordWrap = value ? 'on' : 'off';
          break;
        case 'renderWhitespace':
          optionsToUpdate.renderWhitespace = value as
            | 'none'
            | 'boundary'
            | 'selection'
            | 'trailing'
            | 'all';
          break;
        case 'ignoreTrimWhitespace':
          optionsToUpdate.ignoreTrimWhitespace = value as boolean;
          break;
        case 'showLineNumbers':
          optionsToUpdate.lineNumbers = value ? 'on' : 'off';
          break;
        case 'smoothScrolling':
          optionsToUpdate.smoothScrolling = value as boolean;
          break;
        case 'mouseWheelZoom':
          optionsToUpdate.mouseWheelZoom = value as boolean;
          break;
        case 'stickyScroll':
          optionsToUpdate.stickyScroll = { enabled: value as boolean, maxLineCount: 5 };
          break;
        case 'bracketPairColorization':
          optionsToUpdate.bracketPairColorization = {
            enabled: value as boolean,
            independentColorPoolPerBracketType: true,
          };
          break;
      }
    },
    [],
  );

  // Build common diff editor options from preferences
  const diffEditorOptions = useMemo<monaco.editor.IDiffEditorOptions>(
    () => ({
      readOnly: true,
      renderSideBySide: preferences.viewMode === 'side-by-side',
      useInlineViewWhenSpaceIsLimited: preferences.viewMode === 'side-by-side' ? false : true,
      renderSideBySideInlineBreakpoint: preferences.viewMode === 'side-by-side' ? 0 : undefined,
      fontSize: preferences.fontSize,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: preferences.wordWrap ? 'on' : 'off',
      renderWhitespace: preferences.renderWhitespace,
      renderLineHighlight: 'all',
      scrollbar: {
        vertical: 'visible',
        horizontal: 'visible',
        useShadows: false,
        verticalScrollbarSize: 4,
        horizontalScrollbarSize: 4,
        alwaysConsumeMouseWheel: false,
      },
      diffWordWrap: preferences.wordWrap ? 'on' : 'off',
      ignoreTrimWhitespace: preferences.ignoreTrimWhitespace,
      renderIndicators: true,
      originalEditable: false,
      automaticLayout: true,
      hideUnchangedRegions: {
        enabled: preferences.hideUnchangedRegions,
      },
      lineNumbers: preferences.showLineNumbers ? 'on' : 'off',
      folding: true,
      hover: { enabled: false },
      quickSuggestions: false,
      parameterHints: { enabled: false },
      suggestOnTriggerCharacters: false,
      acceptSuggestionOnEnter: 'off',
      suggest: {
        showWords: false,
      },
      codeLens: false,
      guides: {
        indentation: true,
      },
      occurrencesHighlight: 'multiFile',
      selectionHighlight: true,
      lineDecorationsWidth: 10,
      renderLineHighlightOnlyWhenFocus: false,
      smoothScrolling: preferences.smoothScrolling,
      renderOverviewRuler: false,
      overviewRulerLanes: 0,
      overviewRulerBorder: false,
      mouseWheelZoom: preferences.mouseWheelZoom,
      stickyScroll: {
        enabled: preferences.stickyScroll,
        maxLineCount: 5,
      },
      colorDecorators: false,
      links: false,
      bracketPairColorization: {
        enabled: preferences.bracketPairColorization,
        independentColorPoolPerBracketType: true,
      },
      inlayHints: { enabled: 'off' },
      unicodeHighlight: {
        ambiguousCharacters: false,
      },
      diffAlgorithm: 'legacy',
      maxComputationTime: 2000,
    }),
    [preferences],
  );

  // 大文件降级配置：禁用昂贵特性以提升性能
  const largeDiffEditorOptions = useMemo<monaco.editor.IDiffEditorOptions>(
    () => ({
      ...diffEditorOptions,
      folding: false,
      minimap: { enabled: false },
      bracketPairColorization: { enabled: false },
      stickyScroll: { enabled: false },
      guides: { indentation: false },
      occurrencesHighlight: 'off',
      selectionHighlight: false,
      renderWhitespace: 'none',
      maxComputationTime: 5000,
    }),
    [diffEditorOptions],
  );

  return {
    preferences,
    setPreferencesLocal,
    updatePreference,
    diffEditorOptions,
    largeDiffEditorOptions,
  };
};

interface StickyHeaderVisibilityResult {
  currentTopFile: DiffEntry | undefined;
  shouldShowStickyHeader: boolean;
  handleItemsRendered: (params: { visibleStartIndex: number }) => void;
  handleScroll: (params: { scrollOffset: number }) => void;
}

/**
 * useStickyHeaderVisibility
 *
 * - 管理虚拟滚动列表顶部文件的 sticky header 展示逻辑
 * - 基于滚动偏移量判断是否显示 sticky header
 * - 当滚动偏移量超过 header 高度时显示 sticky header
 */
export const useStickyHeaderVisibility = (
  diffEntries: DiffEntry[],
  expandedFiles: Set<string>,
): StickyHeaderVisibilityResult => {
  const [currentTopFileIndex, setCurrentTopFileIndex] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);

  const handleItemsRendered = useCallback(
    ({ visibleStartIndex }: { visibleStartIndex: number }) => {
      setCurrentTopFileIndex(visibleStartIndex);
    },
    [],
  );

  const handleScroll = useCallback(({ scrollOffset: offset }: { scrollOffset: number }) => {
    setScrollOffset(offset);
  }, []);

  const currentTopFile = diffEntries[currentTopFileIndex];

  // ControlBar 高度 + 文件头高度的阈值,避免与 ControlBar 重叠
  const CONTROL_BAR_HEIGHT = 36;
  const FILE_HEADER_HEIGHT = 40;
  const SCROLL_THRESHOLD = CONTROL_BAR_HEIGHT + FILE_HEADER_HEIGHT;

  // 当滚动偏移量超过阈值且顶部文件已展开时显示 sticky header
  const shouldShowStickyHeader = Boolean(
    currentTopFile && expandedFiles.has(currentTopFile.path) && scrollOffset > SCROLL_THRESHOLD,
  );

  return {
    currentTopFile,
    shouldShowStickyHeader,
    handleItemsRendered,
    handleScroll,
  };
};
