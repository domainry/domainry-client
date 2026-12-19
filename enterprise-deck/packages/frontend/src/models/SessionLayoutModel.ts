import {
  type WorkspaceServices,
  workspaceContainerRegistry,
} from '../services/WorkspaceContainerRegistry';
import type { OpenIncrementalDiffParams } from '@/services/editor/EditorService';
import type { AgentWorkingTreeData, ToolCallStatus } from '@verdent/shared';
import { LayoutPriority } from 'allotment';
import { debug } from 'debug';
import { type IReactionDisposer, makeAutoObservable, observable, reaction } from 'mobx';
import type { AgentWorkingTreeScene } from '../components/ChatMessage/context/AgentWorkingTreeContext';
import type { TabContext } from '../components/FileEditor/registry';
import { LAYOUT_WIDTHS } from '../constants/layout';
import { openFileIntent } from '../services/editor/openFileIntent';
import { PlanEditorInput } from '../services/editor/PlanEditorInput';
import type { ProjectRef, ProjectSourceKind } from './projectSource';
import {
  SUBAGENT_EDITOR_GROUP_ID,
  SubagentEditorInput,
} from '../services/editor/SubagentEditorInput';

import {
  isAudioFilePath,
  isBinaryFilePath,
  isImageFilePath,
  isVideoFilePath,
} from '../utils/FileTypeUtils';
import { appController } from './AppController';
import { EditorTabModel } from './EditorTabModel';

export type SessionLayoutPanelType = 'chatbox' | 'leftPanel' | 'detailPanel' | 'sidebar';

export type DetailViewTab = 'diff' | 'raw' | 'editor' | 'vibe';

export interface SessionLayoutPanel {
  type: SessionLayoutPanelType;
  width: number;
  priority?: LayoutPriority;
  minWidth?: number;
  visible: boolean;
}

const log = debug('verdent:session-layout');
const EDITOR_SERVICES_WAIT_TIMEOUT_MS = 3000;

async function waitForWorkspaceServices(
  servicesKey: string,
): Promise<WorkspaceServices | undefined> {
  const existing = workspaceContainerRegistry.get(servicesKey);
  if (existing) return existing;

  return Promise.race([
    workspaceContainerRegistry.waitForServices(servicesKey),
    new Promise<undefined>(resolve => {
      setTimeout(() => resolve(undefined), EDITOR_SERVICES_WAIT_TIMEOUT_MS);
    }),
  ]);
}

function resolveLayoutProject(projectRef: ProjectRef | undefined, workspaceId: string | undefined) {
  if (projectRef) {
    return appController.getProjectByRef(projectRef);
  }
  if (!workspaceId) {
    return undefined;
  }
  return (
    appController.projects.find(project => project.findWorkspaceById(workspaceId))
  );
}

function clampTerminalHeight(totalHeight: number, rawHeight: number): number {
  const min = LAYOUT_WIDTHS.MIN_TERMINAL_HEIGHT;
  const max = Math.max(min, totalHeight - LAYOUT_WIDTHS.MIN_TOP_PANE_HEIGHT);
  return Math.min(Math.max(rawHeight, min), max);
}

export interface SessionLayoutOptions {
  availableDetailViewTabs: DetailViewTab[];
}

export interface DetailPanelOpenOptions {
  fileTreeVisible?: boolean;
  leftPanelTab?: 'explorer' | 'git' | 'search';
  editorMode?: 'files' | 'subagent';
}

export class SessionLayoutModel {
  projectRef: ProjectRef | undefined;
  workspaceKey: string | undefined;
  verticalSize = (() => {
    const rawHeight = appController.terminalHeight ?? 200;
    const terminalHeight = clampTerminalHeight(900, rawHeight);
    return appController.panelVisibility.terminal
      ? [900 - terminalHeight, terminalHeight]
      : [900, 0];
  })();
  draggedPanelType: SessionLayoutPanelType | null = null;
  hoveredPanelType: SessionLayoutPanelType | null = null;
  terminalVisible = appController.panelVisibility.terminal;
  editorTabModel = new EditorTabModel();
  leftSidebarActiveTab: 'explorer' | 'git' | 'search' = 'explorer';
  extensionActiveTab: 'pulse' | 'browser' | 'editor' | 'terminal' = 'editor';
  extensionFileTreeVisible = true;
  focusMode = false;
  isResizingPanels = false;
  private savedPanelVisibility: {
    chatbox: boolean;
    leftPanel: boolean;
    sidebarCollapsed: boolean;
  } | null = null;

