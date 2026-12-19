/**
 * Monaco diff viewer using native scrolling and a bounded editor pool.
 * IntersectionObserver tracks visible files while the browser owns layout height.
 */

import { throttle } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import * as monaco from 'monaco-editor';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { appController } from '../../models/AppController';
import '../../monaco-worker';
import { DiffEditorPoolService } from '../../services/DiffEditorPoolService';
import { ControlBar } from './ControlBar';
import { DiffFileBlock } from './DiffFileBlock';
import { useDiffEditor } from './hooks';
import { useViewStatePersistence } from './hooks/useViewStatePersistence';
import type { EditorPanelPage } from './logEditorPanel';
import { logEditorPanelDisplay } from './logEditorPanel';
import './MonacoDiffViewer.css';
import { StickyHeader } from './StickyHeader';
import type { DiffEntry } from './types';

let instanceCounter = 0;

const AUTO_EXPAND_MAX_FILE_COUNT = 8;
const AUTO_EXPAND_DELAY = 300;
const EDITOR_POOL_SIZE = 10;

// 渐进式渲染配置
const INITIAL_RENDER_COUNT = 20;
const LOAD_MORE_COUNT = 20;
// 越大越影响性能，越小越影响用户体验
const LOAD_MORE_THRESHOLD = 1200;

export interface MonacoDiffViewerProps {
  diffEntries: DiffEntry[];
  /** Project ID for LSP routing (defaults to activeProject.id) */
  projectId?: number;
  isLoading?: boolean;
  error?: string | null;
  onLoadFileContent?: (filePath: string) => void;
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  revealIntent?: number;
  isDarkMode?: boolean;
  onOpenFileInEditor?: (path: string) => void;
  onOpenInEditor?: () => void;
  viewStateId?: string;
  onClearRevealTarget?: () => void;
  loadingProgress?: number;
  telemetryPage?: EditorPanelPage;
}

