import type { ModelTransport } from './modelTransport';
import { ipcService } from '../services/IPCService';
import { logTransportTrace } from '../services/transportDebug';

export type GitModelTransport = Partial<Pick<ModelTransport, 'git' | 'file'>>;
export type MultiRepoModelTransport = Partial<Pick<ModelTransport, 'git' | 'gitRepo' | 'file'>>;

export function resolveGitModelTransport(
  transport?: GitModelTransport,
): Pick<ModelTransport, 'git' | 'file'> {
  if (!transport?.git || !transport?.file) {
    logTransportTrace('resolveGitModelTransport.fallback', {
      missingGit: !transport?.git,
      missingFile: !transport?.file,
      transport,
    });
  }
  return {
    git: transport?.git ?? ipcService.git,
    file: transport?.file ?? ipcService.file,
  };
}

export function resolveMultiRepoModelTransport(
  transport?: MultiRepoModelTransport,
): Pick<ModelTransport, 'git' | 'gitRepo' | 'file'> {
  if (!transport?.git || !transport?.gitRepo || !transport?.file) {
    logTransportTrace('resolveMultiRepoModelTransport.fallback', {
      missingGit: !transport?.git,
      missingGitRepo: !transport?.gitRepo,
      missingFile: !transport?.file,
      transport,
    });
  }
  return {
    git: transport?.git ?? ipcService.git,
    gitRepo: transport?.gitRepo ?? ipcService.gitRepo,
    file: transport?.file ?? ipcService.file,
  };
}
