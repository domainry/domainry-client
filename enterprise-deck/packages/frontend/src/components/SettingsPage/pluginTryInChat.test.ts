import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatboxData } from '../Chatbox/ChatboxData';

const mocks = vi.hoisted(() => ({
  appController: {
    activeProject: null as any,
    projects: [] as any[],
    getProjectByRef: vi.fn(),
    managerSession: {
      chatboxData: {
        cacheDraft: vi.fn(),
      },
    },
    events: {
      emit: vi.fn(),
    },
  },
  isManagerWindow: vi.fn(() => false),
  workbenchModel: {
    resolveChatTarget: vi.fn(),
    openMain: vi.fn(),
  },
  homePageChatboxCache: {
    chatboxData: {
      cacheDraft: vi.fn(),
    },
  },
}));

vi.mock('../../models/AppController', () => ({
  appController: mocks.appController,
}));

vi.mock('../../utils/windowRuntime', () => ({
  getStartupLifecycleId: () => undefined,
  isManagerWindow: mocks.isManagerWindow,
}));

vi.mock('../Workbench/WorkbenchModel', () => ({
  workbenchModel: mocks.workbenchModel,
}));

vi.mock('../HomePage/homePageChatboxCache', () => ({
  homePageChatboxCache: mocks.homePageChatboxCache,
}));

import {
  freezeIntegrationTryInChatTarget,
  type PluginTryInChatWorkbenchModel,
  runTryInChatFromIntegration,
} from './pluginTryInChat';

type IntegrationFixture = Parameters<typeof runTryInChatFromIntegration>[0];

function createIntegration(defaultPrompt = 'Capture this in Notion'): IntegrationFixture {
  return {
    toolkitSlug: 'notion',
    displayName: 'Notion',
    description: 'Notion integration',
    logo: undefined,
    defaultPrompt,
    authRequired: true,
    authStatus: 'connected',
  } as IntegrationFixture;
}

describe('runTryInChatFromIntegration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isManagerWindow.mockReturnValue(false);
    mocks.workbenchModel.resolveChatTarget.mockReturnValue(null);
    mocks.appController.activeProject = null;
    mocks.appController.projects = [];
  });

  it('writes the integration prompt to a visible new-task draft', () => {
    const workspace = {
      id: 'workspace-1',
      newTaskDraft: null as ChatboxData | null,
      deselectSession: vi.fn(),
    };
    const project = {
      id: 1001,
      activeWorkspace: null,
      baseWorkspace: workspace,
      visibleWorkspaces: [workspace],
    };
    mocks.appController.projects = [project];
    const targetModel: PluginTryInChatWorkbenchModel = {
      resolveChatTarget: vi.fn(() => null),
      openProjectTask: vi.fn(),
      openNewTask: vi.fn(),
      openManagerSession: vi.fn(),
    };

    runTryInChatFromIntegration(createIntegration('Draft a Notion summary'), targetModel);

    expect(workspace.deselectSession).toHaveBeenCalledTimes(1);
    expect(workspace.newTaskDraft).toBeInstanceOf(ChatboxData);
    expect(workspace.newTaskDraft?.draftContent[0]).toMatchObject({
      type: 'paragraph',
      content: [{ type: 'text', text: 'Draft a Notion summary' }],
    });
    expect(targetModel.openNewTask).toHaveBeenCalledWith({
      projectId: 1001,
      workspaceId: 'workspace-1',
    });
    expect(mocks.appController.events.emit).toHaveBeenCalledWith('settings:close');
  });

  it('lets Cloud hand off the same stable integration prompt', () => {
    const targetModel: PluginTryInChatWorkbenchModel = {
      resolveChatTarget: vi.fn(() => null),
      openProjectTask: vi.fn(),
      openNewTask: vi.fn(),
      openManagerSession: vi.fn(),
      openDefaultNewTaskWithPrompt: vi.fn(() => true),
    };

    runTryInChatFromIntegration(createIntegration('Draft a Notion summary'), targetModel);

    expect(targetModel.openDefaultNewTaskWithPrompt).toHaveBeenCalledWith(
      'Draft a Notion summary',
    );
    expect(targetModel.resolveChatTarget).not.toHaveBeenCalled();
    expect(mocks.appController.events.emit).toHaveBeenCalledWith('settings:close');
  });

  it('generates a stable prompt when the provider prompt is empty', () => {
    const targetModel: PluginTryInChatWorkbenchModel = {
      resolveChatTarget: vi.fn(() => null),
      openProjectTask: vi.fn(),
      openNewTask: vi.fn(),
      openManagerSession: vi.fn(),
      openDefaultNewTaskWithPrompt: vi.fn(() => true),
    };

    runTryInChatFromIntegration(createIntegration(''), targetModel);

    expect(targetModel.openDefaultNewTaskWithPrompt).toHaveBeenCalledWith(
      'Use Notion to help with this request.',
    );
    expect(mocks.appController.events.emit).toHaveBeenCalledWith('settings:close');
  });

  it('writes to the project task captured before the active target changes', () => {
    const firstSession = { chatboxData: { cacheDraft: vi.fn() } };
    const secondSession = { chatboxData: { cacheDraft: vi.fn() } };
    const firstProject = { findSessionById: vi.fn(() => firstSession) };
    const secondProject = { findSessionById: vi.fn(() => secondSession) };
    mocks.appController.getProjectByRef
      .mockReturnValueOnce(firstProject)
      .mockReturnValue(secondProject);
    const targetModel: PluginTryInChatWorkbenchModel = {
      resolveChatTarget: vi
        .fn()
        .mockReturnValueOnce({
          kind: 'project-task',
          projectId: 1,
          projectSource: 'local',
          taskId: 'task-before-refresh',
        })
        .mockReturnValue({
          kind: 'project-task',
          projectId: 2,
          projectSource: 'cloud',
          taskId: 'task-after-refresh',
        }),
      openProjectTask: vi.fn(),
      openNewTask: vi.fn(),
      openManagerSession: vi.fn(),
    };

    const frozenTarget = freezeIntegrationTryInChatTarget(targetModel);
    targetModel.resolveChatTarget();
    runTryInChatFromIntegration(
      createIntegration('Draft against the original task'),
      targetModel,
      frozenTarget,
    );

    expect(firstSession.chatboxData.cacheDraft).toHaveBeenCalledTimes(1);
    expect(secondSession.chatboxData.cacheDraft).not.toHaveBeenCalled();
    expect(targetModel.openProjectTask).toHaveBeenCalledWith({
      projectId: 1,
      projectSource: 'local',
      taskId: 'task-before-refresh',
    });
  });
});