  // For V2 integration
  workspaceId?: string;

  layoutKey = 0;

  // File editor states
  selectedFilePath?: string;

  // Store target file and line for navigation
  targetFile?: string;
  targetLine?: number;
  targetLineEnd?: number; // Optional end line for range selection

  get horizontalPanelWidths() {
    return this.horizontalPanels.map(panel => (panel.visible ? panel.width : 0));
  }

  private static defaultWidthMap: Record<string, number> = {
    sidebar: LAYOUT_WIDTHS.TASK_PANEL_DEFAULT_WIDTH,
    chatbox: LAYOUT_WIDTHS.CHATBOX_DEFAULT_WIDTH,
    detailPanel: LAYOUT_WIDTHS.DETAIL_PANEL_DEFAULT_WIDTH,
    leftPanel: LAYOUT_WIDTHS.LEFT_PANEL_DEFAULT_WIDTH,
  };

  private static getInitialWidth(panelType: string, minWidth: number): number {
    const saved = appController.panelWidths;
    if (!saved || saved[panelType as keyof typeof saved] === undefined) {
      return SessionLayoutModel.defaultWidthMap[panelType] ?? minWidth;
    }
    const savedWidth = saved[panelType as keyof typeof saved] as number;
    return Math.max(savedWidth, minWidth);
  }

  horizontalPanels: SessionLayoutPanel[] = [
    {
      type: 'sidebar',
      width: SessionLayoutModel.getInitialWidth(
        'sidebar',
        LAYOUT_WIDTHS.TASK_PANEL_COLLAPSED_WIDTH,
      ),
      minWidth: LAYOUT_WIDTHS.TASK_PANEL_COLLAPSED_WIDTH,
      visible: appController.panelVisibility.agent,
    },
    {
      type: 'chatbox',
      width: SessionLayoutModel.getInitialWidth('chatbox', LAYOUT_WIDTHS.CHATBOX_PANEL_MIN_WIDTH),
      priority: LayoutPriority.High,
      minWidth: LAYOUT_WIDTHS.CHATBOX_PANEL_MIN_WIDTH,
      visible: appController.panelVisibility.agent,
    },
    {
      type: 'detailPanel',
      width: SessionLayoutModel.getInitialWidth(
        'detailPanel',
        LAYOUT_WIDTHS.DETAIL_PANEL_MIN_WIDTH,
      ),
      minWidth: LAYOUT_WIDTHS.DETAIL_PANEL_MIN_WIDTH,
      visible: appController.panelVisibility.detailPanel,
    },
    {
      type: 'leftPanel',
      width: SessionLayoutModel.getInitialWidth('leftPanel', LAYOUT_WIDTHS.LEFT_PANEL_MIN_WIDTH),
      minWidth: LAYOUT_WIDTHS.LEFT_PANEL_MIN_WIDTH,
      visible: appController.panelVisibility.leftPanel,
    },
  ];

  availableDetailViewTabs: DetailViewTab[] = ['raw', 'editor', 'vibe'];

  detailPanelActiveTab: DetailViewTab = 'editor';

  get dragDisabled() {
    return this.horizontalPanels.filter(i => i.visible).length <= 1;
  }

  private initializedPanelOrder = false;

  private disposers: IReactionDisposer[] = [];

