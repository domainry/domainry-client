import type { GitCommands } from '@verdent/main/types';
import { useCallback, useEffect, useState } from 'react';
import type { ProjectModel } from '../../../models/ProjectModel';
import { WorkspaceModel } from '../../../models/WorkspaceModel';
import { ipcEvent } from '../../../services/IPCService';

export interface GitDataState {
  gitCommands: GitCommands | null;
  hasChangesToRebase: boolean;
  willRebaseConflict: boolean;
  hasRemote: boolean;
  remoteInfo: {
    url: string;
    service: string;
    path: string;
  } | null;
}

export function useGitData(workspace: WorkspaceModel | undefined, project: ProjectModel) {
  const [gitCommands, setGitCommands] = useState<GitCommands | null>(null);
  const [hasChangesToRebase, setHasChangesToRebase] = useState(false);
  const [willRebaseConflict, setWillRebaseConflict] = useState(false);
  const [hasRemote, setHasRemote] = useState(false);
  const [remoteInfo, setRemoteInfo] = useState<{
    url: string;
    service: string;
    path: string;
  } | null>(null);

  const projectId = project.id;

  const fetchGitData = useCallback(async () => {
    try {
      if (!workspace) return;
      const workingDir = workspace.path;
      const gitTransport = workspace.transport.git;
      const [gitCommandsResult, hasChanges, willConflict] = await Promise.all([
        gitTransport.getGitCommands(projectId, workingDir),
        gitTransport.hasChangesToRebase(projectId, workingDir),
        gitTransport.willRebaseConflict(projectId, workingDir),
      ]);

      const gitCommands: GitCommands = {
        rebaseCommands: gitCommandsResult.rebase,
        squashCommands: gitCommandsResult.squash,
        currentBranch: gitCommandsResult.currentBranch ?? undefined,
        mainBranch: gitCommandsResult.mainBranch ?? undefined,
      };

      setGitCommands(gitCommands);
      setHasChangesToRebase(hasChanges);
      setWillRebaseConflict(willConflict);

      try {
        const [hasRemoteResult, remoteInfoResult] = await Promise.all([
          gitTransport.hasRemote(projectId, workingDir),
          gitTransport.getRemoteInfo(projectId, workingDir),
        ]);

        setHasRemote(hasRemoteResult);
        setRemoteInfo(remoteInfoResult);
      } catch (remoteError) {
        console.error('Failed to check remote status:', remoteError);
        setHasRemote(false);
      }
    } catch (error) {
      console.error('[useGitData] Error loading git data:', error);
    }
  }, [workspace, projectId]);

  const refreshGitData = useCallback(async () => {
    await fetchGitData();
  }, [fetchGitData]);

  useEffect(() => {
    refreshGitData();
  }, [refreshGitData]);

  useEffect(() => {
    const handleBranchChanged = (_event: unknown, projectId: number) => {
      if (project.sourceKind === 'local' && projectId === project.id) {
        refreshGitData();
      }
    };

    const cleanup = ipcEvent.on('git:branch-changed', handleBranchChanged);

    return () => {
      cleanup();
    };
  }, [project.id, project.sourceKind, refreshGitData]);

  return {
    gitCommands,
    hasChangesToRebase,
    willRebaseConflict,
    hasRemote,
    remoteInfo,
    refreshGitData,
  };
}
