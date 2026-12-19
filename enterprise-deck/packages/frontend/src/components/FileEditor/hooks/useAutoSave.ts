import { useEffect, useRef } from 'react';
import type { EditorTab } from '../../../models/EditorTabModel';

interface UseAutoSaveParams {
  activeTab: EditorTab | null;
  hasUnsavedChanges: boolean;
  autoSave: boolean;
  autoSaveDelay: number;
  handleSaveTab: (tabId: string) => Promise<void>;
}

export function useAutoSave({
  activeTab,
  hasUnsavedChanges,
  autoSave,
  autoSaveDelay,
  handleSaveTab,
}: UseAutoSaveParams) {
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const activeFileContent = activeTab && activeTab.type === 'file' ? activeTab.content : undefined;

  useEffect(() => {
    if (autoSave && hasUnsavedChanges && activeTab) {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
        void handleSaveTab(activeTab.id);
      }, autoSaveDelay);
    }
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [activeFileContent, autoSave, autoSaveDelay, hasUnsavedChanges, handleSaveTab, activeTab]);
}