  constructor(options: SessionLayoutOptions) {
    makeAutoObservable(this, {
      verticalSize: observable.ref,
      availableDetailViewTabs: false,
    });
    this.availableDetailViewTabs = options.availableDetailViewTabs;

    this.disposers.push(
      reaction(
        () => appController.agentPanelPosition,
        position => {
          this.applyPanelOrder(position);
        },
        { fireImmediately: true },
      ),
    );

    this.disposers.push(
      reaction(
        () => appController.terminalHeight,
        height => {
          if (height === undefined) return;
          const total = this.verticalSize[0] + this.verticalSize[1];
          if (total === 0) return;
          const clamped = clampTerminalHeight(total, height);
          if (this.terminalVisible) {
            this.verticalSize = [total - clamped, clamped];
          }
        },
      ),
    );
  }

  destroy() {
    // biome-ignore lint/suspicious/useIterableCallbackReturn: dispose pattern
    this.disposers.forEach(d => d());
    this.disposers = [];
  }

  setAvailableDetailViewTabs = (tabs: DetailViewTab[]) => {
    this.availableDetailViewTabs = tabs;
  };

  getDetailPanelActiveByType = (tabType: DetailViewTab) => {
    return this.detailPanelActiveTab === tabType && this.getVisibleByType('detailPanel');
  };

  toggleDetailPanelActiveByType = (tabType: DetailViewTab) => {
    if (!this.availableDetailViewTabs.includes(tabType)) return;
    const detailPanelVisible = this.getVisibleByType('detailPanel');
    if (!detailPanelVisible) {
      this.setDetailPanelActiveTab(tabType);
      this.togglePanelByType('detailPanel');
    } else if (this.detailPanelActiveTab === tabType) {
      this.togglePanelByType('detailPanel');
      this.detailPanelActiveTab = 'editor';
    } else {
      this.setDetailPanelActiveTab(tabType);
    }
  };

  setDetailPanelActiveTab = (tabType: DetailViewTab) => {
    if (!this.availableDetailViewTabs.includes(tabType)) return;
    this.detailPanelActiveTab = tabType;
  };

  private static panelVisibilityKeyMap: Partial<
    Record<SessionLayoutPanelType, keyof typeof appController.panelVisibility>
  > = {
    sidebar: 'agent',
    chatbox: 'agent',
    leftPanel: 'leftPanel',
    detailPanel: 'detailPanel',
  };

  private persistPanelVisibility = (panelType: SessionLayoutPanelType, visible: boolean) => {
    const key = SessionLayoutModel.panelVisibilityKeyMap[panelType];
    if (key) {
      appController.setPanelVisibility(key, visible);
    }
  };

  syncPanelVisibility = () => {
    const pv = appController.panelVisibility;
    const setPanelVisible = (type: SessionLayoutPanelType, visible: boolean) => {
      const index = this.findPanelIndex(type);
      if (index === -1) return;
      if (this.horizontalPanels[index].visible !== visible) {
        this.horizontalPanels[index].visible = visible;
      }
    };
    setPanelVisible('sidebar', pv.agent);
    setPanelVisible('chatbox', pv.agent);
    setPanelVisible('leftPanel', pv.leftPanel);
    setPanelVisible('detailPanel', pv.detailPanel);
    if (this.terminalVisible !== pv.terminal) {
      this.terminalVisible = pv.terminal;
      if (pv.terminal && this.verticalSize[1] === 0) {
        const total = this.verticalSize[0] + this.verticalSize[1];
        const h = clampTerminalHeight(total, appController.terminalHeight ?? 200);
        this.verticalSize = [this.verticalSize[0] - h, h];
      } else if (!pv.terminal && this.verticalSize[1] > 0) {
        this.verticalSize = [this.verticalSize[0] + this.verticalSize[1], 0];
      }
    } else if (pv.terminal && this.verticalSize[1] > 0) {
      const total = this.verticalSize[0] + this.verticalSize[1];
      const h = clampTerminalHeight(total, appController.terminalHeight ?? 200);
      if (this.verticalSize[1] !== h) {
        this.verticalSize = [total - h, h];
      }
    }

    const saved = appController.panelWidths;
    if (saved) {
      this.horizontalPanels.forEach(p => {
        const w = saved[p.type as keyof typeof saved];
        if (typeof w === 'number' && w > 0) {
          p.width = Math.max(p.minWidth ?? 0, w);
        }
      });
    }
  };