export const MonacoDiffViewer: React.FC<MonacoDiffViewerProps> = observer(
  ({
    diffEntries,
    projectId: projectIdProp,
    isLoading = false,
    error = null,
    onLoadFileContent,
    targetFile,
    targetLine,
    isDarkMode: isDarkModeProp,
    onOpenFileInEditor,
    onOpenInEditor,
    targetLineEnd,
    revealIntent = 0,
    viewStateId,
    onClearRevealTarget,
    loadingProgress,
    telemetryPage,
  }) => {
    const instanceId = useMemo(() => `viewer-${++instanceCounter}`, []);

    useEffect(() => {
      if (telemetryPage) {
        logEditorPanelDisplay({ page: telemetryPage });
      }
    }, [telemetryPage]);
    // Use provided projectId or fallback to activeProject
    const projectId = projectIdProp ?? appController.activeProject?.id;

    const [isFullscreen, setIsFullscreen] = useState(false);
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const scrollOffsetRef = useRef(0);
    const expandTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);

    // 可见文件集合（由 IntersectionObserver 维护）
    const [visibleFiles, setVisibleFiles] = useState<Set<string>>(new Set());

    // 当前顶部文件（用于 StickyHeader）
    const [currentTopFile, setCurrentTopFile] = useState<DiffEntry | undefined>();

    // 高亮文件（跳转时高亮 1 秒后渐进消失）
    const [highlightedFile, setHighlightedFile] = useState<string | null>(null);
    const highlightTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);

    // 用户是否已开始滚动（用于取消自动跳转）
    const userHasScrolledRef = useRef(false);

    // 渐进式渲染：已渲染的文件数量
    const [renderedCount, setRenderedCount] = useState(INITIAL_RENDER_COUNT);

    // 编辑器对象池
    const editorPoolRef = useRef<DiffEditorPoolService | undefined>(undefined);
    if (!editorPoolRef.current) {
      editorPoolRef.current = new DiffEditorPoolService(EDITOR_POOL_SIZE, filePath => {
        console.debug(`[DiffEditorPoolService] Recycled editor for: ${filePath}`);
      });
    }

    const allowAutoExpand = useMemo(
      () => diffEntries.length <= AUTO_EXPAND_MAX_FILE_COUNT,
      [diffEntries.length],
    );

    const filePaths = useMemo(() => diffEntries.map(e => e.path), [diffEntries]);

    const getScrollOffset = useCallback(() => {
      return scrollOffsetRef.current;
    }, []);

    const {
      expandedFiles,
      userCollapsedFiles,
      activeFilePath: _activeFilePath,
      pendingScrollOffset,
      isLoaded: viewStateLoaded,
      hasActiveReveal,
      searchQuery,
      setExpandedFiles,
      setUserCollapsedFiles,
      setActiveFilePath,
      setSearchQuery,
      clearPendingScrollOffset,
      clearActiveReveal,
    } = useViewStatePersistence({
      viewStateId,
      filePaths,
      allowAutoExpand,
      targetFile,
      revealIntent,
      getScrollOffset,
    });

    const [isDarkMode, setIsDarkMode] = useState(
      isDarkModeProp ?? document.documentElement.classList.contains('dark'),
    );

    const {
      preferences,
      setPreferencesLocal,
      updatePreference,
      diffEditorOptions,
      largeDiffEditorOptions,
    } = useDiffEditor();

    const filteredDiffEntries = useMemo(() => {
      if (!searchQuery.trim()) {
        return diffEntries;
      }
      const lowerQuery = searchQuery.toLowerCase();
      return diffEntries.filter(entry => entry.path.toLowerCase().includes(lowerQuery));
    }, [diffEntries, searchQuery]);

    // 渐进式渲染：实际显示的文件列表
    const displayedEntries = useMemo(() => {
      return filteredDiffEntries.slice(0, renderedCount);
    }, [filteredDiffEntries, renderedCount]);

    // 搜索或数据变化时重置渲染数量
    useEffect(() => {
      setRenderedCount(INITIAL_RENDER_COUNT);
    }, [searchQuery, diffEntries]);

    useEffect(() => {
      if (!targetFile) return;

      const targetIndex = filteredDiffEntries.findIndex(file => {
        if (file.path === targetFile) return true;
        if (file.path.endsWith(targetFile)) return true;
        if (targetFile.endsWith(file.path)) return true;
        return false;
      });

      if (targetIndex < renderedCount) return;

      setRenderedCount(Math.min(targetIndex + 1, filteredDiffEntries.length));
    }, [targetFile, filteredDiffEntries, renderedCount]);

    // 检测容器是否填满，不满则继续加载
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container || renderedCount >= filteredDiffEntries.length) {
        return;
      }

      const checkAndLoadMore = () => {
        const { scrollHeight, clientHeight } = container;
        // 如果内容高度不足以填满容器（无法滚动），则加载更多
        if (scrollHeight <= clientHeight + LOAD_MORE_THRESHOLD) {
          setRenderedCount(prev => Math.min(prev + LOAD_MORE_COUNT, filteredDiffEntries.length));
        }
      };

      // 延迟检测，等待 DOM 渲染
      const timer = setTimeout(checkAndLoadMore, 150);
      return () => clearTimeout(timer);
    }, [renderedCount, filteredDiffEntries.length]);

    // 切换文件展开/折叠状态
    const toggleFileExpansion = useCallback(
      (filePath: string, desiredState?: boolean) => {
        setActiveFilePath(filePath);

        const wasExpanded = expandedFiles.has(filePath);
        const targetExpanded = typeof desiredState === 'boolean' ? desiredState : !wasExpanded;

        setExpandedFiles(prev => {
          const next = new Set(prev);
          if (targetExpanded) {
            next.add(filePath);
          } else {
            next.delete(filePath);
          }
          return next;
        });

        setUserCollapsedFiles(prev => {
          const next = new Set(prev);
          if (targetExpanded) {
            next.delete(filePath);
          } else {
            next.add(filePath);
          }
          return next;
        });

        // 折叠时，如果是当前 StickyHeader 显示的文件，清除它
        if (!targetExpanded && currentTopFile?.path === filePath) {
          setCurrentTopFile(undefined);
        }

        if (targetExpanded) {
          const file = diffEntries.find(f => f.path === filePath);
          if (file && !file.contentLoaded && !file.contentLoading && onLoadFileContent) {
            onLoadFileContent(filePath);
          }
        }
      },
      [
        diffEntries,
        expandedFiles,
        onLoadFileContent,
        setExpandedFiles,
        setUserCollapsedFiles,
        setActiveFilePath,
        currentTopFile,
      ],
    );

    // IntersectionObserver ref，用于正确管理生命周期
    const observerRef = useRef<IntersectionObserver | undefined>(undefined);

    // IntersectionObserver：检测可见性并触发自动展开
    useEffect(() => {
      const container = scrollContainerRef.current;
      if (!container) {
        return;
      }

      // 清理旧的 observer
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = undefined;
      }

      // 延迟执行，等待 DOM 渲染完成
      const timer = setTimeout(() => {
        const blocks = container.querySelectorAll('[data-file-path]');

        if (blocks.length === 0) {
          return;
        }

        const observer = new IntersectionObserver(
          entries => {
            const updates: { path: string; isVisible: boolean }[] = [];

            entries.forEach(entry => {
              const filePath = (entry.target as HTMLElement).dataset.filePath;
              if (filePath) {
                updates.push({ path: filePath, isVisible: entry.isIntersecting });
              }
            });

            if (updates.length > 0) {
              setVisibleFiles(prev => {
                const next = new Set(prev);
                updates.forEach(({ path, isVisible }) => {
                  if (isVisible) {
                    next.add(path);
                  } else {
                    next.delete(path);
                  }
                });
                return next;
              });
            }
          },
          {
            root: container,
            rootMargin: '100px 0px',
            threshold: 0,
          },
        );

        blocks.forEach(block => observer.observe(block));
        observerRef.current = observer;
      }, 100);

      return () => {
        clearTimeout(timer);
        if (observerRef.current) {
          observerRef.current.disconnect();
          observerRef.current = undefined;
        }
      };
    }, [displayedEntries]);

    // 自动展开可见文件
    useEffect(() => {
      if (!allowAutoExpand || !viewStateLoaded || hasActiveReveal) {
        return;
      }

      clearTimeout(expandTimerRef.current);
      expandTimerRef.current = setTimeout(() => {
        setExpandedFiles(prev => {
          const toAdd: string[] = [];

          visibleFiles.forEach(path => {
            if (!prev.has(path) && !userCollapsedFiles.has(path)) {
              toAdd.push(path);
            }
          });

          if (toAdd.length === 0) return prev;

          const next = new Set(prev);
          toAdd.forEach(path => next.add(path));
          return next;
        });
      }, AUTO_EXPAND_DELAY);

      return () => clearTimeout(expandTimerRef.current);
    }, [
      visibleFiles,
      allowAutoExpand,
      viewStateLoaded,
      hasActiveReveal,
      userCollapsedFiles,
      setExpandedFiles,
    ]);

    // 同步可见文件集合到对象池，用于优化驱逐策略
    useEffect(() => {
      editorPoolRef.current?.updateVisibleFiles(visibleFiles);
    }, [visibleFiles]);

    // 触发可见文件的内容加载
    useEffect(() => {
      if (!onLoadFileContent) return;

      visibleFiles.forEach(path => {
        const file = diffEntries.find(f => f.path === path);
        if (file && !file.contentLoaded && !file.contentLoading) {
          onLoadFileContent(path);
        }
      });
    }, [visibleFiles, diffEntries, onLoadFileContent]);

    // 恢复滚动位置
    useEffect(() => {
      if (pendingScrollOffset !== null && scrollContainerRef.current) {
        const offset = pendingScrollOffset;
        requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = offset;
          }
          clearPendingScrollOffset();
        });
      }
    }, [pendingScrollOffset, clearPendingScrollOffset, viewStateLoaded]);

    // 顶部文件计算逻辑（使用 ref 避免节流函数重建）
    const updateTopFileLogicRef = useRef<((container: HTMLDivElement) => void) | undefined>(
      undefined,
    );
    updateTopFileLogicRef.current = (container: HTMLDivElement) => {
      const blocks = container.querySelectorAll('[data-file-path]');
      let topFile: DiffEntry | undefined;
      let topFileBlock: Element | undefined;
      const containerRect = container.getBoundingClientRect();
      for (const block of Array.from(blocks)) {
        const rect = block.getBoundingClientRect();
        if (rect.top <= containerRect.top + 50) {
          const filePath = (block as HTMLElement).dataset.filePath;
          const file = filteredDiffEntries.find(f => f.path === filePath);
          if (file && expandedFiles.has(file.path)) {
            topFile = file;
            topFileBlock = block;
          }
        }
      }

      let shouldShowSticky = false;
      if (topFileBlock && topFile) {
        const rect = topFileBlock.getBoundingClientRect();
        shouldShowSticky = rect.top < containerRect.top - 10;
      }
      setCurrentTopFile(shouldShowSticky ? topFile : undefined);
    };

    // 节流的顶部文件计算函数（200ms，只创建一次）
    const updateTopFile = useMemo(
      () =>
        throttle((container: HTMLDivElement) => {
          updateTopFileLogicRef.current?.(container);
        }, 200),
      [],
    );

    // 处理滚动事件
    const handleScroll = useCallback(
      (e: React.UIEvent<HTMLDivElement>) => {
        if (hasActiveReveal) {
          userHasScrolledRef.current = true;
          clearActiveReveal();
          onClearRevealTarget?.();
        }

        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        scrollOffsetRef.current = scrollTop;

        if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_THRESHOLD) {
          setRenderedCount(prev => Math.min(prev + LOAD_MORE_COUNT, filteredDiffEntries.length));
        }

        updateTopFile(e.currentTarget);
      },
      [
        filteredDiffEntries.length,
        hasActiveReveal,
        clearActiveReveal,
        onClearRevealTarget,
        updateTopFile,
      ],
    );

    // 清理节流函数
    useEffect(() => {
      return () => {
        updateTopFile.cancel();
      };
    }, [updateTopFile]);

    // 清理
    useEffect(() => {
      const currentInstanceId = instanceId;
      const pool = editorPoolRef.current;

      return () => {
        clearTimeout(expandTimerRef.current);
        clearTimeout(highlightTimerRef.current);
        pool?.dispose();

        // 清理 Monaco 模型
        setTimeout(() => {
          const allModels = monaco.editor.getModels();
          const modelsToDispose = allModels.filter(model => {
            const uri = model.uri.toString();
            return uri.includes(`/${currentInstanceId}/`);
          });

          modelsToDispose.forEach(model => {
            if (!model.isDisposed()) {
              try {
                model.dispose();
              } catch (error) {
                console.warn('[MonacoDiffViewer] Error disposing model:', error);
              }
            }
          });

          if (modelsToDispose.length > 0) {
            console.debug(
              `[MonacoDiffViewer] Cleaned up ${modelsToDispose.length} models for instance ${currentInstanceId}`,
            );
          }
        }, 200);
      };
    }, [instanceId]);

    // 主题监听
    useEffect(() => {
      const checkTheme = () => {
        const isDark = document.documentElement.classList.contains('dark');
        setIsDarkMode(isDarkModeProp ?? isDark);
      };

      checkTheme();

      const observer = new MutationObserver(checkTheme);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });

      return () => observer.disconnect();
    }, [isDarkModeProp]);

    // 跳转到目标文件
    useEffect(() => {
      if (!hasActiveReveal || !targetFile) {
        return;
      }

      // 重置用户滚动标记
      userHasScrolledRef.current = false;

      const targetElement = scrollContainerRef.current?.querySelector(
        `[data-file-path="${targetFile}"], [data-file-path$="${targetFile}"]`,
      );

      if (targetElement && scrollContainerRef.current) {
        const timer = setTimeout(() => {
          // 如果用户已经开始滚动，取消自动跳转
          if (userHasScrolledRef.current) {
            return;
          }

          const container = scrollContainerRef.current;
          if (container) {
            // 计算相对于滚动容器的正确偏移
            const elementRect = targetElement.getBoundingClientRect();
            const containerRect = container.getBoundingClientRect();
            const relativeTop = elementRect.top - containerRect.top + container.scrollTop;
            container.scrollTop = relativeTop;
          }

          // 设置高亮
          setHighlightedFile(targetFile);
          clearTimeout(highlightTimerRef.current);
          highlightTimerRef.current = setTimeout(() => {
            setHighlightedFile(null);
          }, 1000);

          clearActiveReveal();
          onClearRevealTarget?.();
        }, 200);

        return () => clearTimeout(timer);
      }
    }, [hasActiveReveal, targetFile, clearActiveReveal, onClearRevealTarget]);

    const expandedCount = expandedFiles.size;

    const viewerContent = (
      <div className='flex flex-col h-full w-full bg-background-deck-module-background-v2'>
        {/* Toolbar */}
        <div className='px-3 py-1.5 bg-transparent min-h-[36px] gap-3'>
          <ControlBar
            diffEntryItems={diffEntries}
            isFullscreen={isFullscreen}
            setIsFullscreen={setIsFullscreen}
            preferences={preferences}
            updatePreference={updatePreference}
            setPreferencesLocal={setPreferencesLocal}
            onOpenInEditor={onOpenInEditor}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onCollapseAll={() => {
              setExpandedFiles(new Set());
              setUserCollapsedFiles(new Set(diffEntries.map(file => file.path)));
            }}
            onExpandAll={() => {
              setExpandedFiles(new Set(filteredDiffEntries.map(f => f.path)));
              setUserCollapsedFiles(new Set());
            }}
            expandedCount={expandedCount}
            totalCount={diffEntries.length}
            autoCollapseActive={!allowAutoExpand && diffEntries.length > 0}
            loadingProgress={loadingProgress}
            telemetryPage={telemetryPage}
          />
        </div>

        {error ? (
          <div className='flex flex-col items-center justify-center h-full p-6'>
            <div className='text-center max-w-md'>
              <p className='text-warning-500 font-semibold mb-2'>Failed to load diff</p>
              <pre className='text-sm text-default-400 bg-default-100 dark:bg-default-800 p-3 rounded-md max-w-full max-h-40 overflow-auto font-mono text-left whitespace-pre-wrap break-words'>
                {error}
              </pre>
            </div>
          </div>
        ) : null}

        {!isLoading && diffEntries.length === 0 ? (
          <div className='flex flex-col items-center justify-center flex-1'>
            <p className='text-default-500'>No changes to display</p>
          </div>
        ) : !isLoading && filteredDiffEntries.length === 0 && searchQuery ? (
          <div className='flex flex-col items-center justify-center flex-1'>
            <p className='text-default-500'>No files match &quot;{searchQuery}&quot;</p>
          </div>
        ) : (
          <div className='relative flex-1'>
            <StickyHeader
              currentTopFile={currentTopFile}
              onToggleExpansion={toggleFileExpansion}
              onOpenFileInEditor={onOpenInEditor}
              telemetryPage={telemetryPage}
            />
            <div
              ref={scrollContainerRef}
              className='absolute inset-0 overflow-y-auto px-3'
              onScroll={handleScroll}
            >
              <div className='space-y-3 pb-[100vh]'>
                {displayedEntries.map(file => {
                  const isTargetFile =
                    targetFile &&
                    (file.path === targetFile ||
                      file.path.endsWith(targetFile) ||
                      targetFile.endsWith(file.path));

                  return (
                    <DiffFileBlock
                      key={file.path}
                      file={file}
                      projectId={projectId}
                      viewerInstanceId={instanceId}
                      isDarkMode={isDarkMode}
                      isExpanded={expandedFiles.has(file.path)}
                      isVisible={visibleFiles.has(file.path)}
                      onToggleExpansion={toggleFileExpansion}
                      onOpenFileInEditor={onOpenFileInEditor}
                      diffEditorOptions={diffEditorOptions}
                      largeDiffEditorOptions={largeDiffEditorOptions}
                      targetLine={isTargetFile ? targetLine : undefined}
                      targetLineEnd={isTargetFile ? targetLineEnd : undefined}
                      isHighlighted={highlightedFile === file.path}
                      editorPool={editorPoolRef.current!}
                      telemetryPage={telemetryPage}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );

    // Fullscreen mode
    if (isFullscreen) {
      const container = document.getElementById('session-layout-area');
      if (container) {
        return createPortal(
          <div className='absolute inset-0 z-[19] bg-[rgba(245,245,245,1)] dark:bg-[rgba(22,22,24,1)]'>
            {viewerContent}
          </div>,
          container,
        );
      }

      return (
        <div className='fixed inset-0 z-[9999] bg-[rgba(245,245,245,0)] dark:bg-[rgba(22,22,24,0)]'>
          {viewerContent}
        </div>
      );
    }

    return viewerContent;
  },
);

MonacoDiffViewer.displayName = 'MonacoDiffViewer';
