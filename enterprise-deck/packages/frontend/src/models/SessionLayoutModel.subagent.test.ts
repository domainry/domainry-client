import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  emit: vi.fn(),
  openNavigation: vi.fn(() => () => true),
  getProjectByRef: vi.fn(),
  registryGet: vi.fn(),
  registryWaitForServices: vi.fn(),
  openEditor: vi.fn(),
}));

vi.mock('../services/WorkspaceContainerRegistry', () => ({
  workspaceContainerRegistry: {
    get: mocks.registryGet,
    waitForServices: mocks.registryWaitForServices,
  },
}));

vi.mock('./AppController', () => ({
  appController: {
    router: { openEditor: mocks.openNavigation, onSubagentEditorsClosed: mocks.emit },
    agentPanelPosition: 'agentRight',
    panelVisibility: {
      agent: true,
      detailPanel: false,
      leftPanel: true,
      terminal: false,
    },
    panelWidths: undefined,
    projects: [],
    terminalHeight: undefined,
    clearPanelWidths: vi.fn(),
    getProjectByRef: mocks.getProjectByRef,
    savePanelWidths: vi.fn(),
    saveTerminalHeight: vi.fn(),
    setPanelVisibility: vi.fn(),
    setSidebarCollapsed: vi.fn(),
  },
}));

import { SessionLayoutModel } from './SessionLayoutModel';
import {
  SUBAGENT_EDITOR_GROUP_ID,
  SubagentEditorInput,
} from '../services/editor/SubagentEditorInput';

describe('SessionLayoutModel.openSubagentEditorTab', () => {
  beforeEach(() => {
    mocks.openNavigation.mockClear();
    mocks.getProjectByRef.mockReset();
    mocks.registryGet.mockReset();
    mocks.registryWaitForServices.mockReset();
    mocks.openEditor.mockReset();
  });

  it.each(['local', 'cloud'] as const)(
    'opens the %s workspace working tree through its source-qualified editor services',
    async source => {
      const projectId = 7;
      const workspaceId = 'shared-workspace';
      const servicesKey = `${source}:project:${projectId}:workspace:${workspaceId}`;
      const project = {
        id: projectId,
        sourceKind: source,
        ref: { source, projectId },
        findWorkspaceById: vi.fn(),
      };
      const editorService = {
        getOrCreateGroup: vi.fn(() => ({
          tabs: [],
          openEditor: mocks.openEditor,
        })),
      };

      mocks.getProjectByRef.mockReturnValue(project);
      mocks.registryGet.mockImplementation(key =>
        key === servicesKey ? { editorService } : undefined,
      );

      const layout = new SessionLayoutModel({
        availableDetailViewTabs: ['editor'],
      });
      layout.projectRef = { source, projectId };
      layout.workspaceId = workspaceId;
      layout.workspaceKey = servicesKey;

      await layout.openSubagentEditorTab({
        toolReqId: 'tool-1',
        sessionId: 'session-1',
        subagentName: 'Reviewer',
        workingTree: { messages: [] },
      });

      expect(mocks.openNavigation).toHaveBeenCalledWith({
        presentation: 'detail',
        target: { kind: 'workspace', ref: { source, projectId, workspaceId } },
        leftPanelTab: undefined,
        fileTreeVisible: undefined,
        editorMode: 'subagent',
      });
      expect(mocks.registryGet).toHaveBeenCalledWith(servicesKey);
      expect(mocks.registryGet).not.toHaveBeenCalledWith(workspaceId);
      expect(mocks.registryWaitForServices).not.toHaveBeenCalled();
      expect(editorService.getOrCreateGroup).toHaveBeenCalledWith(
        SUBAGENT_EDITOR_GROUP_ID,
      );
      expect(mocks.openEditor).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: 'session-1',
          subagentName: 'Reviewer',
          toolReqId: 'tool-1',
        }),
      );

      layout.destroy();
    },
  );

  it('closes the rolled-back session subagent detail without closing regular file tabs', () => {
    const projectId = 7;
    const workspaceId = 'shared-workspace';
    const servicesKey = `local:project:${projectId}:workspace:${workspaceId}`;
    const subagentInput = new SubagentEditorInput({
      toolReqId: 'tool-1',
      sessionId: 'session-1',
      subagentName: 'Build one',
    });
    const fileInput = { resource: 'file:/workspace/index.ts' };
    const fileTabs = [{ input: fileInput }];
    const subagentTabs = [{ input: subagentInput }];
    const closeSubagentEditor = vi.fn((index: number) => {
      subagentTabs.splice(index, 1);
      return true;
    });
    const editorService = {
      editorGroups: [
        { tabs: fileTabs, closeEditor: vi.fn() },
        { tabs: subagentTabs, closeEditor: closeSubagentEditor },
      ],
    };

    mocks.registryGet.mockImplementation(key =>
      key === servicesKey ? { editorService } : undefined,
    );

    const layout = new SessionLayoutModel({
      availableDetailViewTabs: ['editor'],
    });
    layout.workspaceId = workspaceId;
    layout.workspaceKey = servicesKey;

    expect(layout.closeSubagentEditorTabsForSession('session-1')).toBe(1);
    expect(closeSubagentEditor).toHaveBeenCalledWith(0, true);
    expect(mocks.emit).toHaveBeenCalledWith(servicesKey);
    expect(fileTabs).toEqual([{ input: fileInput }]);
    expect(subagentTabs).toEqual([]);

    layout.destroy();
  });
  it.each(['plan', 'subagent', 'diff'] as const)('does not apply a waiting %s open after navigation changes', async kind => {
    let current = true;
    mocks.openNavigation.mockReturnValueOnce(() => current);
    mocks.getProjectByRef.mockReturnValue({ ref: { source: 'cloud', projectId: 7 } });
    mocks.registryGet.mockReturnValue(undefined);
    let provide: ((value: unknown) => void) | undefined;
    mocks.registryWaitForServices.mockReturnValue(new Promise(resolve => { provide = resolve; }));
    const layout = new SessionLayoutModel({ availableDetailViewTabs: ['editor'] });
    layout.projectRef = { source: 'cloud', projectId: 7 };
    layout.workspaceId = 'w';
    layout.workspaceKey = 'cloud:project:7:workspace:w';
    const editorService = { getOrCreateGroup: vi.fn(), openGitDiff: vi.fn() };
    const pending = kind === 'plan'
      ? layout.openPlanEditorTab({ toolReqId: 'p', sessionId: 's', markdown: '# Test', editable: false, workspaceId: 'w', projectId: 7, workingDir: '/w' })
      : kind === 'subagent'
        ? layout.openSubagentEditorTab({ toolReqId: 'a', sessionId: 's', subagentName: 'Test' })
        : layout.openGitDiffInEditor('/w/test.ts', false, { projectId: 7, workingDir: '/w' });
    current = false;
    provide?.({ editorService });
    await pending;
    expect(editorService.getOrCreateGroup).not.toHaveBeenCalled();
    expect(editorService.openGitDiff).not.toHaveBeenCalled();
    layout.destroy();
  });

});