  openPanelByType = (
    panelType: SessionLayoutPanelType,
    options?: DetailPanelOpenOptions,
  ) => {
    if (panelType === 'detailPanel') {
      if (this.workspaceId) {
        const project = resolveLayoutProject(this.projectRef, this.workspaceId);
        if (!project && this.projectRef) throw new Error('Editor project is unavailable');
        if (project) {
          if (!appController.router) throw new Error('Workbench navigation is not ready');
          this.editorNavigationIsCurrent = appController.router.openEditor({
            presentation: 'detail',
            target: { kind: 'workspace', ref: { ...project.ref, workspaceId: this.workspaceId } },
            fileTreeVisible: options?.fileTreeVisible, leftPanelTab: options?.leftPanelTab,
            editorMode: options?.editorMode,
          });
        }
      }
    }
    const visible = this.getVisibleByType(panelType);
    if (visible) return;
    this.togglePanelByType(panelType);
  };

  getVisibleByType = (panelType: SessionLayoutPanelType) => {
    return !!this.horizontalPanels.find(panel => panel.type === panelType)?.visible;
  };

  setResizingPanels = (resizing: boolean) => {
    this.isResizingPanels = resizing;
  };

  handleVerticalSizeChange = (size: number[]) => {
    const terminalOpen = size[1] > 0;
    if (terminalOpen) {
      log('handleVerticalSizeChange', size);
      appController.saveTerminalHeight(size[1]);
    }
    this.setTerminalVisible(terminalOpen);
    this.verticalSize = size;
  };

  toggleTerminalVisible = () => {
    this.setTerminalVisible(!this.terminalVisible);
  };

  setTerminalVisible = (visible: boolean) => {
    this.terminalVisible = visible;
    appController.setPanelVisibility('terminal', visible);
    const total = this.verticalSize[0] + this.verticalSize[1];
    const savedHeight = clampTerminalHeight(total, appController.terminalHeight ?? 200);
    if (!visible) {
      this.verticalSize = [this.verticalSize[0] + this.verticalSize[1], 0];
    } else if (this.verticalSize[1] === 0) {
      this.verticalSize = [this.verticalSize[0] - savedHeight, savedHeight];
    }
  };

  handleHorizontalPanelWidthChange = (widths: number[]) => {
    log('handleHorizontalPanelWidthChange', widths);
    this.horizontalPanels = this.horizontalPanels.map((p, index) => ({
      ...p,
      width: widths[index],
    }));
    const saved: Record<string, number> = {};
    let containerWidth = 0;
    this.horizontalPanels.forEach((p, i) => {
      if (widths[i] > 0) {
        saved[p.type] = widths[i];
        containerWidth += widths[i];
      }
    });
    appController.savePanelWidths({
      sidebar: 0,
      chatbox: 0,
      detailPanel: 0,
      leftPanel: 0,
      containerWidth,
      ...saved,
    });
  };

  setDraggedPanel = (panelType: SessionLayoutPanelType | null) => {
    this.draggedPanelType = panelType;
  };

  setHoveredPanel = (panelType: SessionLayoutPanelType | null) => {
    this.hoveredPanelType = panelType;
  };

  reorderPanels = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;

    const newOrder = [...this.horizontalPanels];
    const [movedPanel] = newOrder.splice(fromIndex, 1);
    newOrder.splice(toIndex, 0, movedPanel);

    this.horizontalPanels = newOrder.map(panel => ({
      ...panel,
      width: this.horizontalPanels.find(p => p.type === panel.type)?.width || panel.width,
    }));

