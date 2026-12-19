import { t } from '@lingui/core/macro';
import type { ChangesEditorTab } from '@verdent/shared';
import { useMemo } from 'react';
import { appController } from '../../../../models/AppController';
import { createTabContextFromProject } from '../../../../utils/createTabContext';
import { useTheme } from '../../../ThemeContext';
import { ChangesEditorTab as ChangesEditorComponent } from '../../ChangesEditorTab';
import type { TabComponentProps, TabDescriptor } from '../types';

interface ChangesTabParams {
  sessionId?: string;
  fromCheckpointId?: string;
  toCheckpointId?: string;
  commitHash?: string;
  commitMessage?: string;
  projectId?: number;
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  displayName?: string;
}

const generateChangesTabId = (params: ChangesTabParams): string => {
  if (params.commitHash && params.projectId) {
    return `commit:${params.projectId}:${params.commitHash}`;
  } else if (params.sessionId && params.fromCheckpointId && params.toCheckpointId) {
    return `changes:${params.sessionId}:${params.fromCheckpointId}:${params.toCheckpointId}`;
  } else if (params.sessionId) {
    return `changes:${params.sessionId}:full`;
  }
  return `changes-${Date.now()}`;
};

const generateChangesFileName = (params: ChangesTabParams): string => {
  if (params.displayName) {
    return params.displayName;
  }

  if (params.commitHash) {
    const shortHash = params.commitHash.substring(0, 7);
    if (params.commitMessage) {
      const firstLine = params.commitMessage.split('\n')[0];
      const truncatedMessage = firstLine.length > 20 ? `${firstLine.slice(0, 20)}...` : firstLine;
      return `${shortHash} - ${truncatedMessage}`;
    }
    return shortHash;
  } else if (params.fromCheckpointId && params.toCheckpointId) {
    return t`Step Changes`;
  } else if (params.sessionId) {
    return t`Task Changes`;
  }
  return t`Changes`;
};

const ChangesTabComponent = ({ tab }: TabComponentProps<ChangesEditorTab>) => {
  const { theme } = useTheme();
  const isDarkMode = theme === 'dark';

  // Resolve workingDir at runtime for commit diff mode
  const workingDir = useMemo(() => {
    if (!tab.commitHash || !tab.projectId) return undefined;
    const project = appController.projects.find(p => p.id === tab.projectId);
    return project?.activeWorkspace?.multiRepoModel.activeGitModel?.workingDir;
  }, [tab.commitHash, tab.projectId]);

  const handleOpenFile = async (path: string) => {
    const project = appController.activeProject;
    if (!project) return;

    const layout = project.activeSessionLayout;
    if (!layout) return;

    const tabContext = createTabContextFromProject(project);
    await layout.editorTabModel.openFile(path, undefined, tabContext);
  };

  return (
    <ChangesEditorComponent
      sessionId={tab.sessionId}
      fromCheckpointId={tab.fromCheckpointId}
      toCheckpointId={tab.toCheckpointId}
      commitHash={tab.commitHash}
      projectId={tab.projectId}
      workingDir={workingDir}
      targetFile={tab.targetFile}
      targetLine={tab.targetLine}
      targetLineEnd={tab.targetLineEnd}
      isDarkMode={isDarkMode}
      onOpenFileInEditor={handleOpenFile}
    />
  );
};

export const changesTabDescriptor: TabDescriptor<ChangesEditorTab, ChangesTabParams> = {
  type: 'changes',

  getId: params => generateChangesTabId(params),

  create: params => ({
    type: 'changes',
    id: generateChangesTabId(params),
    fileName: generateChangesFileName(params),
    sessionId: params.sessionId,
    fromCheckpointId: params.fromCheckpointId,
    toCheckpointId: params.toCheckpointId,
    commitHash: params.commitHash,
    projectId: params.projectId,
    targetFile: params.targetFile,
    targetLine: params.targetLine,
    targetLineEnd: params.targetLineEnd,
    isDirty: false,
  }),

  Component: ChangesTabComponent,

  capabilities: {
    canSave: false,
    showFileIcon: false,
    canDrag: true,
  },
};
