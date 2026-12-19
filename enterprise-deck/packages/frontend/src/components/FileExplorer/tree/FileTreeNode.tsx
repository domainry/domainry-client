import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { cn, Tooltip } from '@verdent/design';
import { useService } from '@verdent/service-store-sdk';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import React, { useEffect, useState } from 'react';
import type { NodeApi, TreeApi } from 'react-arborist';
import type { TreeData } from '../../../adapters/fileExplorer/types';
import type { ExplorerItem } from '../../../models/fileExplorer/explorerItem';
import { FileExplorerStore } from '../../../models/fileExplorer/FileExplorerStore';
import { ExplorerService } from '../../../services/fileExplorer/explorerService';
import { isLinux, isMac } from '../../../utils/platform';
import { FileIcon } from '../../FileIcon';
import { validateFileName } from '../utils';
import { createGlobalDragPreview } from './utils/createDragPreviewElement';

type FileTreeNodeProps = {
  node: NodeApi<TreeData>;
  style: React.CSSProperties;
  dragHandle?: (el: HTMLDivElement | null) => void;
  selectedFile: string | null;
  onContextMenu?: (e: React.MouseEvent, item: ExplorerItem) => void;
  treeRef: React.RefObject<TreeApi<TreeData> | null>;
};

const INDENT_GUIDE_STEP = 17.5;

const EMPTY_DRAG_IMAGE = new Image();
EMPTY_DRAG_IMAGE.src =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAE/wJ/lScQ4wAAAABJRU5ErkJggg==';

const IndentGuides = React.memo<{ level: number }>(({ level }) => {
  if (level === 0) {
    return null;
  }

  return (
    <div
      className='relative h-full flex-shrink-0'
      style={{ width: `${level * INDENT_GUIDE_STEP}px` }}
      aria-hidden='true'
    >
      {Array.from({ length: level }, (_, index) => (
        <div
          key={index}
          style={{
            left: `${7.5 + index * INDENT_GUIDE_STEP}px`,
          }}
          className='absolute h-full -translate-x-[0.25px] border-l-[0.5px] border-black-clear-10-v2 opacity-75'
        />
      ))}
    </div>
  );
});

