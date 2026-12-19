/**
 * useViewStatePersistence - 管理 DiffViewer 视图状态持久化
 *
 * 职责：
 * - 根据 viewStateId 加载/保存视图状态（展开文件、滚动位置、激活文件）
 * - 提供默认展开逻辑（首次打开时自动展开前 N 个文件）
 * - 处理 targetFile 跳转优先级（跳转时跳过持久化恢复）
 * - 与 diffViewerPersistenceService 交互
 *
 * 设计原则：
 * - 使用 filePaths 字符串指纹而非 diffEntries 引用作为依赖，避免频繁触发
 * - targetFile 跳转优先于持久化恢复
 * - 拆分 useEffect，按意图分离加载/验证/保存逻辑
 * - 只在组件卸载时保存状态，避免状态变化时重复保存
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { diffViewerPersistenceService } from '../../../services/diffViewer';

export interface UseViewStatePersistenceOptions {
  viewStateId?: string;
  filePaths: string[];
  allowAutoExpand: boolean;
  autoExpandCount?: number;
  targetFile?: string;
  revealIntent?: number;
  getScrollOffset?: () => number;
}

export interface UseViewStatePersistenceResult {
  expandedFiles: Set<string>;
  userCollapsedFiles: Set<string>;
  activeFilePath: string | null;
  pendingScrollOffset: number | null;
  isLoaded: boolean;
  hasActiveReveal: boolean;
  searchQuery: string;

  setExpandedFiles: React.Dispatch<React.SetStateAction<Set<string>>>;
  setUserCollapsedFiles: React.Dispatch<React.SetStateAction<Set<string>>>;
  setActiveFilePath: (path: string | null) => void;
  setSearchQuery: (query: string) => void;
  clearPendingScrollOffset: () => void;
  clearActiveReveal: () => void;
}

const findMatchingFilePath = (filePaths: string[], targetFile: string): string | undefined => {
  return filePaths.find(path => {
    if (path === targetFile) return true;
    if (path.endsWith(targetFile)) return true;
    if (targetFile.endsWith(path)) return true;
    return false;
  });
};

export const useViewStatePersistence = (
  options: UseViewStatePersistenceOptions,
): UseViewStatePersistenceResult => {
  const {
    viewStateId,
    filePaths,
    allowAutoExpand,
    autoExpandCount = 2,
    targetFile,
    revealIntent = 0,
    getScrollOffset,
  } = options;

  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [userCollapsedFiles, setUserCollapsedFiles] = useState<Set<string>>(new Set());
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [pendingScrollOffset, setPendingScrollOffset] = useState<number | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasActiveReveal, setHasActiveReveal] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const lastViewStateIdRef = useRef<string | undefined>(undefined);
  const lastRevealIntentRef = useRef<number>(0);

  const expandedFilesRef = useRef<Set<string>>(expandedFiles);
  const activeFilePathRef = useRef<string | null>(activeFilePath);
  const searchQueryRef = useRef<string>(searchQuery);
  const viewStateIdRef = useRef<string | undefined>(viewStateId);
  const getScrollOffsetRef = useRef(getScrollOffset);
  const isLoadedRef = useRef(isLoaded);

  expandedFilesRef.current = expandedFiles;
  activeFilePathRef.current = activeFilePath;
  searchQueryRef.current = searchQuery;
  viewStateIdRef.current = viewStateId;
  getScrollOffsetRef.current = getScrollOffset;
  isLoadedRef.current = isLoaded;

  const filePathsKey = useMemo(() => filePaths.join('\n'), [filePaths]);

  const clearPendingScrollOffset = useCallback(() => {
    setPendingScrollOffset(null);
  }, []);

  const clearActiveReveal = useCallback(() => {
    setHasActiveReveal(false);
  }, []);

  useEffect(() => {
    const isRevealIntentChanged = revealIntent !== lastRevealIntentRef.current;
    const isViewStateIdChanged = viewStateId !== lastViewStateIdRef.current;
    const isFirstMount = lastViewStateIdRef.current === undefined;

    if (isRevealIntentChanged) {
      lastRevealIntentRef.current = revealIntent;
    }

    if (isViewStateIdChanged) {
      lastViewStateIdRef.current = viewStateId;
    }

    // 首次挂载时也需要加载持久化数据
    if (!isFirstMount && !isViewStateIdChanged && !isRevealIntentChanged) {
      return;
    }

    if (targetFile && isRevealIntentChanged) {
      const matchedPath = findMatchingFilePath(filePaths, targetFile);

      if (matchedPath) {
        setExpandedFiles(prev => {
          const next = new Set(prev);
          next.add(matchedPath);
          return next;
        });
        setActiveFilePath(matchedPath);
        setHasActiveReveal(true);
        setPendingScrollOffset(null);
        setIsLoaded(true);

        console.debug(
          `[useViewStatePersistence] 跳转模式: targetFile=${targetFile}，匹配=${matchedPath}`,
        );
        return;
      }
    }

    if (!isViewStateIdChanged) {
      return;
    }

    setIsLoaded(false);
    setExpandedFiles(new Set());
    setUserCollapsedFiles(new Set());
    setActiveFilePath(null);
    setPendingScrollOffset(null);
    setHasActiveReveal(false);
    setSearchQuery('');

    if (!viewStateId) {
      if (allowAutoExpand && filePaths.length > 0) {
        const initial = new Set<string>();
        const count = Math.min(filePaths.length, autoExpandCount);
        for (let i = 0; i < count; i++) {
          initial.add(filePaths[i]);
        }
        setExpandedFiles(initial);
      }
      setIsLoaded(true);
      return;
    }

    void diffViewerPersistenceService.loadState(viewStateId).then(savedState => {
      if (savedState) {
        const validExpandedFiles = savedState.expandedFiles.filter(path =>
          filePaths.includes(path),
        );
        setExpandedFiles(new Set(validExpandedFiles));

        const collapsedFiles = filePaths.filter(path => !validExpandedFiles.includes(path));
        setUserCollapsedFiles(new Set(collapsedFiles));

        if (savedState.activeFilePath && filePaths.includes(savedState.activeFilePath)) {
          setActiveFilePath(savedState.activeFilePath);
        }

        setPendingScrollOffset(savedState.scrollOffset);
        setSearchQuery(savedState.searchQuery ?? '');
      } else {
        if (allowAutoExpand && filePaths.length > 0) {
          const initial = new Set<string>();
          const count = Math.min(filePaths.length, autoExpandCount);
          for (let i = 0; i < count; i++) {
            initial.add(filePaths[i]);
          }
          setExpandedFiles(initial);
        }
      }

      setIsLoaded(true);
    });
  }, [
    viewStateId,
    filePathsKey,
    allowAutoExpand,
    autoExpandCount,
    targetFile,
    revealIntent,
    filePaths,
  ]);

  useEffect(() => {
    if (!isLoaded || filePaths.length === 0) return;

    setExpandedFiles(prev => {
      const filtered = new Set([...prev].filter(p => filePaths.includes(p)));
      if (filtered.size === prev.size) return prev;
      return filtered;
    });

    setUserCollapsedFiles(prev => {
      const filtered = new Set([...prev].filter(p => filePaths.includes(p)));
      if (filtered.size === prev.size) return prev;
      return filtered;
    });

    if (activeFilePath && !filePaths.includes(activeFilePath)) {
      setActiveFilePath(null);
    }
  }, [filePathsKey, isLoaded, filePaths, activeFilePath]);

  useEffect(() => {
    return () => {
      // 如果还没加载完成，不保存（避免覆盖正确的持久化数据）
      if (!isLoadedRef.current) return;

      const currentViewStateId = viewStateIdRef.current;
      if (!currentViewStateId) return;

      const scrollOffset = getScrollOffsetRef.current?.() ?? 0;

      void diffViewerPersistenceService.saveState(currentViewStateId, {
        scrollOffset,
        expandedFiles: Array.from(expandedFilesRef.current),
        activeFilePath: activeFilePathRef.current,
        searchQuery: searchQueryRef.current,
      });
    };
  }, []);

  return {
    expandedFiles,
    userCollapsedFiles,
    activeFilePath,
    pendingScrollOffset,
    isLoaded,
    hasActiveReveal,
    searchQuery,
    setExpandedFiles,
    setUserCollapsedFiles,
    setActiveFilePath,
    setSearchQuery,
    clearPendingScrollOffset,
    clearActiveReveal,
  };
};
