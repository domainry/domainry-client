import { useEffect } from 'react';
import type { EditorTabModel, EditorTab } from '../../../models/EditorTabModel';

interface UseEditorShortcutsParams {
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeTab: EditorTab | null;
  editorTabModel: EditorTabModel;
  hasUnsavedChanges: boolean;
  handleCloseTab: (tabId: string) => void;
  handleSaveTab: (tabId: string) => Promise<void>;
  handleSaveAll: () => Promise<void>;
  reopenLastClosedTab: (openFileInTab: (filePath: string) => Promise<void>) => void;
  openFileInTab: (filePath: string) => Promise<void>;
}

export function useEditorShortcuts({
  containerRef,
  activeTab,
  editorTabModel,
  hasUnsavedChanges,
  handleCloseTab,
  handleSaveTab,
  handleSaveAll,
  reopenLastClosedTab,
  openFileInTab,
}: UseEditorShortcutsParams) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!containerRef.current?.contains(document.activeElement)) return;

      const isModifierPressed = e.metaKey || e.ctrlKey;
      if (!isModifierPressed) return;

      if (e.key === 's' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        if (activeTab && activeTab.type === 'file' && activeTab.isDirty) {
          void handleSaveTab(activeTab.id);
        }
        return;
      }

      if (e.key === 's' && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        void handleSaveAll();
        return;
      }

      if (e.key === 'w') {
        e.preventDefault();
        e.stopPropagation();
        if (activeTab) {
          handleCloseTab(activeTab.id);
        }
        return;
      }

      if (e.shiftKey && e.key === 'T') {
        e.preventDefault();
        e.stopPropagation();
        reopenLastClosedTab(openFileInTab);
        return;
      }

      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const currentIndex = editorTabModel.tabs.findIndex(tab => tab.id === activeTab?.id);
        if (currentIndex !== -1 && editorTabModel.tabs.length > 1) {
          const nextIndex = (currentIndex + 1) % editorTabModel.tabs.length;
          const nextTab = editorTabModel.tabs[nextIndex];
          editorTabModel.switchTab(nextTab.id);
        }
        return;
      }

      if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const currentIndex = editorTabModel.tabs.findIndex(tab => tab.id === activeTab?.id);
        if (currentIndex !== -1 && editorTabModel.tabs.length > 1) {
          const prevIndex = currentIndex === 0 ? editorTabModel.tabs.length - 1 : currentIndex - 1;
          const prevTab = editorTabModel.tabs[prevIndex];
          editorTabModel.switchTab(prevTab.id);
        }
        return;
      }

      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        const tabIndex = parseInt(e.key) - 1;
        if (tabIndex < editorTabModel.tabs.length) {
          const targetTab = editorTabModel.tabs[tabIndex];
          editorTabModel.switchTab(targetTab.id);
        }
        return;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    containerRef,
    activeTab,
    editorTabModel,
    handleCloseTab,
    handleSaveTab,
    hasUnsavedChanges,
    handleSaveAll,
    reopenLastClosedTab,
    openFileInTab,
  ]);
}
