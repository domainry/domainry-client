import type { ComposioIntegrationItem } from '@verdent/shared';
import { appController } from '../../models/AppController';
import type { ProjectSourceKind } from '../../models/projectSource';
import { isManagerWindow } from '../../utils/windowRuntime';
import { ChatboxData } from '../Chatbox/ChatboxData';
import { homePageChatboxCache } from '../HomePage/homePageChatboxCache';
import { splitTextToParagraphs } from '../RichTextEditor/textUtils';
import { workbenchModel } from '../Workbench/WorkbenchModel';

export interface PluginTryInChatWorkbenchModel {
  resolveChatTarget: typeof workbenchModel.resolveChatTarget;
  openProjectTask: (payload: {
    projectId: number;
    projectSource?: ProjectSourceKind;
    taskId: string;
    workspaceId?: string;
  }) => void;
  openNewTask: (payload: { projectId: number; workspaceId: string }) => void;
  openManagerSession?: (payload: { id: string }) => void;
  openDefaultNewTaskWithPrompt?: (promptText: string) => boolean;
}

const defaultPluginTryInChatWorkbenchModel: PluginTryInChatWorkbenchModel = {
  resolveChatTarget: () => workbenchModel.resolveChatTarget(),
  openProjectTask: payload => workbenchModel.openProjectTaskRoute(payload),
  openNewTask: payload => workbenchModel.openMain('new-task', payload),
  openManagerSession: payload => workbenchModel.openMain('manager-session', payload),
};

type FrozenIntegrationTryInChatTarget =
  | { kind: 'default-new-task' }
  | { kind: 'manager-session'; id: string }
  | {
      kind: 'project-task';
      projectId: number;
      projectSource?: ProjectSourceKind;
      taskId: string;
      session: { chatboxData: { cacheDraft: ChatboxData['cacheDraft'] } };
    }
  | { kind: 'manager-window' }
  | {
      kind: 'workspace-new-task';
      projectId: number;
      workspace: {
        id: string;
        newTaskDraft: ChatboxData | undefined;
        deselectSession: () => void;
      };
    }
  | { kind: 'home' };

export function freezeIntegrationTryInChatTarget(
  targetModel: PluginTryInChatWorkbenchModel = defaultPluginTryInChatWorkbenchModel,
): FrozenIntegrationTryInChatTarget {
  if (targetModel.openDefaultNewTaskWithPrompt) {
    return { kind: 'default-new-task' };
  }

  const target = targetModel.resolveChatTarget();
  if (target?.kind === 'manager-session') {
    return { kind: 'manager-session', id: target.id };
  }

  if (target?.kind === 'project-task') {
    const project = appController.getProjectByRef({
      source: target.projectSource ?? 'local',
      projectId: target.projectId,
    });
    const session = project?.findSessionById(target.taskId);
    if (session) {
      return {
        kind: 'project-task',
        projectId: target.projectId,
        projectSource: target.projectSource,
        taskId: target.taskId,
        session,
      };
    }
  }

  if (isManagerWindow()) return { kind: 'manager-window' };

  const activeProject = appController.activeProject;
  let project = activeProject;
  let workspace = activeProject?.activeWorkspace ?? activeProject?.baseWorkspace;
  if (!workspace) {
    for (const candidate of appController.projects) {
      const candidateWorkspace =
        candidate.activeWorkspace ?? candidate.baseWorkspace ?? candidate.visibleWorkspaces[0];
      if (candidateWorkspace) {
        project = candidate;
        workspace = candidateWorkspace;
        break;
      }
    }
  }

  if (project && workspace) {
    return {
      kind: 'workspace-new-task',
      projectId: project.id,
      workspace,
    };
  }

  return { kind: 'home' };
}

export function openProjectTaskFromSettings(
  payload: { projectId: number; taskId: string; workspaceId?: string },
  targetModel: Pick<PluginTryInChatWorkbenchModel, 'openProjectTask'> =
    defaultPluginTryInChatWorkbenchModel,
): void {
  targetModel.openProjectTask(payload);
  appController.events.emit('settings:close');
}

/**
 * Integration "Try in Chat": write the stable toolkit prompt into the
 * currently visible chat draft and navigate to that target.
 * 对齐 SkillSectionBase.cacheDraftToActiveChat 的寻址逻辑：
 *   1. workbench resolveChatTarget → manager-session / project-task
 *   2. workspace fallback → workspace newTaskDraft + new-task route
 *   3. legacy fallback → manager window / home cache
 */
export function runTryInChatFromIntegration(
  integration: ComposioIntegrationItem,
  targetModel: PluginTryInChatWorkbenchModel = defaultPluginTryInChatWorkbenchModel,
  frozenTarget: FrozenIntegrationTryInChatTarget = freezeIntegrationTryInChatTarget(targetModel),
): boolean {
  const promptText =
    integration.defaultPrompt.trim() ||
    `Use ${integration.displayName} to help with this request.`;
  if (frozenTarget.kind === 'default-new-task') {
    if (!targetModel.openDefaultNewTaskWithPrompt?.(promptText)) return false;
    appController.events.emit('settings:close');
    return true;
  }

  const content = splitTextToParagraphs(promptText);

  if (frozenTarget.kind === 'manager-session') {
    appController.managerSession.cacheDraftForSession(frozenTarget.id, content, []);
    targetModel.openManagerSession?.({ id: frozenTarget.id });
    appController.events.emit('settings:close');
    return true;
  }

  if (frozenTarget.kind === 'project-task') {
    frozenTarget.session.chatboxData.cacheDraft(content, []);
    targetModel.openProjectTask({
      projectId: frozenTarget.projectId,
      projectSource: frozenTarget.projectSource,
      taskId: frozenTarget.taskId,
    });
    appController.events.emit('settings:close');
    return true;
  }

  if (frozenTarget.kind === 'manager-window') {
    appController.managerSession.chatboxData.cacheDraft(content, []);
    appController.events.emit('settings:close');
    return true;
  }

  if (frozenTarget.kind === 'workspace-new-task') {
    frozenTarget.workspace.deselectSession();
    if (!frozenTarget.workspace.newTaskDraft) {
      frozenTarget.workspace.newTaskDraft = new ChatboxData({ ignorePersistedManualSelection: true });
    }
    frozenTarget.workspace.newTaskDraft.cacheDraft(content, []);
    targetModel.openNewTask({
      projectId: frozenTarget.projectId,
      workspaceId: frozenTarget.workspace.id,
    });
    appController.events.emit('settings:close');
    return true;
  }

  homePageChatboxCache.chatboxData.cacheDraft(content, []);
  appController.events.emit('settings:close');
  return true;
}
