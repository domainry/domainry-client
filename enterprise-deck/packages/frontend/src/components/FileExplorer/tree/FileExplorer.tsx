import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { Button, cn } from '@verdent/design';
import {
  Collapse3Icon,
  Document2Icon,
  DocumentAddIcon,
  Folder3Icon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import { ServiceProvider, useService } from '@verdent/service-store-sdk';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { type NodeApi, Tree, type TreeApi } from 'react-arborist';
import { useDragDropManager } from 'react-dnd';
import AutoSizer from 'react-virtualized-auto-sizer';
import ErrorBoundary from '@/components/ErrorBoundary';
import { logEditorPanelClick } from '@/components/MonacoDiffViewer/logEditorPanel';
import { logExplorerClick } from '@/components/ProjectPage/SessionLayout/logExplorer';
import { toastController } from '@/components/Toast';
import {
  ARBORIST_ADAPTER,
  ArboristAdapter,
  createSearchTreeOverlay,
  type TreeData,
} from '../../../adapters/fileExplorer';
import { appController } from '../../../models/AppController';
import type { ExplorerItem } from '../../../models/fileExplorer/explorerItem';
import { FileExplorerStore } from '../../../models/fileExplorer/FileExplorerStore';
import { URI } from '../../../platform/common/uri';
import { ensureFileExplorerServicesRegistered } from '../../../services/fileExplorer';
import { ExplorerService } from '../../../services/fileExplorer/explorerService';
import { FileExplorerInitService } from '../../../services/fileExplorer/initService';
import { ipcService } from '../../../services/IPCService';
import { extractProjectName } from '../../../utils/file';
import { normalizePathForComparison } from '../../../utils/filePath';
import { getPlatformShortcutModifiers } from '../../../utils/platform';
import { useAddToChat } from '../../AddToChat';
import type { FileExplorerProps, FileExplorerRef } from '../types';
import { FileTreeNode } from './FileTreeNode';

ensureFileExplorerServicesRegistered();

const TREE_INDENT = 17.5;

// Fallback UI when file explorer fails to load after retries
const FileExplorerErrorFallback = ({ retry, error }: { retry: () => void; error?: Error }) => {
  useLingui();
  return (
    <div className='flex items-center justify-center h-full w-full flex-1 text-default-500'>
      <div className='text-center'>
        <div className='text-lg mb-2'>
          <Trans>Error</Trans>
        </div>
        <div className='text-sm mb-4'>
          <div>{error ? error.message : t`Failed to load file explorer`}</div>
        </div>
        <Button size='sm' variant='flat' startContent={<RefreshCw size={14} />} onPress={retry}>
          <Trans>Reload</Trans>
        </Button>
      </div>
    </div>
  );
};

const FileExplorerImpl = observer(
  forwardRef<FileExplorerRef, FileExplorerProps>(
    (
      {
        workingDir,
        projectId,
        workspaceId,
        projectType,
        remoteReady,
        transport,
        projectSource,
        storageScope,
        workspaceServicesKey,
        selectedFile,
        searchKeyword,
        searchResultPaths,
        onFileSelect,
      },
      ref,
    ) => {
      useLingui();
      const initService = useService(FileExplorerInitService);
      const explorerService = useService(ExplorerService);
      const store = useService(FileExplorerStore);
      const adapter = useService(ARBORIST_ADAPTER) as ArboristAdapter;
      const addToChatService = useAddToChat();

      // Shared DnD manager from parent DndProvider to avoid "two HTML5 backends" error
      const dndManager = useDragDropManager();

      // Tree API ref for manual control of expansion state
      const treeRef = useRef<TreeApi<TreeData>>(null);

      // Container ref for active focus
      const containerRef = useRef<HTMLDivElement>(null);

      // 静默选中标记：用于区分程序触发的选中和用户点击
      const isSilentSelectRef = useRef(false);
      const searchOpenedPathsRef = useRef<string[]>([]);

      // Folder collapse state
      const [isFolderCollapsed, setIsFolderCollapsed] = React.useState(false);

      // Root container drag over state
      const [isRootDragOver, setIsRootDragOver] = React.useState(false);

      const model = store.useStore(s => s.model);
      const isLoading = store.useStore(s => s.isLoading);
      const error = store.useStore(s => s.error);
      const expandedPaths = store.useStore(s => s.expandedPaths);
      const isSwitching = store.useStore(s => s.isSwitching);
      const editingItem = store.useStore(s => s.editingItem);
      const pendingReveal = store.useStore(s => s.pendingReveal);

      // 是否正在编辑（新建或重命名）
      const isEditing = Boolean(editingItem);
      const normalizedSearchResultPaths = useMemo(
        () => (searchResultPaths ?? []).map(path => path.replace(/\/+$/, '')),
        [searchResultPaths],
      );
      const hasBackendSearch = Boolean(searchKeyword?.trim()) && searchResultPaths !== undefined;

      // Initialize
      useEffect(() => {
        const isReady = projectType !== 'remote' || remoteReady === true;
        if (projectId && workingDir && isReady) {
          initService
            .initialize({
              projectId,
              workingDir,
              workspaceId,
              workspaceServicesKey,
              transport,
              projectSource,
              storageScope,
            })
            .catch(console.error);
        }
        return () => {
          initService.dispose();
        };
      }, [
        projectId,
        workingDir,
        workspaceId,
        workspaceServicesKey,
        transport,
        projectSource,
        storageScope,
        initService,
        projectType,
        remoteReady,
      ]);

      useEffect(() => {
        if (!hasBackendSearch || normalizedSearchResultPaths.length === 0) return;
        void explorerService.ensurePathsLoaded(normalizedSearchResultPaths).catch(error => {
          console.error('[FileExplorer] failed to load search result paths:', error);
        });
      }, [explorerService, hasBackendSearch, normalizedSearchResultPaths]);

      // Set AddToChatService to explorerService for handling "Add to Chat" action
      useEffect(() => {
        explorerService.setAddToChatService(addToChatService);
      }, [explorerService, addToChatService]);

      // Convert ExplorerItem tree to react-arborist data format via adapter
      const searchOverlay = useMemo(() => {
        if (!hasBackendSearch) return undefined;
        return createSearchTreeOverlay(normalizedSearchResultPaths);
      }, [hasBackendSearch, normalizedSearchResultPaths]);

      const treeData = adapter.convertToTreeData(
        model,
        expandedPaths,
        searchKeyword,
        searchOverlay,
      );

      useEffect(() => {
        if (!treeRef.current) return;

        requestAnimationFrame(() => {
          if (!treeRef.current) return;

          if (!searchOverlay) {
            const previouslyOpenedPaths = searchOpenedPathsRef.current;
            searchOpenedPathsRef.current = [];
            for (const path of previouslyOpenedPaths) {
              if (expandedPaths.has(normalizePathForComparison(path))) continue;
              const node = treeRef.current.get(path);
              if (node?.isOpen) node.close();
            }
            return;
          }

          searchOpenedPathsRef.current = searchOverlay.openPaths;
          for (const path of searchOverlay.openPaths) {
            const node = treeRef.current.get(path);
            if (node && !node.isOpen) node.open();
          }
        });
      }, [expandedPaths, searchOverlay, treeData]);

      // 转换 expandedPaths (Set) 为 react-arborist 的 initialOpenState (OpenMap)
      // 只在首次挂载时计算，react-arborist 仅在挂载时读取此值

      const initialOpenState = useMemo(() => {
        const map: Record<string, boolean> = {};
        expandedPaths.forEach(path => {
          map[path] = true;
        });
        return map;
      }, []);

      // 增量同步：只处理新增和移除的路径，避免遍历全量 expandedPaths
      const prevExpandedRef = useRef(expandedPaths);
      useEffect(() => {
        const prev = prevExpandedRef.current;
        prevExpandedRef.current = expandedPaths;
        if (!treeRef.current || prev === expandedPaths) return;

        requestAnimationFrame(() => {
          if (!treeRef.current) return;
          for (const path of expandedPaths) {
            if (!prev.has(path)) {
              const node = treeRef.current.get(path);
              if (node && !node.isOpen) node.open();
            }
          }
          for (const path of prev) {
            if (!expandedPaths.has(path)) {
              const node = treeRef.current.get(path);
              if (node && node.isOpen) node.close();
            }
          }
        });
      }, [expandedPaths]);

      // State-driven reveal: scroll to newly created file/directory after tree re-renders
      const PENDING_REVEAL_EXPIRY_MS = 1000;
      useEffect(() => {
        if (!pendingReveal || !treeRef.current) return;

        // Discard expired reveal requests to avoid unexpected scrolling
        if (Date.now() - pendingReveal.timestamp > PENDING_REVEAL_EXPIRY_MS) {
          store.setState({ pendingReveal: undefined });
          return;
        }

        const node = treeRef.current.get(pendingReveal.path);
        if (node) {
          isSilentSelectRef.current = true;
          node.select();
          treeRef.current.scrollTo(node.id);
          store.setState({ pendingReveal: undefined });
        }
      }, [pendingReveal, treeData, store]);

      // Subscribe to reveal requests from ExplorerService
      useEffect(() => {
        const disposable = explorerService.onDidRequestReveal(item => {
          requestAnimationFrame(() => {
            if (!treeRef.current) return;

            const node = treeRef.current.get(item.path);
            if (node) {
              // 设置静默标记，表示这是程序触发的选中，不应打开 editor
              isSilentSelectRef.current = true;
              node.select();
              treeRef.current.scrollTo(node.id);
            }
          });
        });

        return () => disposable.dispose();
      }, [explorerService]);

      // Handle node toggle (expand/collapse)
      const handleToggle = useCallback(
        async (nodeId: string) => {
          // Disable operations during switching or loading
          if (isSwitching || isLoading) return;

          const node = treeRef.current?.get(nodeId);
          if (!node) return;

          try {
            await adapter.handleToggle(nodeId, node.isOpen);
          } catch (error) {
            console.error('Toggle failed:', error);
          }
        },
        [adapter, isSwitching, isLoading],
      );

      // Handle node selection
      const handleSelect = useCallback(
        async (nodes: NodeApi<TreeData>[]) => {
          // 检查是否是程序触发的静默选中
          const isSilentSelect = isSilentSelectRef.current;
          // 立即清除标记，确保下次用户点击能正常触发
          isSilentSelectRef.current = false;

          // Disable operations during switching or loading
          if (isSwitching || isLoading) return;

          // Handle deselection (click blank area or press Escape)
          if (nodes.length === 0) {
            const state = store.getState();
            state.setSelectedItem(undefined);
            // 清除多选状态
            store.setState({
              selectedItems: new Set(),
              lastClickedItem: undefined,
            });
            return;
          }

          const nodePath = nodes[0].data.item.path;
          const selectedItem = nodes[0].data.item;

          // 清除多选状态，确保键盘选择时不残留旧的多选项
          store.setState({
            selectedItems: new Set(),
            lastClickedItem: selectedItem,
          });

          try {
            // 如果是程序触发的静默选中，不调用 onFileSelect
            if (!isSilentSelect && !selectedItem.isDirectory) {
              logExplorerClick('explorer', 'open_file');
            }
            await adapter.handleSelect(nodePath, isSilentSelect ? undefined : onFileSelect);
          } catch (error) {
            console.error('Select failed:', error);
          }
        },
        [adapter, onFileSelect, isSwitching, isLoading, store],
      );

      // Resolve the actual set of items to move for a drag operation.
      // Merges react-arborist's `dragIds` (its built-in selection) with our
      // custom `store.selectedItems` (Cmd/Shift selection that isn't synced
      // into the Tree), then dedups and filters out descendants of selected
      // directories using the same semantics as delete/copy/cut.
      const resolveDragItems = useCallback(
        (dragIds: string[]): ExplorerItem[] => {
          const state = store.getState();
          const { selectedItems, model } = state;
          const selectedPaths = new Set<string>();
          for (const it of selectedItems) selectedPaths.add(it.path);
          const draggedFromSelection = dragIds.some(id => selectedPaths.has(id));

          const candidates: ExplorerItem[] = [];
          const seen = new Set<string>();
          const collect = (it: ExplorerItem | undefined) => {
            if (!it || seen.has(it.path)) return;
            seen.add(it.path);
            candidates.push(it);
          };
          if (draggedFromSelection) {
            for (const it of selectedItems) collect(it);
          }
          for (const id of dragIds) {
            if (selectedPaths.has(id)) continue;
            collect(model?.findClosest(URI.file(id)));
          }
          return explorerService.filterOutDescendants(candidates);
        },
        [store, explorerService],
      );

      // Handle drag and drop move
      const handleMove = useCallback(
        async ({ dragIds, parentId }: { dragIds: string[]; parentId: string | null }) => {
          // Disable operations during switching or loading
          if (isSwitching || isLoading) return;

          if (dragIds.length === 0) return;

          const items = resolveDragItems(dragIds);

          // Validate each id independently against drop target (canDrop only
          // depends on target parent + forbidden set, but keep per-item check
          // for safety and future per-item rules).
          const movableItems = items.filter(it => adapter.canDrop(it.path, parentId));
          if (movableItems.length === 0) {
            return; // Silently reject when nothing is movable
          }

          try {
            // Important: Use runInAction to silently update data without triggering component re-render
            // react-arborist has already completed the move animation in the UI
            // We only need to sync the underlying ExplorerItem data structure.
            // Move sequentially because explorerService.move mutates shared model state.
            for (const it of movableItems) {
              await adapter.handleMove(it.path, parentId);
            }

            // After successful move, ensure target folder is expanded
            if (parentId && treeRef.current) {
              const targetNode = treeRef.current.get(parentId);
              if (targetNode && !targetNode.isOpen) {
                targetNode.open();
              }
            }
          } catch (error) {
            console.error('Move failed:', error);
            toastController.error({
              title: t`Move failed`,
              description: error instanceof Error ? error.message : t`Something went wrong`,
            });

            // If move fails, refresh the tree to restore correct state
            // This triggers re-render, but only in error cases
            explorerService.refresh().catch(console.error);
          }
        },
        [adapter, explorerService, isSwitching, isLoading, resolveDragItems],
      );

      // Handle context menu
      const handleContextMenu = useCallback(
        (event: React.MouseEvent, item?: ExplorerItem) => {
          event.preventDefault();

          // Disable operations during switching or loading
          if (isSwitching || isLoading) return;

          if (item) {
            const { selectedItems } = store.getState();
            const isInMultiSelect = selectedItems.size > 0 && selectedItems.has(item);
            if (!isInMultiSelect) {
              explorerService.select(item);
            }
          }

          const menuType: 'file' | 'directory' | 'empty' = item
            ? item.isDirectory
              ? 'directory'
              : 'file'
            : 'empty';

          const isRoot = item ? !item.parent : true;

          void (async () => {
            try {
              const hasClipboard =
                Boolean(explorerService.getClipboard()) ||
                (await explorerService.hasSystemClipboardFiles());
              const action = await ipcService.fileExplorer.showContextMenu({
                menuType,
                isRoot,
                hasClipboard,
                filePath: item?.path,
                allowOpenWith: projectSource === 'local' && projectType !== 'remote',
                allowRevealInFileManager:
                  projectSource === 'local' && projectType !== 'remote',
              });

              if (action) {
                await explorerService.executeContextMenuAction(action, item);

                // 为复制路径操作提供用户反馈
                if (action === 'copy-path') {
                  toastController.success({
                    title: t`Path copied to clipboard`,
                  });
                } else if (action === 'copy-relative-path') {
                  toastController.success({
                    title: t`Relative path copied to clipboard`,
                  });
                }
              }
            } catch (error) {
              console.error('Context menu action failed:', error);
              toastController.error({
                title: t`Action Failed`,
                description: error instanceof Error ? error.message : t`Something went wrong`,
              });
            }
          })();
        },
        [explorerService, isSwitching, isLoading, projectSource, projectType],
      );

      // React-based keyboard listener, avoiding manual add/remove
      const handleKeyDown = useCallback(
        (event: React.KeyboardEvent<HTMLDivElement>) => {
          const container = containerRef.current;
          if (!container) {
            return; // Container not mounted yet, exit
          }

          // Only handle shortcuts when focus is inside the file tree
          if (!container.contains(document.activeElement)) {
            return;
          }

          const handled = explorerService.handleKeyboardShortcut(
            event.key,
            // Use native event, consistent with platform modifier key utility
            getPlatformShortcutModifiers(event.nativeEvent),
          );

          if (handled) {
            event.preventDefault(); // Prevent default behavior, e.g. space scrolling
          }
        },
        [explorerService],
      );

      // Container drag over handler - allow drop to blank area
      const handleContainerDragOver = useCallback(
        (e: React.DragEvent) => {
          const state = store.getState();
          const hasInternalDrag = Boolean(state.draggedItem);

          if (hasInternalDrag) {
            // 内部拖拽：让 react-arborist 完全控制，不干扰
            // 只在拖到空白区域时设置 dropEffect
            if (e.target === e.currentTarget) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (!isRootDragOver) {
                setIsRootDragOver(true);
              }
            } else {
              // 拖到节点上时，清除容器高亮
              if (isRootDragOver) {
                setIsRootDragOver(false);
              }
            }
            return;
          }

          // 外部拖拽：我们完全控制
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';

          // 高亮逻辑：根据拖拽目标决定是否高亮容器
          const isOverBlankArea = e.target === e.currentTarget;

          if (isOverBlankArea) {
            // 拖到空白区域：高亮容器
            if (!isRootDragOver) {
              setIsRootDragOver(true);
            }
          } else {
            // 拖到节点上：检查是否为文件夹
            const targetNodeEl = (e.target as HTMLElement).closest('[data-node-id]');
            if (targetNodeEl) {
              const nodeId = targetNodeEl.getAttribute('data-node-id');
              const model = state.model;
              const targetItem = nodeId && model ? model.findByPath(nodeId) : null;

              // 拖到文件夹：清除容器高亮（文件夹自身会高亮）
              // 拖到文件：保持容器高亮（文件不能作为 drop 目标）
              if (targetItem?.isDirectory && isRootDragOver) {
                setIsRootDragOver(false);
              } else if (!targetItem?.isDirectory && !isRootDragOver) {
                setIsRootDragOver(true);
              }
            }
          }
        },
        [store, isRootDragOver],
      );

      // Container drag leave handler - clear highlight
      const handleContainerDragLeave = useCallback((e: React.DragEvent) => {
        // 只有当真正离开容器时才清除高亮（不是进入子元素）
        if (e.currentTarget.contains(e.relatedTarget as Node)) {
          return;
        }
        setIsRootDragOver(false);
      }, []);

      // Container drop handler - move to root directory or import external files
      const handleContainerDrop = useCallback(
        async (e: React.DragEvent) => {
          // 清除容器高亮
          setIsRootDragOver(false);

          const state = store.getState();
          const draggedItem = state.draggedItem;

          // 检测外部文件拖拽
          const fileList = Array.from(e.dataTransfer?.files || []);
          const uriList = e.dataTransfer?.getData('text/uri-list') || '';
          const isExternalDrag = !draggedItem && (fileList.length > 0 || uriList.trim());

          // 外部文件拖拽处理：调用 Service 层方法
          if (isExternalDrag) {
            e.preventDefault();
            e.stopPropagation();

            // 获取目标节点 ID
            const targetNodeEl = (e.target as HTMLElement).closest('[data-node-id]');
            const targetNodeId = targetNodeEl?.getAttribute('data-node-id') || undefined;

            // 调用 Service 层处理导入（不刷新，由组件层统一刷新）
            const result = await explorerService.importExternalFiles({
              files: fileList,
              uriList,
              targetNodeId,
              projectType,
            });

            // 导入成功后滚动到第一个导入的文件
            if (result.importedPaths && result.importedPaths.length > 0) {
              const firstPath = result.importedPaths[0];
              // 使用 requestAnimationFrame 确保 DOM 已更新
              requestAnimationFrame(() => {
                treeRef.current?.scrollTo(firstPath);
              });
            }

            // 根据结果显示 toast（仅 UI 反馈）
            if (!result.success && result.error) {
              toastController.warn({
                title: result.skipped ? 'No Files to Import' : 'Import Failed',
                description: result.error,
              });
            } else if (result.failed > 0 && result.imported === 0) {
              toastController.error({
                title: 'Import failed',
                description: result.error || 'Unknown error',
              });
            }
            return;
          }

          // 内部拖拽处理（原有逻辑）
          const targetNode = (e.target as HTMLElement).closest('[data-node-id]');
          if (targetNode) {
            // Drop on Tree node, let react-arborist handle
            return;
          }

          // Drop on blank area, move to root
          e.preventDefault();
          e.stopPropagation();

          if (!draggedItem || isSwitching || isLoading) {
            return;
          }

          // Resolve full drag set via the same helper as onMove so multi-select
          // drops to root behave consistently with drops onto a folder node.
          const items = resolveDragItems([draggedItem.path]);
          const movableItems = items.filter(it => adapter.canDrop(it.path, null));
          if (movableItems.length === 0) {
            return;
          }

          try {
            for (const it of movableItems) {
              await adapter.handleMove(it.path, null);
            }
          } catch (error) {
            console.error('Drop to root failed:', error);
            toastController.error({
              title: t`Move failed`,
              description: error instanceof Error ? error.message : t`Something went wrong`,
            });
            explorerService.refresh().catch(console.error);
          }
        },
        [adapter, store, isSwitching, isLoading, explorerService, projectType, resolveDragItems],
      );

      // Expose ref methods
      useImperativeHandle(
        ref,
        () => ({
          createFile: () => {
            const selectedItem = store.getState().selectedItem;
            const parent = explorerService.resolveParent(selectedItem);
            if (!parent) {
              toastController.error({
                title: t`Creation Failed`,
                description: t`No available parent directory`,
              });
              return;
            }
            explorerService.createFileWithEdit(parent).catch(error => {
              toastController.error({
                title: t`Failed to Create File`,
                description: error instanceof Error ? error.message : t`Something went wrong`,
              });
            });
          },
          createFolder: () => {
            const selectedItem = store.getState().selectedItem;
            const parent = explorerService.resolveParent(selectedItem);
            if (!parent) {
              toastController.error({
                title: t`Creation Failed`,
                description: t`No available parent directory`,
              });
              return;
            }
            explorerService.createDirectoryWithEdit(parent).catch(error => {
              toastController.error({
                title: t`Failed to Create Folder`,
                description: error instanceof Error ? error.message : t`Something went wrong`,
              });
            });
          },
          refresh: async () => {
            try {
              const state = store.getState();
              const currentError = state.error;
              const isUninitialized = !state.model && !state.isLoading;
              const isReady = projectType !== 'remote' || remoteReady === true;

              if (isReady && (currentError || isUninitialized) && projectId && workingDir) {
                state.setError(undefined);
                await initService.initialize({
                  projectId,
                  workingDir,
                  workspaceId,
                  workspaceServicesKey,
                  transport,
                  storageScope,
                });
              } else if (!isUninitialized) {
                await explorerService.refresh(undefined, true);
              }
            } catch (error) {
              console.error('Failed to refresh file explorer:', error);
              toastController.error({
                title: t`Refresh failed`,
                description: error instanceof Error ? error.message : t`Something went wrong`,
              });
            }
          },
          collapseAll: () => {
            // Update cached state
            explorerService.collapseAll();
            // Sync Tree UI state - close all nodes
            treeRef.current?.closeAll();
          },
          syncExpandedState: () => {
            const sync = () => {
              if (!treeRef.current) {
                requestAnimationFrame(sync);
                return;
              }

              // Force sync all expanded state to Tree component
              if (treeRef.current && expandedPaths.size > 0) {
                expandedPaths.forEach(path => {
                  const node = treeRef.current?.get(path);
                  if (node && !node.isOpen) {
                    node.open();
                  }
                });
              }
            };

            sync();
          },
        }),
        [
          explorerService,
          store,
          expandedPaths,
          projectType,
          remoteReady,
          projectId,
          workingDir,
          workspaceId,
          transport,
          storageScope,
          initService,
        ],
      );

      // Remote project: waiting for connection to be established
      if (projectType === 'remote' && !remoteReady) {
        return (
          <div className='flex items-center justify-center h-full w-full flex-1 text-default-500'>
            <div className='text-center'>
              <div className='text-sm'>
                <Trans>Waiting for remote connection…</Trans>
              </div>
            </div>
          </div>
        );
      }

      if (isLoading) {
        return (
          <div className='flex items-center justify-center h-full w-full flex-1 text-default-500'>
            <div className='text-center'>
              <div className='mb-2'>
                <Trans>Loading files…</Trans>
              </div>
              <div className='w-6 h-6 border-2 border-default-300 border-t-transparent rounded-full animate-spin mx-auto' />
            </div>
          </div>
        );
      }

      if (error) {
        return (
          <FileExplorerErrorFallback
            error={new Error(error)}
            retry={() => {
              if (projectId && workingDir) {
                store.getState().setError(undefined);
                initService
                  .initialize({
                    projectId,
                    workingDir,
                    workspaceId,
                    workspaceServicesKey,
                    transport,
                    storageScope,
                  })
                  .catch(console.error);
              }
            }}
          />
        );
      }

      if (!workingDir || !projectId) {
        return (
          <div className='flex items-center justify-center h-full w-full flex-1 text-default-500'>
            <div className='text-center'>
              <div className='text-lg mb-2'>
                <Trans>No Project</Trans>
              </div>
              <div className='text-sm'>
                <Trans>No project path available</Trans>
              </div>
            </div>
          </div>
        );
      }

      return (
        <div className='group/explorer flex h-full w-full flex-1 flex-col px-2'>
          {/* Folder title bar - collapsible */}
          <div
            className='flex h-7 cursor-pointer items-center justify-between gap-2 rounded-[6px] px-[6px] transition-colors hover:bg-black-clear-4-v2'
            onClick={() => setIsFolderCollapsed(!isFolderCollapsed)}
          >
            <div className='flex min-w-0 items-center gap-[10px]'>
              {/* Collapse arrow */}
              <div className='flex h-4 w-4 flex-shrink-0 items-center justify-center'>
                <ChevronRight
                  size={12}
                  className={`transform text-black-clear-45-v2 transition-transform duration-150 ${
                    isFolderCollapsed ? 'rotate-0' : 'rotate-90'
                  }`}
                  aria-hidden='true'
                />
              </div>
              {/* Folder name */}
              <div className='truncate text-[13px] font-semibold text-black-clear-85-v2'>
                {extractProjectName(workingDir)}
              </div>
              {isSwitching && (
                <div
                  className='w-3 h-3 border-2 border-default-300 border-t-transparent rounded-full animate-spin flex-shrink-0'
                  title={t`Switching workspace…`}
                />
              )}
            </div>

            {/* Tool buttons - only show on hover */}
            <div className='flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover/explorer:opacity-100 transition-opacity'>
              <IconButton
                icon={<DocumentAddIcon size={14} />}
                size='sm'
                tooltip={t`New file`}
                placement='bottom'
                isDisabled={isSwitching || isLoading}
                onPress={() => {
                  logExplorerClick('explorer', 'new_file');
                  const selectedItem = store.getState().selectedItem;
                  const parent = explorerService.resolveParent(selectedItem);
                  if (!parent) {
                    toastController.error({
                      title: t`Creation Failed`,
                      description: t`No available parent directory`,
                    });
                    return;
                  }
                  explorerService.createFileWithEdit(parent).catch(error => {
                    toastController.error({
                      title: t`Failed to Create File`,
                      description: error instanceof Error ? error.message : t`Something went wrong`,
                    });
                  });
                }}
              />
              <IconButton
                icon={<Folder3Icon size={14} />}
                size='sm'
                tooltip={t`New folder`}
                placement='bottom'
                isDisabled={isSwitching || isLoading}
                onPress={() => {
                  logExplorerClick('explorer', 'new_folder');
                  const selectedItem = store.getState().selectedItem;
                  const parent = explorerService.resolveParent(selectedItem);
                  if (!parent) {
                    toastController.error({
                      title: t`Creation Failed`,
                      description: t`No available parent directory`,
                    });
                    return;
                  }
                  explorerService.createDirectoryWithEdit(parent).catch(error => {
                    toastController.error({
                      title: t`Failed to Create Folder`,
                      description: error instanceof Error ? error.message : t`Something went wrong`,
                    });
                  });
                }}
              />
              <IconButton
                icon={<Collapse3Icon size={14} />}
                size='sm'
                tooltip={t`Collapse All`}
                placement='bottom'
                isDisabled={isSwitching || isLoading}
                onPress={() => {
                  logExplorerClick('explorer', 'collapse_all');
                  logEditorPanelClick({ page: 'code', target: 'collapse_all' });
                  explorerService.collapseAll();
                  treeRef.current?.closeAll();
                }}
              />
            </div>
          </div>

          {/* File tree - collapsible */}
          {!isFolderCollapsed && (
            <div
              ref={containerRef}
              className={cn(
                'flex-1 min-h-0 w-full outline-none',
                isRootDragOver && 'bg-black-clear-10-v2',
              )}
              tabIndex={0}
              onClick={e => {
                // Only clear selection when clicking container itself (blank area)
                if (e.target === e.currentTarget) {
                  treeRef.current?.deselectAll();
                  const state = store.getState();
                  if (state.selectedItem) {
                    state.setSelectedItem(undefined);
                  }
                }
                containerRef.current?.focus();
              }}
              onKeyDown={handleKeyDown}
              onContextMenu={event => handleContextMenu(event)}
              onDragOver={handleContainerDragOver}
              onDragLeave={handleContainerDragLeave}
              onDrop={handleContainerDrop}
            >
              {/* Empty state when tree data is empty */}
              {treeData.length === 0 ? (
                <div className='flex items-center justify-center h-full w-full flex-1'>
                  <div className='flex flex-col items-center justify-center text-black-clear-25-v2'>
                    <Document2Icon className='w-8 h-8 mb-4' />
                    <div className='text-xs'>
                      <Trans>No files yet</Trans>
                    </div>
                    <div className='text-xs mt-1'>
                      <Trans>Add files to get started</Trans>
                    </div>
                  </div>
                </div>
              ) : (
                <AutoSizer>
                  {({ height, width }) =>
                    !isSwitching && (
                      <Tree
                        key={workingDir}
                        ref={treeRef}
                        data={treeData}
                        openByDefault={false}
                        initialOpenState={initialOpenState}
                        width={width}
                        height={height}
                        indent={TREE_INDENT}
                        rowHeight={24}
                        overscanCount={10}
                        onToggle={handleToggle}
                        onSelect={handleSelect}
                        onMove={handleMove}
                        disableDrag={isSwitching || isLoading}
                        disableDrop={isSwitching || isLoading}
                        disableEdit={true}
                        renderDragPreview={() => null}
                        renderCursor={() => null}
                        dndManager={dndManager}
                      >
                        {({ node, style, dragHandle }) => (
                          <FileTreeNode
                            node={node}
                            style={style}
                            dragHandle={dragHandle}
                            selectedFile={selectedFile}
                            onContextMenu={handleContextMenu}
                            treeRef={treeRef}
                          />
                        )}
                      </Tree>
                    )
                  }
                </AutoSizer>
              )}
            </div>
          )}
        </div>
      );
    },
  ),
);

export const FileExplorer = forwardRef<FileExplorerRef, FileExplorerProps>((props, ref) => {
  return (
    <ErrorBoundary
      scope='file_explorer'
      autoRetry
      maxRetryCount={3}
      retryDelayMs={100}
      fallbackRender={({ retry, error }) => (
        <FileExplorerErrorFallback retry={retry} error={error} />
      )}
    >
      <ServiceProvider>
        <FileExplorerImpl {...props} ref={ref} />
      </ServiceProvider>
    </ErrorBoundary>
  );
});