export const FileTreeNode = observer(
  ({
    node,
    style,
    dragHandle,
    selectedFile,
    onContextMenu,
    treeRef,
  }: FileTreeNodeProps) => {
    useLingui();
    const explorerService = useService(ExplorerService);
    const store = useService(FileExplorerStore);

    const item = node.data.item;
    const editingItem = store.useStore(s => s.editingItem);
    const isEditing = editingItem?.path === item.path;
    const selectedItems = store.useStore(s => s.selectedItems);
    const isInMultiSelect = selectedItems.has(item);
    const isSelected = isInMultiSelect || selectedFile === item.resource.fsPath || node.isSelected;
    const draggedItem = store.useStore(s => s.draggedItem);
    const isDragging = draggedItem?.path === item.path;
    const isDropTarget = node.willReceiveDrop;

    const [editValue, setEditValue] = useState('');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [originalName, setOriginalName] = useState('');
    const [isNativeDragOver, setIsNativeDragOver] = useState(false);
    const dragPreviewCleanupRef = React.useRef<(() => void) | null>(null);
    const inputRef = React.useRef<HTMLInputElement>(null);

    useEffect(() => {
      if (isEditing) {
        const initialValue = item.isPending ? '' : item.name;
        setEditValue(initialValue);
        setOriginalName(initialValue);
        setErrorMessage(null);
        // 主动设置焦点，确保在异步操作（如右键菜单）后 input 也能获得焦点
        requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      }
    }, [isEditing, item.isPending, item.name]);

    const getTooltipContent = (): string => {
      return item.resource.fsPath;
    };

    const handleContextMenu = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onContextMenu?.(e, item);
    };

    const handleClick = (e: React.MouseEvent) => {
      // Shift 多选逻辑：基于 visibleNodes 进行跨目录范围选择（VSCode 风格）
      if (e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();

        const state = store.getState();
        const lastClickedItem = state.lastClickedItem;

        if (lastClickedItem && treeRef.current) {
          const visibleNodes = treeRef.current.visibleNodes;
          const lastIndex = visibleNodes.findIndex(n => n.data.item.path === lastClickedItem.path);
          const currentIndex = visibleNodes.findIndex(n => n.data.item.path === item.path);

          if (lastIndex !== -1 && currentIndex !== -1) {
            const start = Math.min(lastIndex, currentIndex);
            const end = Math.max(lastIndex, currentIndex);
            const itemsToSelect = visibleNodes.slice(start, end + 1).map(n => n.data.item);

            store.setState({
              selectedItem: item,
              selectedItems: new Set(itemsToSelect),
            });
            return;
          }
        }

        store.setState({
          selectedItem: item,
          selectedItems: new Set([item]),
          lastClickedItem: item,
        });
        return;
      }

      const ctrlKey = isMac() ? e.metaKey : e.ctrlKey;
      if (ctrlKey) {
        e.preventDefault();
        e.stopPropagation();

        const state = store.getState();
        const currentSelectedItems = new Set(state.selectedItems);

        if (currentSelectedItems.has(item)) {
          // If already selected, remove it
          currentSelectedItems.delete(item);
          // If removing the currently selected item, deselect it
          if (item === state.selectedItem) {
            node.deselect();
            store.setState({
              selectedItem: undefined,
            });
          }

          store.setState({
            selectedItems: currentSelectedItems,
          });
        } else {
          // only execute when currentSelectedItems is initializing/empty
          // If the currently selected item is not in multi-select, add it to multi-select
          if (currentSelectedItems.size === 0 && state.selectedItem) {
            currentSelectedItems.add(state.selectedItem);
          }
          // 如果未选中，则添加
          currentSelectedItems.add(item);
          store.setState({
            selectedItems: currentSelectedItems,
            lastClickedItem: item,
          });
        }
        return;
      }

      e.stopPropagation();

      // 清除多选状态
      store.setState({
        selectedItems: new Set(),
        lastClickedItem: item,
      });

      // 对于文件夹,通知父组件处理展开/折叠
      if (item.isDirectory) {
        node.select();
        node.toggle();
      } else {
        // 对于文件,触发选择
        node.select();
      }
    };

    // 拖拽悬停自动展开
    useEffect(() => {
      if (!isDropTarget || !item.isDirectory || node.isOpen) {
        return;
      }

      // 设置 500ms 定时器
      const timer = setTimeout(() => {
        node.open();
      }, 500);

      return () => clearTimeout(timer);
    }, [isDropTarget, item.isDirectory, node.isOpen, node]);

    // 组件卸载时清理拖拽预览和事件监听器（兜底机制）
    // 覆盖场景：拖拽过程中组件被销毁（路由切换、文件树刷新、父组件重渲染等）
    useEffect(() => {
      return () => {
        // 清理事件监听器和拖拽预览元素
        dragPreviewCleanupRef.current?.();
        // 清理拖拽状态，防止状态残留
        if (store.getState().draggedItem?.path === item.path) {
          store.setState({ draggedItem: undefined, forbiddenDropTargets: null });
        }
      };
    }, [store, item.path]);

    const cleanupDragPreview = () => {
      dragPreviewCleanupRef.current?.();
      dragPreviewCleanupRef.current = null;
    };

    // 添加原生拖拽支持，使文件可以拖到 FileExplorer 之外
    const handleDragStart = (e: React.DragEvent) => {
      if (item.isPending) {
        // 待创建的虚拟节点尚未落盘，禁止拖拽避免触发移动逻辑
        e.preventDefault();
        return;
      }

      const state = store.getState();
      const selectedItems = state.selectedItems;

      // 判断当前拖拽的文件列表
      let draggedItems: ExplorerItem[];
      if (selectedItems.size > 0 && selectedItems.has(item)) {
        // 如果有多选且当前项在多选中，拖拽所有选中项
        draggedItems = Array.from(selectedItems);
      } else {
        // 否则只拖拽当前项
        draggedItems = [item];
      }

      // 设置拖拽数据，使其可以被外部应用接收
      e.dataTransfer.effectAllowed = 'copyMove';

      // 拖拽数据使用 fsPath（平台原生格式，供外部使用）
      const paths = draggedItems.map(i => i.resource.fsPath);
      e.dataTransfer.setData('application/x-file-path', paths.join('\n'));

      // 设置 ChatPane 需要的自定义数据格式（用于拖拽到聊天输入框）
      const dragData = {
        paths: draggedItems.map(item => ({
          path: item.resource.fsPath,
          isDirectory: item.isDirectory,
        })),
      };
      e.dataTransfer.setData('application/x-file-explorer-path', JSON.stringify(dragData));

      // 对于单个文件，可以设置文件 URI（使用 fsPath 确保平台原生格式）
      if (draggedItems.length === 1 && !draggedItems[0].isDirectory) {
        e.dataTransfer.setData('text/uri-list', `file://${draggedItems[0].resource.fsPath}`);
      }

      // 预计算禁止拖拽的目标集合（性能优化）
      const forbiddenTargets = new Set<string>();

      // 文件夹禁止拖到自己；后代节点的禁止由 canDrop 路径前缀检查处理。
      // 祖先节点（含项目根）是合法的 move 目标，不应加入禁止集，
      // 否则选中目录拖到空白处（root）会被错误拦截。
      for (const draggedItem of draggedItems) {
        if (draggedItem.isDirectory) {
          forbiddenTargets.add(draggedItem.path);
        }
      }
      // 注：原地拖拽检查已在 ArboristAdapter.handleMove 中实现，无需在此拦截

      cleanupDragPreview();

      const previewController = createGlobalDragPreview(
        {
          fileName:
            draggedItems.length === 1 ? draggedItems[0].name : `${draggedItems.length} items`,
          isDirectory: draggedItems.length === 1 ? draggedItems[0].isDirectory : false,
          count: draggedItems.length,
        },
        { x: e.clientX, y: e.clientY },
      );

      const handleWindowDragOver = (event: DragEvent) => {
        previewController.updatePosition({ x: event.clientX, y: event.clientY });
      };

      const handleWindowDragEnd = () => {
        cleanupDragPreview();
        // 确保清除拖拽状态，防止状态残留
        store.setState({ draggedItem: undefined, forbiddenDropTargets: null });
      };

      const dispose = () => {
        window.removeEventListener('dragover', handleWindowDragOver, true);
        window.removeEventListener('dragend', handleWindowDragEnd, true);
        previewController.dispose();
      };

      window.addEventListener('dragover', handleWindowDragOver, true);
      window.addEventListener('dragend', handleWindowDragEnd, true);

      dragPreviewCleanupRef.current = dispose;

      // 使用透明图像隐藏浏览器默认的拖拽预览
      e.dataTransfer.setDragImage(EMPTY_DRAG_IMAGE, 0, 0);

      store.setState({
        draggedItem: item,
        forbiddenDropTargets: forbiddenTargets,
      });
    };

    const handleDragEnd = () => {
      cleanupDragPreview();
      setIsNativeDragOver(false);
      store.setState({
        draggedItem: undefined,
        forbiddenDropTargets: null,
      });
    };

    const handleDragOver = (e: React.DragEvent) => {
      const state = store.getState();
      const isInternalDrag = !!state.draggedItem;

      if (isInternalDrag) {
        return;
      }

      if (item.isDirectory) {
        e.preventDefault();
        if (!isNativeDragOver) {
          setIsNativeDragOver(true);
        }
      }
    };

    const handleDragLeave = (e: React.DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) {
        return;
      }
      setIsNativeDragOver(false);
    };

    useEffect(() => {
      const shouldAutoExpand = isDropTarget || isNativeDragOver;

      if (!shouldAutoExpand || !item.isDirectory) {
        return;
      }

      if (!node.isOpen) {
        const openTimer = setTimeout(() => {
          node.open();
        }, 500);
        return () => clearTimeout(openTimer);
      } else {
        const closeTimer = setTimeout(() => {
          node.close();
        }, 1500);
        return () => clearTimeout(closeTimer);
      }
    }, [isDropTarget, isNativeDragOver, item.isDirectory, node.isOpen, node]);

    const handleFinishEdit = async () => {
      const trimmedValue = editValue.trim();

      const validationError = validateFileName(trimmedValue);

      if (validationError) {
        setErrorMessage(validationError);
        inputRef.current?.focus();
        return;
      }

      try {
        await explorerService.finishEdit(item, trimmedValue);
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : t`Something went wrong`);
        inputRef.current?.focus();
      }
    };

    const handleCancelEdit = async () => {
      try {
        await explorerService.cancelEditWithDelete(item);
      } catch (error) {
        console.error('Cancel edit failed:', error);
      }
    };

    return (
      <Tooltip
        content={getTooltipContent()}
        delay={500}
        placement='right'
        triggerClassName='flex h-full w-full'
        classNames={{
          base: 'max-w-[400px]',
          content: 'inline-block max-w-[400px] whitespace-normal break-all text-left',
        }}
      >
        <div
          ref={dragHandle}
          data-node-id={item.path}
          style={{
            ...style,
            paddingLeft: 6,
            position: 'relative',
            display: 'flex',
            alignItems: isEditing ? 'flex-start' : 'center',
          }}
          className={cn(
            'h-full w-full cursor-pointer rounded-[6px] px-[6px] transition-colors',
            isSelected
              ? 'bg-black-clear-4-v2 hover:bg-black-clear-4-v2'
              : 'hover:bg-black-clear-4-v2',
            (isDropTarget || isNativeDragOver) && 'bg-black-clear-10-v2',
            isDragging && 'opacity-50',
          )}
          onClick={handleClick}
          onContextMenu={handleContextMenu}
          draggable={!item.isPending}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          {/* 垂直缩进引导线 */}
          <IndentGuides level={node.level + 1} />

          {/* Codex uses one icon lane: folders show a chevron, files show their file icon. */}
          <div
            className={cn(
              'mr-[10px] w-4 h-4 flex items-center justify-center flex-shrink-0',
              isEditing && 'mt-[3px]',
            )}
          >
            {item.isDirectory ? (
              node.isOpen ? (
                <ChevronDown size={12} className='text-clear-600' />
              ) : (
                <ChevronRight size={12} className='text-clear-600' />
              )
            ) : (
              <FileIcon
                path={item.name}
                isDirectory={false}
                size={14}
                showFolder={false}
                className='flex-shrink-0'
              />
            )}
          </div>

          {isEditing ? (
            <div className='relative flex items-center min-w-0 flex-1 pr-2'>
              <input
                ref={inputRef}
                type='text'
                value={editValue}
                onClick={e => e.stopPropagation()}
                onMouseDown={e => e.stopPropagation()}
                onChange={e => {
                  const newValue = e.target.value;
                  setEditValue(newValue);
                  // 先校验文件名格式
                  const validationError = validateFileName(newValue);
                  if (validationError) {
                    setErrorMessage(validationError);
                    return;
                  }
                  // 检查同级目录下是否有重名（排除自身）
                  // Linux 区分大小写，macOS/Windows 不区分大小写
                  const trimmedValue = newValue.trim();
                  const caseSensitive = isLinux();

                  // 判断名字是否变化（用于决定是否需要检查重名）
                  // 新建文件时 originalName 为空，始终需要检查
                  const isCreating = item.isPending;
                  const nameChanged = isCreating
                    ? true
                    : caseSensitive
                      ? trimmedValue !== originalName
                      : trimmedValue.toLowerCase() !== originalName.toLowerCase();

                  if (item.parent && nameChanged) {
                    const hasDuplicate = Array.from(item.parent.children.values()).some(sibling => {
                      if (sibling === item || sibling.isPendingDelete || sibling.isPendingRename) {
                        return false;
                      }
                      // 根据平台决定比较方式
                      if (caseSensitive) {
                        return sibling.name === trimmedValue;
                      }
                      // macOS/Windows：不区分大小写
                      // 新建时不允许仅大小写不同，重命名时允许
                      if (isCreating) {
                        return sibling.name.toLowerCase() === trimmedValue.toLowerCase();
                      }
                      // 重命名：允许仅大小写不同的情况
                      return (
                        sibling.name.toLowerCase() === trimmedValue.toLowerCase() &&
                        sibling.name !== trimmedValue
                      );
                    });
                    if (hasDuplicate) {
                      setErrorMessage(t`A file or folder with the same name already exists`);
                      return;
                    }
                  }
                  setErrorMessage(null);
                }}
                autoFocus
                className={cn(
                  'w-full max-w-[150px] text-[13px] leading-[20px] border rounded-sm p-0 text-clear-800 focus:outline-none',
                  errorMessage ? 'border-red-500' : 'border-clear-400',
                )}
                onKeyDown={async e => {
                  e.stopPropagation();

                  if (e.key === 'Enter') {
                    await handleFinishEdit();
                  } else if (e.key === 'Escape') {
                    await handleCancelEdit();
                  }
                }}
                onBlur={async () => {
                  if (editingItem?.path !== item.path) {
                    return;
                  }

                  if (errorMessage) {
                    // isPending（新建）：名字无效时删除整个虚拟节点（用户放弃创建）
                    // 非 isPending（重命名）：名字无效时仅取消编辑状态（保留原文件名）
                    if (item.isPending) {
                      await handleCancelEdit();
                    } else {
                      explorerService.cancelEdit();
                    }
                    return;
                  }

                  await handleFinishEdit();
                }}
              />
              {errorMessage && (
                <div className='absolute left-0 top-full mt-0.5 z-10 bg-white dark:bg-black px-2 py-1 rounded shadow-sm border border-clear-200 text-[11px] text-red-500 leading-tight max-w-[200px] break-words'>
                  {errorMessage}
                </div>
              )}
            </div>
          ) : (
            <div className='flex items-center gap-1.5 min-w-0 flex-1 justify-between pr-2'>
              <span
                className={cn(
                  'text-[13px] leading-[22px] truncate',
                  'text-black-clear-85-v2',
                )}
              >
                {item.name}
              </span>
            </div>
          )}
        </div>
      </Tooltip>
    );
  },
);
