/**
 * EditorGroupView - Main component for rendering an EditorGroup
 *
 * Refactored to use service/store pattern like FileExplorer.
 * Reduced hooks from 9 to 3.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { DocumentIcon, ExpandFileTreeIcon, MultipleFilesIcon } from '@verdent/design/icons';
import { observer } from 'mobx-react-lite';
import type * as monaco from 'monaco-editor';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SessionLayoutModel } from '../../../models/SessionLayoutModel';
import { URI } from '../../../platform/common/uri';
import { BrowserEditorInput } from '../../../services/editor/BrowserEditorInput';
import { ChangesEditorInput } from '../../../services/editor/ChangesEditorInput';
import { CsvEditorInput } from '../../../services/editor/CsvEditorInput';
import { ConflictParser } from '../../../services/editor/conflict';
import { DiffEditorInput } from '../../../services/editor/DiffEditorInput';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { FileEditorInput } from '../../../services/editor/FileEditorInput';
import { ImageEditorInput } from '../../../services/editor/ImageEditorInput';
import { MarkdownPreviewInput } from '../../../services/editor/MarkdownPreviewInput';
import { MediaEditorInput } from '../../../services/editor/MediaEditorInput';
import { OfficeEditorInput } from '../../../services/editor/OfficeEditorInput';
import { PdfEditorInput } from '../../../services/editor/PdfEditorInput';
import { PlanEditorInput } from '../../../services/editor/PlanEditorInput';
import {
  SUBAGENT_EDITOR_GROUP_ID,
  SubagentEditorInput,
} from '../../../services/editor/SubagentEditorInput';
import { SaveConflictResolution } from '../../../services/editor/TextEditorModel';
import { XlsxEditorInput } from '../../../services/editor/XlsxEditorInput';
import { ipcService } from '../../../services/IPCService';
import { BrowserEditorPane } from './BrowserEditorPane';
import { ChangesEditorPane } from './ChangesEditorPane';
import { CsvEditorPane } from './CsvEditorPane';
import { DiffEditorPane } from './DiffEditorPane';
import { EditorGroupTabBar } from './EditorGroupTabBar';
import { EditorToolbarContext, type ToolbarAction } from './EditorToolbarContext';
import { getHtmlPreviewSource, getMarkdownPreviewSource } from './fileViewMode';
import { FileConflictEditorPane } from './FileConflictEditorPane';
import { FileEditorPane } from './FileEditorPane';
import { HtmlSnapshotPreviewPane } from './HtmlSnapshotPreviewPane';
import { ImageEditorPane as DefaultImageEditorPane } from './ImageEditorPane';
import { MarkdownPreviewPane } from './MarkdownPreviewPane';
import { MediaEditorPane } from './MediaEditorPane';
import { MonacoThemeInitializer } from './MonacoThemeInitializer';
import { OfficeEditorPane } from './OfficeEditorPane';
import { PdfEditorPane as DefaultPdfEditorPane } from './PdfEditorPane';
import { PlanEditorPane } from './PlanEditorPane';
import { SubagentEditorPane } from './SubagentEditorPane';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';
import { XlsxEditorPane } from './XlsxEditorPane';

export interface EditorGroupViewProps {
  editorGroup: EditorGroup;
  groupId?: string;
  allowFileDrop?: boolean;
  workingDir: string;
  projectId: number;
  layoutModel?: SessionLayoutModel;
  onFileChange?: (filePath: string) => void;
  onClose?: () => void; // 当所有 tab 关闭时调用，通知父组件卸载容器
  fileTreeVisible?: boolean;
  onToggleFileTree?: () => void;
  fileTreeTogglePlacement?: 'actions' | 'tabbar';
  allowLocalOpenWith: boolean;
}

interface EmptyEditorGroupProps {
  fileTreeVisible?: boolean;
  fileTreeTogglePlacement?: 'actions' | 'tabbar';
  onToggleFileTree?: () => void;
  onDragOver: (event: React.DragEvent) => void;
  onDrop: (event: React.DragEvent) => void;
}

const EmptyEditorGroup = ({
  fileTreeVisible,
  fileTreeTogglePlacement,
  onToggleFileTree,
  onDragOver,
  onDrop,
}: EmptyEditorGroupProps) => (
  <>
    <MonacoThemeInitializer />
    <div
      className='relative flex flex-col w-full h-full overflow-hidden !outline-none'
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {onToggleFileTree && !fileTreeVisible &&
        (fileTreeTogglePlacement === 'tabbar' ? (
          <div className='flex h-11 shrink-0 items-center border-b-[0.5px] border-black-clear-10-v2'>
            <button
              type='button'
              aria-label={t`Show explorer`}
              title={t`Show explorer`}
              className='ml-2 flex size-8 shrink-0 items-center justify-center rounded-lg border border-black-clear-6-v2 text-black-clear-65-v2 transition-colors hover:bg-black-clear-4-v2 hover:text-black-clear-85-v2'
              onClick={onToggleFileTree}
            >
              <ExpandFileTreeIcon size={16} />
            </button>
          </div>
        ) : (
          <div className='absolute top-2 right-2 z-10'>
            <button
              type='button'
              className='flex items-center justify-center size-7 rounded-[4px] hover:bg-black-clear-4-v2 text-black-clear-45-v2'
              onClick={onToggleFileTree}
            >
              <MultipleFilesIcon size={16} />
            </button>
          </div>
        ))}
      <div className='flex flex-col items-center justify-center flex-1 text-center'>
        <DocumentIcon className='mb-2 h-8 w-8 text-black-clear-25-v2' />
        <div className='text-[14px] font-medium leading-[22px] text-black-clear-65-v2'>
          <Trans>No file open</Trans>
        </div>
        <div className='mt-1 max-w-[360px] px-6 text-[14px] font-normal leading-[22px] text-black-clear-45-v2'>
          <Trans>
            Select a file from the list to review what Verdent built or make a precise edit.
          </Trans>
        </div>
      </div>
    </div>
  </>
);

export const EditorGroupView = observer((props: EditorGroupViewProps) => {
  useLingui();
  const {
    editorGroup,
    groupId = 'default',
    allowFileDrop = true,
    onFileChange,
    onClose,
    layoutModel,
  } = props;

  const { editorGroupStore, editorGroupService, editorService, editorPaneOverrides } =
    useWorkspaceEditor();
  const PdfEditorPane = editorPaneOverrides?.pdf ?? DefaultPdfEditorPane;
  const ImageEditorPane = editorPaneOverrides?.image ?? DefaultImageEditorPane;

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const activeTab = editorGroup.activeTab;

  // Toolbar actions state
  const [toolbarActions, setToolbarActions] = useState<ToolbarAction[]>([]);
  const [fileViewModes, setFileViewModes] = useState<
    Record<string, 'preview' | 'source'>
  >({});
  const htmlPreviewInputsRef = useRef(new Map<string, BrowserEditorInput>());

  const registerAction = useCallback((action: ToolbarAction) => {
    setToolbarActions(prev => [...prev.filter(a => a.id !== action.id), action]);
  }, []);

  const unregisterAction = useCallback((id: string) => {
    setToolbarActions(prev => prev.filter(a => a.id !== id));
  }, []);

  // Memoize context value to prevent infinite re-renders
  const toolbarContextValue = useMemo(
    () => ({ registerAction, unregisterAction }),
    [registerAction, unregisterAction],
  );

  useEffect(() => {
    return () => {
      for (const input of htmlPreviewInputsRef.current.values()) {
        input.dispose();
      }
      htmlPreviewInputsRef.current.clear();
    };
  }, []);

  // 检查 tab 是否为 dirty 状态
  const isTabDirty = useCallback((tab: IEditorTabState): boolean => {
    const input = tab.input;
    if (
      input instanceof FileEditorInput ||
      input instanceof CsvEditorInput ||
      input instanceof XlsxEditorInput
    ) {
      return input.isDirty;
    } else if (input instanceof DiffEditorInput) {
      return input.isDirty;
    }
    return false;
  }, []);

  // Closed inputs are cached for reopen. Discard must also reset their shared model.
  const discardDraft = useCallback(async (tab: IEditorTabState) => {
    const input = tab.input instanceof DiffEditorInput ? tab.input.modified : tab.input;
    if (input instanceof FileEditorInput || input instanceof CsvEditorInput || input instanceof XlsxEditorInput) {
      await editorGroupService.resolveSaveConflict(input, SaveConflictResolution.Revert, groupId);
    }
  }, [editorGroupService, groupId]);

  // 执行实际的关闭操作
  const doCloseTab = useCallback(
    (index: number) => {
      const tab = editorGroup.tabs[index];
      if (tab) {
        editorGroupService.onEditorClosed(tab.input);
      }
      editorGroup.closeEditor(index);

      if (editorGroup.tabs.length === 0) {
        onClose?.();
      }
    },
    [editorGroup, editorGroupService, onClose],
  );

  // 带确认弹窗的关闭逻辑
  const handleTabCloseWithConfirm = useCallback(
    async (index: number) => {
      const tab = editorGroup.tabs[index];
      if (!tab) return;

      // 检查是否有未保存的更改
      if (isTabDirty(tab)) {
        const fileName = tab.input.getName();
        const result = await ipcService.client.showDialog({
          type: 'warning',
          title: t`Unsaved Changes`,
          message: t`"${fileName}" has unsaved changes.`,
          detail: t`Do you want to save before closing?`,
          buttons: [t`Save`, t`Don't Save`, t`Cancel`],
          cancelId: 2,
          defaultId: 0,
        });

        if (result.response === 2) {
          // 用户点击 Cancel，不执行任何操作
          return;
        }

        if (result.response === 0) {
          await editorGroupService.saveFile(index, groupId);
        } else if (result.response === 1) {
          await discardDraft(tab);
        }
        if (editorGroup.tabs[index] !== tab || isTabDirty(tab) || editorGroupStore.getState().saveConflicts.has(tab.input.id)) return;
      }

      // 执行关闭
      doCloseTab(index);
      },
    [editorGroup, groupId, isTabDirty, editorGroupService, editorGroupStore, doCloseTab, discardDraft],
  );

  // 同步版本的关闭处理（用于 TabBar 的 onTabClose）
  const handleTabClose = useCallback(
    (index: number) => {
      void handleTabCloseWithConfirm(index);
    },
    [handleTabCloseWithConfirm],
  );

  // Notify file change
  useEffect(() => {
    if (!activeTab) return;

    const input = activeTab.input;
    if (input instanceof FileEditorInput) {
      onFileChange?.(input.filePath);
    }
  }, [activeTab, onFileChange]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl+S: Save
      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const activeIndex = activeTab ? editorGroup.tabs.indexOf(activeTab) : -1;
        if (activeIndex >= 0) {
          void editorGroupService.saveFile(activeIndex, groupId);
        }
      }

      // Cmd/Ctrl+W: Close tab with confirmation
      if (isMod && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        const activeIndex = activeTab ? editorGroup.tabs.indexOf(activeTab) : -1;
        if (activeIndex >= 0 && activeTab) {
          void handleTabCloseWithConfirm(activeIndex);
        }
      }

      // Cmd/Ctrl+Shift+T: Reopen last closed
      if (isMod && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        editorGroup.reopenLastClosed();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [editorGroup, groupId, editorGroupService, activeTab, handleTabCloseWithConfirm]);

  // Handlers using service methods
  const handleTabSelect = (index: number) => {
    editorGroup.setActiveEditor(index);
  };

  const handleSaveAll = async () => {
    await editorGroupService.saveAll(groupId);
  };

  const handleCloseAll = async (): Promise<boolean> => {
    // 收集所有 dirty tabs
    const dirtyTabs = editorGroup.tabs.filter(tab => isTabDirty(tab));

    if (dirtyTabs.length > 0) {
      const fileNames = dirtyTabs.map(tab => tab.input.getName()).join(', ');

      const result = await ipcService.client.showDialog({
        type: 'warning',
        title: t`Unsaved Changes`,
        message: t`${dirtyTabs.length} file(s) have unsaved changes.`,
        detail: t`Files: ${fileNames}\n\nDo you want to save before closing?`,
        buttons: [t`Save all`, t`Don't Save`, t`Cancel`],
        cancelId: 2,
        defaultId: 0,
      });

      if (result.response === 2) {
        return false;
      }

      if (result.response === 0) {
        await editorGroupService.saveAll(groupId);
      } else if (result.response === 1) {
        await Promise.all(dirtyTabs.map(discardDraft));
      }
      // saveAll handles failures per file. Keep the group open on failure or conflict.
      if (editorGroup.tabs.some(tab => isTabDirty(tab) || editorGroupStore.getState().saveConflicts.has(tab.input.id))) {
        return false;
      }
    }

    // 执行关闭（清理 store 状态后 force 关闭）
    const count = editorGroup.tabs.length;
    for (let i = 0; i < count; i++) {
      const tab = editorGroup.tabs[0];
      if (tab) {
        editorGroupService.onEditorClosed(tab.input);
      }
      editorGroup.closeEditor(0, true);
    }

    onClose?.();
    return true;
  };

  const handleTabReorder = (fromIndex: number, toIndex: number) => {
    editorGroup.moveTab(fromIndex, toIndex);
  };

  const activeFileViewMode = activeTab
    ? (fileViewModes[activeTab.input.id] ??
      (activeTab.input instanceof MarkdownPreviewInput ? 'preview' : 'source'))
    : undefined;
  const activeMarkdownPreviewSource = activeTab
    ? getMarkdownPreviewSource(activeTab.input)
    : null;
  const activeHtmlPreviewSource = activeTab ? getHtmlPreviewSource(activeTab.input) : null;

  const handleFileViewModeChange = (mode: 'preview' | 'source') => {
    if (!activeTab) return;
    setFileViewModes(current => ({ ...current, [activeTab.input.id]: mode }));
  };

  const getHtmlPreviewInput = (input: FileEditorInput) => {
    const existing = htmlPreviewInputsRef.current.get(input.id);
    if (existing) return existing;

    const previewInput = new BrowserEditorInput({
      url: 'about:blank',
      projectId: input.projectId,
      projectSource: editorService.projectSource,
    });
    htmlPreviewInputsRef.current.set(input.id, previewInput);
    return previewInput;
  };

  const handleEditorMount = (editor: monaco.editor.IStandaloneCodeEditor) => {
    editorRef.current = editor;

    editor.onDidDispose(() => {
      editorRef.current = null;
    });
  };

  // 拖拽文件到编辑器区域打开
  const handleEditorDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = allowFileDrop ? 'copy' : 'none';
    },
    [allowFileDrop],
  );

  // 拖拽文件到编辑器区域：调用 Service 层处理
  const handleEditorDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!allowFileDrop) return;
      await editorService.openFileFromDragDrop(e.dataTransfer, groupId);
    },
    [allowFileDrop, editorService, groupId],
  );

  if (editorGroup.tabs.length === 0) {
    return (
      <EmptyEditorGroup
        fileTreeVisible={props.fileTreeVisible}
        fileTreeTogglePlacement={props.fileTreeTogglePlacement}
        onToggleFileTree={props.onToggleFileTree}
        onDragOver={handleEditorDragOver}
        onDrop={handleEditorDrop}
      />
    );
  }

  return (
    <EditorToolbarContext.Provider value={toolbarContextValue}>
      <MonacoThemeInitializer />
      <div
        ref={containerRef}
        className='flex w-full flex-col h-full overflow-hidden !outline-none'
        onDragOver={handleEditorDragOver}
        onDrop={handleEditorDrop}
      >
        <EditorGroupTabBar
          editorGroup={editorGroup}
          layoutModel={layoutModel}
          tabs={editorGroup.tabs}
          activeIndex={editorGroup.tabs.indexOf(activeTab!)}
          onTabSelect={handleTabSelect}
          onTabClose={handleTabClose}
          onSaveAll={handleSaveAll}
          onCloseAll={handleCloseAll}
          onTabReorder={handleTabReorder}
          fileViewMode={activeFileViewMode}
          onFileViewModeChange={handleFileViewModeChange}
          onClose={onClose}
          toolbarActions={toolbarActions}
          workingDir={props.workingDir}
          allowLocalOpenWith={props.allowLocalOpenWith}
          fileTreeVisible={props.fileTreeVisible}
          onToggleFileTree={props.onToggleFileTree}
          fileTreeTogglePlacement={props.fileTreeTogglePlacement}
          hideActions={groupId === SUBAGENT_EDITOR_GROUP_ID}
        />

        <div className='flex-1 overflow-hidden'>
          {editorGroup.tabs
            .filter(tab => tab.input instanceof PlanEditorInput)
            .map(tab => (
              <div
                key={tab.input.id}
                className='h-full'
                style={{ display: tab === activeTab ? undefined : 'none' }}
              >
                <PlanEditorPane
                  input={tab.input as PlanEditorInput}
                  tabState={tab}
                  editorGroup={editorGroup}
                />
              </div>
            ))}
          {activeTab && !(activeTab.input instanceof PlanEditorInput) && (
            <>
              {activeTab.input instanceof FileEditorInput &&
                (() => {
                  const input = activeTab.input as FileEditorInput;
                  if (
                    !input.wasConflictFile &&
                    input.model?.content &&
                    ConflictParser.hasConflicts(input.model.content)
                  ) {
                    input.markAsConflictFile();
                  }
                  return input.wasConflictFile ? (
                    <FileConflictEditorPane
                      key={input.id}
                      input={input}
                      tabState={activeTab}
                      editorGroup={editorGroup}
                    />
                  ) : input.filePath.toLowerCase().endsWith('.md') &&
                    activeFileViewMode === 'preview' ? (
                    <MarkdownPreviewPane
                      key={input.id}
                      input={input}
                      tabState={activeTab}
                      editorGroup={editorGroup}
                      mode='preview'
                    />
                  ) : /\.html?$/i.test(input.filePath) && activeFileViewMode === 'preview' ? (
                    <BrowserEditorPane
                      key={`html-preview-${input.id}`}
                      input={getHtmlPreviewInput(input)}
                      externalNonce={1}
                      externalUrl={URI.file(input.resource).toString()}
                      hideTabBar
                      hideUploadRawDataButton
                      showPreviewTargetMenu={false}
                    />
                  ) : (
                    <FileEditorPane
                      input={input}
                      tabState={activeTab}
                      editorGroup={editorGroup}
                      onEditorMount={handleEditorMount}
                    />
                  );
                })()}
              {activeTab.input instanceof DiffEditorInput &&
                (activeFileViewMode === 'preview' &&
                activeMarkdownPreviewSource instanceof FileEditorInput ? (
                  <MarkdownPreviewPane
                    key={`diff-markdown-preview-${activeTab.input.id}`}
                    input={activeMarkdownPreviewSource}
                    tabState={activeTab}
                    editorGroup={editorGroup}
                    mode='preview'
                  />
                ) : activeFileViewMode === 'preview' && activeHtmlPreviewSource ? (
                  <HtmlSnapshotPreviewPane
                    key={`diff-html-preview-${activeTab.input.id}`}
                    input={activeHtmlPreviewSource}
                    projectSource={editorService.projectSource}
                  />
                ) : (
                  <DiffEditorPane
                    key={activeTab.input.id}
                    input={activeTab.input}
                    tabState={activeTab}
                    editorGroup={editorGroup}
                  />
                ))}
              {activeTab.input instanceof ChangesEditorInput && (
                <ChangesEditorPane key={activeTab.input.id} input={activeTab.input} />
              )}
              {activeTab.input instanceof PdfEditorInput && (
                <PdfEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof ImageEditorInput && (
                <ImageEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof MediaEditorInput && (
                <MediaEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof OfficeEditorInput && (
                <OfficeEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof CsvEditorInput && (
                <CsvEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof XlsxEditorInput && (
                <XlsxEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
              {activeTab.input instanceof MarkdownPreviewInput && (
                <MarkdownPreviewPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                  mode={activeFileViewMode ?? 'preview'}
                />
              )}
              {activeTab.input instanceof SubagentEditorInput && (
                <SubagentEditorPane
                  key={activeTab.input.id}
                  input={activeTab.input}
                  tabState={activeTab}
                  editorGroup={editorGroup}
                />
              )}
            </>
          )}
        </div>
      </div>
    </EditorToolbarContext.Provider>
  );
});

EditorGroupView.displayName = 'EditorGroupView';
