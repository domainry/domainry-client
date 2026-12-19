import type * as monaco from 'monaco-editor';
import { useCallback, useRef } from 'react';
import type { EditorTabModel, EditorTab, FileEditorTab } from '../../../models/EditorTabModel';
import { ipcService } from '../../../services/IPCService';
import { confirmDialog } from '../../../utils/dialog';
import { isAbsolutePath, joinPathSegments } from '../../../utils/filePath';
import { toastController } from '@/components/Toast';

function hasFilePath(tab: EditorTab): tab is FileEditorTab {
  return tab.type === 'file' || tab.type === 'diff' || tab.type === 'pdf';
}

interface UseTabOperationsParams {
  editorTabModel: EditorTabModel;
  effectiveProjectPath: string | undefined;
  effectiveProjectId: number | undefined;
  onFileSelect?: (filePath: string | null) => void;
  onClose: () => void;
  editorRef: React.RefObject<monaco.editor.IStandaloneCodeEditor | null>;
  activeTab: EditorTab | null;
}

export function useTabOperations({
  editorTabModel,
  effectiveProjectPath,
  effectiveProjectId,
  onFileSelect,
  onClose,
  editorRef,
  activeTab,
}: UseTabOperationsParams) {
  const closedTabsRef = useRef<string[]>([]);
  const pendingSavesRef = useRef<Map<string, number>>(new Map());

  const loadFileForTab = useCallback(
    async (tabId: string): Promise<void> => {
      const tab = editorTabModel.tabs.find(t => t.id === tabId);
      if (!tab || !effectiveProjectPath || !effectiveProjectId) return;
      if (!hasFilePath(tab)) return;

      try {
        const fullPath = isAbsolutePath(tab.filePath)
          ? tab.filePath
          : joinPathSegments(effectiveProjectPath, tab.filePath);
        const content = await ipcService.file.readFile(effectiveProjectId, fullPath);
        editorTabModel.updateTabContent(tabId, content);
        // updateTabContent already sets isUnavailable to false
      } catch (error) {
        console.warn('File unavailable:', error);
        editorTabModel.markTabUnavailable(tabId);
      }
    },
    [editorTabModel, effectiveProjectId, effectiveProjectPath],
  );

  const handleTabSelect = useCallback(
    async (tab: EditorTab) => {
      if (activeTab && activeTab.type === 'file' && editorRef.current) {
        const viewState = editorRef.current.saveViewState();
        if (viewState) {
          editorTabModel.updateTabViewState(activeTab.id, viewState);
        }
      }

      editorTabModel.switchTab(tab.id);

      if (tab.type === 'file' && !tab.content && effectiveProjectPath && effectiveProjectId) {
        await loadFileForTab(tab.id);
      }

      if (hasFilePath(tab)) {
        onFileSelect?.(tab.filePath);
      } else {
        onFileSelect?.(null);
      }
    },
    [
      activeTab,
      editorTabModel,
      effectiveProjectPath,
      effectiveProjectId,
      onFileSelect,
      loadFileForTab,
      editorRef,
    ],
  );

  const closeTabInternal = useCallback(
    (tabId: string) => {
      const tab = editorTabModel.tabs.find(t => t.id === tabId);
      if (tab && hasFilePath(tab)) {
        closedTabsRef.current.push(tab.filePath);
      }

      const isClosingActiveTab = activeTab?.id === tabId;

      const isFinnalTabClosed = editorTabModel.closeTab(tabId, true);
      if (isFinnalTabClosed) {
        onFileSelect?.(null);
        onClose();
      } else if (isClosingActiveTab) {
        const newActiveTab = editorTabModel.activeTab;
        if (newActiveTab) {
          if (hasFilePath(newActiveTab)) {
            onFileSelect?.(newActiveTab.filePath);
          } else {
            onFileSelect?.(null);
          }
        }
      }
    },
    [editorTabModel, onFileSelect, activeTab, onClose],
  );

  const handleSaveTab = useCallback(
    async (tabId: string) => {
      const tab = editorTabModel.tabs.find(t => t.id === tabId);
      if (!tab || tab.type !== 'file' || !effectiveProjectPath || !effectiveProjectId) return;

      const fileKey = tab.filePath;
      const marker = Date.now();
      pendingSavesRef.current.set(fileKey, marker);

      let saveSucceeded = false;
      try {
        const fullPath = joinPathSegments(effectiveProjectPath, tab.filePath);
        await ipcService.file.writeFile(effectiveProjectId, fullPath, tab.content);
        editorTabModel.saveTab(tabId);
        saveSucceeded = true;
      } catch (error) {
        console.error('Failed to save file:', error);
        toastController.error({ title: 'Error', description: 'Failed to save file' });
      } finally {
        if (saveSucceeded) {
          setTimeout(() => {
            const lastMarker = pendingSavesRef.current.get(fileKey);
            if (lastMarker === marker) {
              pendingSavesRef.current.delete(fileKey);
            }
          }, 1500);
        } else {
          pendingSavesRef.current.delete(fileKey);
        }
      }
    },
    [effectiveProjectId, effectiveProjectPath, editorTabModel],
  );

  const confirmSaveBeforeAction = useCallback(
    async (tabId: string, action: 'close' | 'reload'): Promise<void> => {
      const tab = editorTabModel.tabs.find(t => t.id === tabId);
      if (!tab || tab.type !== 'file') return;

      const message =
        action === 'close'
          ? `"${tab.fileName}" has unsaved changes. Do you want to save?`
          : `"${tab.fileName}" has been modified on disk. Do you want to discard your changes?`;

      const userChoice = await confirmDialog(message);

      if (action === 'close') {
        if (userChoice) {
          await handleSaveTab(tabId);
        }
        closeTabInternal(tabId);
      } else if (action === 'reload') {
        if (userChoice) {
          await loadFileForTab(tabId);
        }
      }
    },
    [closeTabInternal, editorTabModel, handleSaveTab, loadFileForTab],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const tab = editorTabModel.tabs.find(t => t.id === tabId);
      if (!tab) return;

      if (tab.isDirty) {
        void confirmSaveBeforeAction(tabId, 'close');
        return;
      }

      closeTabInternal(tabId);
    },
    [editorTabModel, closeTabInternal, confirmSaveBeforeAction],
  );

  const closeOtherTabsInternal = useCallback(
    (keepTabId: string) => {
      const toClose = editorTabModel.tabs.filter(t => t.id !== keepTabId).map(t => t.id);
      toClose.forEach(id => closeTabInternal(id));
    },
    [closeTabInternal, editorTabModel],
  );

  const closeAllTabsInternal = useCallback(() => {
    const toClose = editorTabModel.tabs.map(t => t.id);
    toClose.forEach(id => closeTabInternal(id));
    onFileSelect?.(null);
  }, [closeTabInternal, editorTabModel.tabs, onFileSelect]);

  const handleSaveAll = useCallback(async () => {
    const dirtyTabs = editorTabModel.tabs.filter(
      (t): t is FileEditorTab => t.type === 'file' && t.isDirty,
    );
    for (const tab of dirtyTabs) {
      await handleSaveTab(tab.id);
    }
  }, [editorTabModel.tabs, handleSaveTab]);

  const reopenLastClosedTab = useCallback((openFileInTab: (filePath: string) => Promise<void>) => {
    const last = closedTabsRef.current.pop();
    if (last) {
      void openFileInTab(last);
    }
  }, []);

  return {
    loadFileForTab,
    handleTabSelect,
    handleCloseTab,
    handleSaveTab,
    handleSaveAll,
    closeOtherTabsInternal,
    closeAllTabsInternal,
    reopenLastClosedTab,
    pendingSavesRef,
  };
}
