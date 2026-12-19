export type ProjectWindowPanelType = 'chatbox' | 'leftPanel' | 'detailPanel' | 'sidebar';
export type ProjectWindowLeftSidebarTab = 'explorer' | 'git' | 'search';
export type ProjectWindowDetailPanelTab = 'diff' | 'raw' | 'editor' | 'vibe';

export interface ProjectWindowFileNavigationIntent {
  type: 'file';
  filePath: string;
  lineNumber?: number;
  lineNumberEnd?: number;
}

export interface ProjectWindowIncrementalDiffNavigationIntent {
  type: 'incrementalDiff';
  filePath: string;
  original: string;
  modified: string;
  label?: string;
  uniqueId?: string;
}

export interface ProjectWindowChangesNavigationIntent {
  type: 'changes';
  fromCheckpointId?: string;
  toCheckpointId?: string;
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number;
  displayName?: string;
}

export interface ProjectWindowMarkdownPreviewNavigationIntent {
  type: 'markdownPreview';
  filePath: string;
  displayName?: string;
}

export interface ProjectWindowPanelNavigationIntent {
  type: 'panel';
  panelType: ProjectWindowPanelType;
  leftSidebarTab?: ProjectWindowLeftSidebarTab;
  detailPanelTab?: ProjectWindowDetailPanelTab;
}

export interface ProjectWindowGitDiffNavigationIntent {
  type: 'gitDiff';
  filePath: string;
  staged: boolean;
  gitWorkingDir?: string;
}

export interface ProjectWindowPlanNavigationIntent {
  type: 'plan';
  toolReqId: string;
  markdown: string;
  editable: boolean;
  title?: string;
  workspaceId: string;
  projectId: number;
  workingDir: string;
}

export interface ProjectWindowSubagentNavigationIntent {
  type: 'subagent';
  toolReqId: string;
  sessionId: string;
  subagentName: string;
  workingTree?: import('./chat-state.js').AgentWorkingTreeData;
  scene?: string;
}

export interface ProjectWindowTerminalCommandNavigationIntent {
  type: 'terminalCommand';
  command: string;
}

export interface ProjectWindowInjectPromptNavigationIntent {
  type: 'injectPrompt';
  text: string;
}

export type ProjectWindowNavigationIntent =
  | ProjectWindowFileNavigationIntent
  | ProjectWindowIncrementalDiffNavigationIntent
  | ProjectWindowChangesNavigationIntent
  | ProjectWindowMarkdownPreviewNavigationIntent
  | ProjectWindowPanelNavigationIntent
  | ProjectWindowGitDiffNavigationIntent
  | ProjectWindowPlanNavigationIntent
  | ProjectWindowSubagentNavigationIntent
  | ProjectWindowTerminalCommandNavigationIntent
  | ProjectWindowInjectPromptNavigationIntent;
