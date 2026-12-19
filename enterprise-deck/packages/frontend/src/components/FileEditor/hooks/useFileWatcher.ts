import type { FileChangeEvent } from '@verdent/main/types';
import type { IpcRendererEvent } from 'electron';
import { useEffect } from 'react';
import type { EditorTabModel } from '../../../models/EditorTabModel';
import { ipcEvent } from '../../../services/IPCService';

interface UseFileWatcherParams {
  effectiveProjectId: number | undefined;
  editorTabModel: EditorTabModel;
  loadFileForTab: (tabId: string) => Promise<void>;
  pendingSavesRef: React.MutableRefObject<Map<string, number>>;
}

export function useFileWatcher({
  effectiveProjectId,
  editorTabModel,
  loadFileForTab,
  pendingSavesRef,
}: UseFileWatcherParams) {
  useEffect(() => {
    if (!effectiveProjectId) return;

    const handler = (_event: IpcRendererEvent, data: FileChangeEvent) => {
      if (data.projectId !== effectiveProjectId) return;

      for (const change of data.changes) {
        // 仅关心文件更改与新增、删除
        if (!['change', 'add', 'unlink'].includes(change.type)) continue;

        const tab = editorTabModel.tabs.find(
          t => t.type === 'file' && t.filePath === change.relativePath,
        );
        if (!tab || tab.type !== 'file') continue;

        if (change.type === 'unlink') {
          editorTabModel.markTabUnavailable(tab.id);
          continue;
        }

        if (tab.isUnavailable) {
          editorTabModel.updateTabContent(tab.id, tab.content);
        }

        const pendingMarker = pendingSavesRef.current.get(tab.filePath);
        if (pendingMarker) {
          void loadFileForTab(tab.id);
          continue;
        }

        if (tab.isDirty) {
          // 脏文件保持编辑器内容，不重新加载磁盘内容
          continue;
        } else {
          void loadFileForTab(tab.id);
        }
      }
    };

    const unsubscribe = ipcEvent.on('file:changed', handler);
    return unsubscribe;
  }, [effectiveProjectId, editorTabModel, loadFileForTab, pendingSavesRef]);
}
