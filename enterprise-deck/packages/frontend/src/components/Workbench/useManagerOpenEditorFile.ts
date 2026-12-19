import { workspaceContainerRegistry } from '../../services/WorkspaceContainerRegistry';
import { useEffect } from 'react';

import { ipcEvent } from '../../services/IPCService';

import { isManagerWindow } from '../../utils/windowRuntime';
import { STANDALONE_WORKSPACE_ID } from './DetailView/views/extension/standaloneEditorIds';
import { workbenchModel } from './WorkbenchModel';

const waitForStandaloneEditorServices = () =>
  Promise.race([
    workspaceContainerRegistry.waitForServices(STANDALONE_WORKSPACE_ID),
    new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 3000)),
  ]);

export function useManagerOpenEditorFile(): void {
  useEffect(() => {
    if (!isManagerWindow()) return;

    return ipcEvent.on('manager:open-editor-file', (_event, payload) => {
      void (async () => {
        workbenchModel.openDetail('extension-editor', { standalone: true });

        const services = await waitForStandaloneEditorServices();
        if (!services?.editorService) {
          console.error('[manager:open-editor-file] manager-standalone editor service unavailable');
          return;
        }

        await services.editorService.openExternalFile(payload.filePath, 'default', {
          pinned: false,
          ...(payload.lineNumber !== undefined ? { lineNumber: payload.lineNumber } : {}),
          ...(payload.lineNumberEnd !== undefined ? { lineNumberEnd: payload.lineNumberEnd } : {}),
        });
      })().catch(error => {
        console.error('[manager:open-editor-file] failed to open file:', error);
      });
    });
  }, []);
}
