/**
 * EditorGroupTabBar - Tab bar for EditorGroup
 *
 * Refactored to use simple props instead of EditorGroup dependency.
 */

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { horizontalListSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { t } from '@lingui/core/macro';
import { Tooltip } from '@verdent/design';
import { ExpandFileTreeIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { toastController } from '@/components/Toast';
import { useGPU } from '@/contexts/gpu';
import { relativePath, resolveFilePath } from '@/platform/common/path';
import { safeExecuteAsync } from '@/utils/safeExecute';
import type { SessionLayoutModel } from '../../../models/SessionLayoutModel';
import {
  ChangesEditorInput,
  CsvEditorInput,
  DiffEditorInput,
  EditorInput,
  FileEditorInput,
  getEditorInputFilePath,
  PlanEditorInput,
  XlsxEditorInput,
} from '../../../services/editor';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { ipcService } from '../../../services/IPCService';
import { useAddToChat } from '../../AddToChat';
import { HorizontalScroll } from '../../HorizontalScroll';
import { getChangesEditorPage, logEditorPanelClick } from '../../MonacoDiffViewer/logEditorPanel';
import { EditorGroupActions } from './EditorGroupActions';
import { EditorGroupTabItem } from './EditorGroupTabItem';
import type { ToolbarAction } from './EditorToolbarContext';

interface WorkspaceFileLikeInput {
  workingDir: string;
  filePath: string;
}

function hasWorkspaceFilePath(input: EditorInput): input is EditorInput & WorkspaceFileLikeInput {
  const candidate = input as Partial<WorkspaceFileLikeInput>;
  return (
    typeof candidate.workingDir === 'string' &&
    typeof candidate.filePath === 'string' &&
    candidate.filePath.length > 0
  );
}

export interface EditorGroupTabBarProps {
  editorGroup: EditorGroup;
  layoutModel?: SessionLayoutModel;
  tabs: IEditorTabState[];
  activeIndex: number;
  onTabSelect: (index: number) => void;
  onTabClose: (index: number) => void;
  onSaveAll: () => void;
  onCloseAll: () => Promise<boolean>;
  onClose?: () => void;
  onTabReorder?: (fromIndex: number, toIndex: number) => void;
  fileViewMode?: 'preview' | 'source';
  onFileViewModeChange?: (mode: 'preview' | 'source') => void;
  toolbarActions: ToolbarAction[];
  workingDir: string;
  allowLocalOpenWith: boolean;
  fileTreeVisible?: boolean;
  onToggleFileTree?: () => void;
  fileTreeTogglePlacement?: 'actions' | 'tabbar';
  hideActions?: boolean;
}

export const EditorGroupTabBar = observer((props: EditorGroupTabBarProps) => {
  const {
    editorGroup,
    layoutModel,
    tabs,
    activeIndex,
    onTabSelect,
    onTabClose,
    onSaveAll,
    onCloseAll,
    onClose,
    onTabReorder,
    fileViewMode,
    onFileViewModeChange,
    toolbarActions,
    workingDir,
  } = props;

  const [activeId, setActiveId] = useState<string | null>(null);
  const { shouldUseBackdropFilter } = useGPU();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // 获取 AddToChatService
  const addToChatService = useAddToChat();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
        delay: 150,
        tolerance: 5,
      },
    }),
  );

  // Handle drag start
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  // Handle drag end
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;

      const currentEvent = window.event as MouseEvent | undefined;

      if (currentEvent) {
        const finalX = currentEvent.clientX;
        const finalY = currentEvent.clientY;

        const chatboxWrapper = document.querySelector('.chatbox-wrapper');
        if (chatboxWrapper) {
          const rect = chatboxWrapper.getBoundingClientRect();

          if (
            finalX >= rect.left &&
            finalX <= rect.right &&
            finalY >= rect.top &&
            finalY <= rect.bottom
          ) {
            const activeIdx = tabs.findIndex((_, idx) => `tab-${idx}` === active.id);
            if (activeIdx !== -1) {
              const tabState = tabs[activeIdx];
              const fullPath = getEditorInputFilePath(tabState.input);

              if (fullPath) {
                const relPath = relativePath(workingDir, fullPath);
                addToChatService.sendCodeToChat({ filePath: relPath });
              }
            }
            setActiveId(null);
            return;
          }
        }
      }

      if (!over || active.id === over.id) {
        setActiveId(null);
        return;
      }

      const activeIdx = tabs.findIndex((_, idx) => `tab-${idx}` === active.id);
      const overIdx = tabs.findIndex((_, idx) => `tab-${idx}` === over.id);

      if (activeIdx !== -1 && overIdx !== -1 && onTabReorder) {
        onTabReorder(activeIdx, overIdx);
      }

      setActiveId(null);
    },
    [tabs, onTabReorder, addToChatService, workingDir],
  );

  // Auto-scroll active tab into view
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || activeIndex < 0) return;

    const tabElements = container.querySelectorAll<HTMLElement>('[data-editor-tab-id]');
    const activeElement = Array.from(tabElements).find(
      element => element.dataset.editorTabId === `tab-${activeIndex}`,
    );

    if (!activeElement) return;

    const { left: containerLeft, right: containerRight } = container.getBoundingClientRect();
    const { left: tabLeft, right: tabRight } = activeElement.getBoundingClientRect();

    const isOutOfView = tabLeft < containerLeft || tabRight > containerRight;
    if (!isOutOfView) return;

    if (typeof activeElement.scrollIntoView === 'function') {
      activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      return;
    }

    const offset = tabLeft < containerLeft ? tabLeft - containerLeft : tabRight - containerRight;
    container.scrollLeft += offset;
  }, [activeIndex]);

  const handleTabContextMenu = useCallback(
    async (e: React.MouseEvent, input: EditorInput, tabIndex: number) => {
      e.preventDefault();

      let filePath: string | null = null;
      let customTitle: string | undefined ;

      if (input instanceof FileEditorInput) {
        filePath = input.resource;
      } else if (input instanceof DiffEditorInput) {
        if (input.modified instanceof FileEditorInput) {
          const fullPath = resolveFilePath(input.modified.workingDir, input.modified.filePath);
          filePath = fullPath;
        }
      } else if (input instanceof ChangesEditorInput) {
        if (input.targetFile && input.workingDir) {
          filePath = resolveFilePath(input.workingDir, input.targetFile);
        }
      } else if (input instanceof PlanEditorInput) {
        customTitle = input.title;
        filePath =
          (await safeExecuteAsync(() => ipcService.file.getPlanAbsolutePath(input.filePath))) ??
          null;
      } else if (input instanceof EditorInput && hasWorkspaceFilePath(input)) {
        // 所有继承EditorInput的类型的实例，如果设置了workingDir和filePath，可以组装访问对应的filePath
        filePath = resolveFilePath(input.workingDir, input.filePath);
      }

      if (!filePath) return;

      try {
        const action = await ipcService.fileExplorer.showEditorTabContextMenu({
          filePath,
          allowOpenWith: props.allowLocalOpenWith,
        });

        if (!action) return;

        switch (action) {
          case 'add-to-deck': {
            addToChatService.sendCodeToChat({
              filePath,
              title: customTitle,
            });
            break;
          }

          case 'copy-path': {
            await navigator.clipboard.writeText(filePath);
            toastController.success({ title: t`Path copied to clipboard` });
            break;
          }

          case 'copy-relative-path': {
            if (!workingDir) {
              throw new Error('No working directory available');
            }
            const relPath = relativePath(workingDir, filePath);
            await navigator.clipboard.writeText(relPath);
            toastController.success({ title: t`Relative path copied to clipboard` });
            break;
          }

          case 'reveal-in-finder': {
            await ipcService.fileExplorer.revealInFinder(filePath);
            break;
          }

          case 'close-other-tabs': {
            editorGroup.closeOtherEditors(tabIndex);
            break;
          }

          case 'close-all': {
            editorGroup.closeAllEditors();
            break;
          }

          case 'close-saved': {
            editorGroup.closeSavedEditors();
            break;
          }

          default:
            console.warn(`Unknown context menu action: ${action}`);
        }
      } catch (error) {
        console.error('Tab context menu action failed:', error);
        toastController.error({
          title: t`Action failed`,
          description: error instanceof Error ? error.message : t`Something went wrong`,
        });
      }
    },
    [addToChatService, workingDir, editorGroup],
  );

  // Get active tab for drag overlay
  const activeTabState = activeId ? tabs.find((_, idx) => `tab-${idx}` === activeId) : null;
  const activeTabIndex = activeId ? tabs.findIndex((_, idx) => `tab-${idx}` === activeId) : -1;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className='flex h-12 items-center border-b-[0.5px] border-black-clear-10-v2'>
        {props.fileTreeTogglePlacement === 'tabbar' &&
          props.onToggleFileTree &&
          !props.fileTreeVisible && (
          <Tooltip content={t`Show explorer`} closeDelay={0} placement='top'>
            <button
              type='button'
              aria-label={t`Show explorer`}
              title={t`Show explorer`}
              className='ml-2 flex size-8 shrink-0 items-center justify-center rounded-lg border border-black-clear-6-v2 text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
              onClick={props.onToggleFileTree}
            >
              <ExpandFileTreeIcon size={16} />
            </button>
          </Tooltip>
        )}
        <HorizontalScroll
          ref={scrollContainerRef}
          className='flex-1 flex px-2 items-center !overflow-y-visible'
          showScrollShadow
          verticalToHorizontalFactor={1.2}
        >
          <SortableContext
            items={tabs.map((_, idx) => `tab-${idx}`)}
            strategy={horizontalListSortingStrategy}
          >
            <div className='flex h-8 min-w-fit items-center gap-[4px] whitespace-nowrap'>
              {tabs.map((tabState, index) => {
                const input = tabState.input;
                const isActive = index === activeIndex;

                // 判断是否为 dirty 状态
                let isDirty = false;
                if (
                  input instanceof FileEditorInput ||
                  input instanceof CsvEditorInput ||
                  input instanceof XlsxEditorInput
                ) {
                  isDirty = input.isDirty;
                } else if (input instanceof DiffEditorInput) {
                  isDirty = input.isDirty;
                }

                return (
                  <EditorGroupTabItem
                    key={tabState.input.id}
                    id={`tab-${index}`}
                    index={index}
                    input={input}
                    isActive={isActive}
                    isPinned={tabState.pinned}
                    isDirty={isDirty}
                    onSelect={() => onTabSelect(index)}
                    onClose={() => {
                      const page = getChangesEditorPage(input) ?? 'code';
                      logEditorPanelClick({ page, target: 'close_button' });
                      onTabClose(index);
                    }}
                    onContextMenu={handleTabContextMenu}
                  />
                );
              })}
            </div>
          </SortableContext>
        </HorizontalScroll>
        {!props.hideActions && (
          <div className='h-full flex items-center justify-end px-2 text-clear-600'>
            <EditorGroupActions
              editorGroup={editorGroup}
              layoutModel={layoutModel}
              telemetryPage={getChangesEditorPage(tabs[activeIndex]?.input) ?? 'code'}
              onSaveAll={onSaveAll}
              onCloseAll={onCloseAll}
              onClose={onClose}
              fileViewMode={fileViewMode}
              onFileViewModeChange={onFileViewModeChange}
              toolbarActions={toolbarActions}
              fileTreeVisible={props.fileTreeVisible}
              onToggleFileTree={
                props.fileTreeTogglePlacement === 'tabbar' ? undefined : props.onToggleFileTree
              }
            />
          </div>
        )}
      </div>

      <DragOverlay>
        {activeTabState ? (
          <div
            className='shadow-lg rounded-sm'
            style={shouldUseBackdropFilter ? { backdropFilter: 'blur(10px)' } : undefined}
          >
            <EditorGroupTabItem
              id={`tab-${activeTabIndex}`}
              index={activeTabIndex ?? 0}
              input={activeTabState.input}
              isActive={activeTabIndex === activeIndex}
              isPinned={activeTabState.pinned}
              isDirty={
                activeTabState.input instanceof FileEditorInput ||
                activeTabState.input instanceof CsvEditorInput ||
                activeTabState.input instanceof XlsxEditorInput
                  ? activeTabState.input.isDirty
                  : activeTabState.input instanceof DiffEditorInput
                    ? activeTabState.input.isDirty
                    : false
              }
              onSelect={() => {}}
              onClose={() => {}}
              isDragOverlay={true}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
});

EditorGroupTabBar.displayName = 'EditorGroupTabBar';