    log('reorderPanels', { fromIndex, toIndex, newOrder: newOrder.map(p => p.type) });
  };

  applyPanelOrder = (position: 'agentLeft' | 'agentRight') => {
    const panelMap = new Map(this.horizontalPanels.map(p => [p.type, p]));
    const sidebar = panelMap.get('sidebar')!;
    const chatbox = panelMap.get('chatbox')!;
    const detail = panelMap.get('detailPanel')!;
    const fileTree = panelMap.get('leftPanel')!;

    if (position === 'agentLeft') {
      this.horizontalPanels = [sidebar, chatbox, detail, fileTree];
    } else {
      this.horizontalPanels = [fileTree, detail, chatbox, sidebar];
    }

    if (this.initializedPanelOrder) {
      this.horizontalPanels.forEach(p => {
        p.width = SessionLayoutModel.defaultWidthMap[p.type] ?? p.width;
      });
      appController.clearPanelWidths();
    }
    this.initializedPanelOrder = true;

    log('applyPanelOrder', { position, order: this.horizontalPanels.map(p => p.type) });
    this.layoutKey++;
  };

  findPanelIndex = (panelType: SessionLayoutPanelType): number => {
    return this.horizontalPanels.findIndex(panel => panel.type === panelType);
  };

  closePanelByType = (panelType: SessionLayoutPanelType) => {
    const index = this.findPanelIndex(panelType);
    if (index === -1) return;
    const isVisible = this.getVisibleByType(panelType);
    if (!isVisible) return;
    this.horizontalPanels[index].visible = false;
    if (panelType === 'detailPanel') {
      this.setDetailPanelActiveTab('editor');
    }
    this.persistPanelVisibility(panelType, false);
    log('closePanelByType', { panelType, isVisible, newOrder: this.horizontalPanels });
  };

  togglePanelByType = (panelType: SessionLayoutPanelType) => {
    const index = this.findPanelIndex(panelType);
    if (index === -1) return;
    this.horizontalPanels[index].visible = !this.horizontalPanels[index].visible;
    if (panelType === 'detailPanel' && !this.getVisibleByType('detailPanel')) {
      this.setDetailPanelActiveTab('editor');
    }
    this.persistPanelVisibility(panelType, this.horizontalPanels[index].visible);
    log('togglePanelByType', { panelType, newOrder: this.horizontalPanels });
  };

  selectFile = (filePath: string | null, lineNumber?: number, lineNumberEnd?: number) => {
    const normalizedPath = filePath || undefined;

    // Guard: only update if value actually changed (prevent infinite loops)
    if (
      this.selectedFilePath === normalizedPath &&
      this.targetLine === lineNumber &&
      this.targetLineEnd === lineNumberEnd
    ) {
      return;
    }
    this.selectedFilePath = normalizedPath;
    this.targetFile = normalizedPath;
    this.targetLine = lineNumber;
    this.targetLineEnd = lineNumberEnd;
  };

  openFileEditorTab = async (
    filePath: string,
    lineNumber?: number,
    lineNumberEnd?: number,
    detailOptions?: DetailPanelOpenOptions,
  ) => {
    // Resolve owning project/workspace path from this layout's workspaceId.
    const owningProject = resolveLayoutProject(this.projectRef, this.workspaceId);
    const owningWorkspace = owningProject?.findWorkspaceById(this.workspaceId!);
    const workspacePath = owningWorkspace?.path ?? owningProject?.path;

    // Open detail panel (no-op if already visible). Detail route itself is
    // pushed by openFileIntent below.
    this.setDetailPanelActiveTab('editor');
    if (!this.getVisibleByType('detailPanel')) {
      this.togglePanelByType('detailPanel');
    }

    if (this.workspaceId) {
      await openFileIntent({
        workspaceId: this.workspaceId,
        servicesKey: this.workspaceKey,
        projectId: owningProject?.id,
        projectSource: owningProject?.sourceKind,
        filePath,
        lineNumber,
        lineNumberEnd,
        workspacePath,
        fileTreeVisible: detailOptions?.fileTreeVisible,
      });
      return;
    }

    // Fallback to V1 (no workspaceId bound to this layout)
    this.editorTabModel.focusFileTab(filePath);
    this.selectFile(filePath, lineNumber, lineNumberEnd);
  };

  private editorNavigationIsCurrent: (() => boolean) | undefined;

  private async getPreferredWorkspaceServices(): Promise<WorkspaceServices | undefined> {
    if (!this.workspaceId) return undefined;
    const isCurrent = this.editorNavigationIsCurrent;
    const key = this.workspaceKey ?? this.workspaceId;
    const services = workspaceContainerRegistry.get(key) ?? await workspaceContainerRegistry.waitForServices(key);
    return isCurrent && !isCurrent() ? undefined : services;
  }

  openMarkdownPreviewTab = async (
    filePath: string,
    displayName?: string,
    detailOptions?: DetailPanelOpenOptions,
  ) => {
    this.openPanelByType('detailPanel', detailOptions);
    this.setDetailPanelActiveTab('editor');

    if (this.workspaceId) {
      const services = await this.getPreferredWorkspaceServices();
      if (!services) return;
      await services.editorService.openMarkdownPreview({ filePath, displayName }, 'default', {
        pinned: false,
      });
      return;
    }

    // Fallback to openFileEditorTab
    this.editorTabModel.focusFileTab(filePath);
    this.selectFile(filePath);
  };

  setLeftSidebarActiveTab = (tab: 'explorer' | 'git' | 'search') => {
    this.leftSidebarActiveTab = tab;
  };

  toggleFocusMode = () => {
    if (this.focusMode) {
      // Exit focus mode: restore saved visibility
      if (this.savedPanelVisibility) {
        const chatboxIndex = this.findPanelIndex('chatbox');
        const leftPanelIndex = this.findPanelIndex('leftPanel');
        if (chatboxIndex !== -1) {
          this.horizontalPanels[chatboxIndex].visible = this.savedPanelVisibility.chatbox;
        }
        if (leftPanelIndex !== -1) {
          this.horizontalPanels[leftPanelIndex].visible = this.savedPanelVisibility.leftPanel;
        }
        // Restore sidebar state
        appController.setSidebarCollapsed(this.savedPanelVisibility.sidebarCollapsed);
        this.savedPanelVisibility = null;
      }
      this.focusMode = false;
    } else {
      // Enter focus mode: save current visibility and hide panels
      // On large screens (>= 1440px), keep leftPanel (file explorer) visible
      const isLargeScreen = window.innerWidth >= 1440;
      this.savedPanelVisibility = {
        chatbox: this.getVisibleByType('chatbox'),
        leftPanel: this.getVisibleByType('leftPanel'),
        sidebarCollapsed: appController.sidebarCollapsed,
      };
      // Always hide chatbox (info stream) and sidebar (task bar)
      const chatboxIndex = this.findPanelIndex('chatbox');
      if (chatboxIndex !== -1) {
        this.horizontalPanels[chatboxIndex].visible = false;
      }
      appController.setSidebarCollapsed(true);
      // Only hide leftPanel (file explorer) on smaller screens
      if (!isLargeScreen) {
        const leftPanelIndex = this.findPanelIndex('leftPanel');
        if (leftPanelIndex !== -1) {
          this.horizontalPanels[leftPanelIndex].visible = false;
        }
      }
      this.focusMode = true;
    }
  };

  openIncrementalDiffInEditor = async (
    params: OpenIncrementalDiffParams,
    detailOptions?: DetailPanelOpenOptions,
  ) => {
    this.openPanelByType('detailPanel', detailOptions);
    this.setDetailPanelActiveTab('editor');
    const services = await this.getPreferredWorkspaceServices();
    if (!services) return;
    await services.editorService.openIncrementalDiff(params, 'default', { pinned: false });
  };

  openGitDiffInEditor = async (
    filePath: string,
    staged: boolean,
    context: TabContext,
    gitWorkingDir?: string,
  ) => {
    if (
      isBinaryFilePath(filePath) ||
      isImageFilePath(filePath) ||
      isVideoFilePath(filePath) ||
      isAudioFilePath(filePath) ||
      filePath.endsWith('.pdf')
    ) {
      await this.openFileEditorTab(filePath);
      return;
    }

    this.openPanelByType('detailPanel', { leftPanelTab: 'git' });
    this.setDetailPanelActiveTab('editor');

    // Try V2 first
    if (this.workspaceId) {
      const services = await this.getPreferredWorkspaceServices();
      if (!services) return;
      await services.editorService.openGitDiff(
        filePath,
        staged,
        'default',
        { pinned: false },
        gitWorkingDir,
      );
      return;
    }

    // Fallback to V1
    await this.editorTabModel.openDiff(filePath, staged, context);
  };

  // biome-ignore lint/correctness/noUnusedFunctionParameters: context kept for API compatibility
  openConflictEditorInEditor = async (filePath: string, context: TabContext) => {
    this.openPanelByType('detailPanel');
    this.setDetailPanelActiveTab('editor');

    // Try V2 first
    if (this.workspaceId) {
      const services = await this.getPreferredWorkspaceServices();
      if (!services) return;
      await services.editorService.openConflictEditor(filePath, 'default', { pinned: false });
      return;
    }

    // Fallback to V1 - just open the file
    this.openFileEditorTab(filePath);
  };

  openCommitDiffInEditor = async (
    projectId: number,
    commitHash: string,
    commitMessage: string,
    context: TabContext,
    gitWorkingDir?: string,
  ) => {
    this.openPanelByType('detailPanel');
    this.setDetailPanelActiveTab('editor');

    // Try V2 first
    if (this.workspaceId) {
      const services = await this.getPreferredWorkspaceServices();
      if (!services) return;
      await services.editorService.openAllChanges(
        undefined, // sessionId
        undefined, // fromCheckpointId
        undefined, // toCheckpointId
        commitHash,
        projectId,
        'default',
        { pinned: false },
        commitMessage,
        gitWorkingDir,
      );
      return;
    }

    // Fallback to V1
    await this.editorTabModel.openCommitDiff(projectId, commitHash, commitMessage, context);
  };

  openChangesInEditor = async (
    sessionId: string,
    context: TabContext,
    fromCheckpointId?: string,
    toCheckpointId?: string,
    targetFile?: string,
    targetLine?: number,
    displayName?: string,
    targetLineEnd?: number,
    detailOptions?: DetailPanelOpenOptions,
  ) => {
    if (
      targetFile &&
      (isBinaryFilePath(targetFile) ||
        isImageFilePath(targetFile) ||
        isVideoFilePath(targetFile) ||
        isAudioFilePath(targetFile) ||
        targetFile.endsWith('.pdf'))
    ) {
      await this.openFileEditorTab(targetFile, targetLine, targetLineEnd, detailOptions);
      return;
    }

    log('[step-changes:open-request] %o', {
      sessionId,
      projectId: context.projectId,
      workspaceId: this.workspaceId,
      fromCheckpointId,
      toCheckpointId,
      targetFile,
      targetLine,
      targetLineEnd,
      displayName,
    });

    this.openPanelByType('detailPanel', detailOptions);
    this.setDetailPanelActiveTab('editor');

    // Try V2 first
    if (this.workspaceId) {
      const services = await this.getPreferredWorkspaceServices();
      if (!services) {
        log('[step-changes:missing-workspace-services] %o', {
          sessionId,
          projectId: context.projectId,
          workspaceId: this.workspaceId,
        });
        return;
      }
      const editorService = services.editorService;
      log('[step-changes:open-all-changes] %o', {
        sessionId,
        projectId: context.projectId,
        workspaceId: this.workspaceId,
        fromCheckpointId,
        toCheckpointId,
        targetFile,
      });
      await editorService.openAllChanges(
        sessionId,
        fromCheckpointId,
        toCheckpointId,
        undefined,
        context.projectId,
        'default',
        { pinned: false },
      );

      if (targetFile) {
        log('[step-changes:reveal-target] %o', {
          sessionId,
          workspaceId: this.workspaceId,
          targetFile,
          targetLine,
          targetLineEnd,
        });
        await editorService.revealInChanges(targetFile, targetLine, targetLineEnd);
      }
      return;
    }

    // Fallback to V1
    log('[step-changes:open-v1-fallback] %o', {
      sessionId,
      projectId: context.projectId,
      fromCheckpointId,
      toCheckpointId,
      targetFile,
    });
    await this.editorTabModel.openChanges(
      sessionId,
      context,
      fromCheckpointId,
      toCheckpointId,
      targetFile,
      targetLine,
      displayName,
      targetLineEnd,
    );
  };

  openPlanEditorTab = async (options: {
    toolReqId: string;
    sessionId: string;
    markdown: string;
    editable: boolean;
    title?: string;
    workspaceId: string;
    workspaceKey?: string;
    projectId: number;
    projectSource?: ProjectSourceKind;
    workingDir: string;
  }) => {
    this.openPanelByType('detailPanel', { fileTreeVisible: false });
    this.setDetailPanelActiveTab('editor');

    const wsId = options.workspaceKey ?? this.workspaceKey ?? options.workspaceId ?? this.workspaceId;
    if (!wsId) return;

    const isCurrent = this.editorNavigationIsCurrent;
    const services = await waitForWorkspaceServices(wsId);
    if (isCurrent && !isCurrent()) return;
    if (!services) return;

    const { editorService } = services;
    const defaultGroup = editorService.getOrCreateGroup('default');

    const planInput = new PlanEditorInput({ ...options, projectSource: this.projectRef?.source ?? options.projectSource });
    const existingTab = defaultGroup.tabs.find(tab => tab.input.matches(planInput));
    if (existingTab) {
      defaultGroup.replaceEditor(existingTab.input, planInput);
      defaultGroup.setActiveEditorByInput(planInput);
    } else {
      await defaultGroup.openEditor(planInput);
    }
  };

  openSubagentEditorTab = async (
    options: {
      toolReqId: string;
      parentToolReqId?: string;
      subagentIndex?: number;
      sessionId: string;
      subagentName: string;
      workingTree?: AgentWorkingTreeData;
      scene?: string;
      toolStatus?: ToolCallStatus;
    },
    detailOptions?: DetailPanelOpenOptions,
  ) => {
    this.openPanelByType('detailPanel', {
      ...detailOptions,
      editorMode: 'subagent',
    });
    this.setDetailPanelActiveTab('editor');

    const servicesKey = this.workspaceKey ?? this.workspaceId;
    if (!servicesKey) return;

    const isCurrent = this.editorNavigationIsCurrent;
    const services = await waitForWorkspaceServices(servicesKey);
    if (isCurrent && !isCurrent()) return;
    if (!services) return;

    const { editorService } = services;
    const subagentGroup = editorService.getOrCreateGroup(SUBAGENT_EDITOR_GROUP_ID);

    const subagentInput = new SubagentEditorInput({
      ...options,
      scene: options.scene as AgentWorkingTreeScene | undefined,
    });
    const existingTab = subagentGroup.tabs.find(tab => tab.input.matches(subagentInput));
    if (existingTab) {
      subagentGroup.replaceEditor(existingTab.input, subagentInput);
      subagentGroup.setActiveEditorByInput(subagentInput);
    } else {
      await subagentGroup.openEditor(subagentInput);
    }
  };

  closeSubagentEditorTabsForSession = (sessionId: string): number => {
    const servicesKey = this.workspaceKey ?? this.workspaceId;
    if (!servicesKey) return 0;

    const services = workspaceContainerRegistry.get(servicesKey);
    if (!services) return 0;

    let closedCount = 0;
    for (const group of services.editorService.editorGroups) {
      for (let index = group.tabs.length - 1; index >= 0; index--) {
        const input = group.tabs[index]?.input;
        if (!(input instanceof SubagentEditorInput) || input.sessionId !== sessionId) {
          continue;
        }
        if (group.closeEditor(index, true)) {
          closedCount++;
        }
      }
    }

    if (closedCount > 0 && ![...services.editorService.editorGroups].some(group =>
      group.tabs.some(tab => tab.input instanceof SubagentEditorInput),
    )) {
      appController.router?.onSubagentEditorsClosed(servicesKey);
    }
    return closedCount;
  };
}
