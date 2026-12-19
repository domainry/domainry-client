import type { ModelTransport } from '../../models/modelTransport';
import { ipcService } from '../IPCService';
import { logTransportTrace } from '../transportDebug';

export type EditorModelTransport = Partial<Pick<ModelTransport, 'file' | 'git' | 'lsp'>>;

export function resolveEditorModelTransport(
  transport?: EditorModelTransport,
): Pick<ModelTransport, 'file' | 'git' | 'lsp'> {
  if (!transport?.file || !transport?.git || !transport?.lsp) {
    logTransportTrace('resolveEditorModelTransport.fallback', {
      missingFile: !transport?.file,
      missingGit: !transport?.git,
      missingLsp: !transport?.lsp,
      transport,
    });
  }
  return {
    file: transport?.file ?? ipcService.file,
    git: transport?.git ?? ipcService.git,
    lsp: transport?.lsp ?? ipcService.lsp,
  };
}

export function resolveFileTransport(
  transport?: Partial<Pick<ModelTransport, 'file'>>,
): Pick<ModelTransport, 'file'> {
  if (!transport?.file) {
    logTransportTrace('resolveFileTransport.fallback', {
      missingFile: true,
      transport,
    });
  }
  return {
    file: transport?.file ?? ipcService.file,
  };
}
