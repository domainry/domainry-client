import { t } from '@lingui/core/macro';
import { UserMessageBody, UsedPlanRule } from '@verdent/shared';

import { InputSendSource } from '../components/Chatbox/logChatbox';
import type { AttachedImage } from '@verdent/app-shared-ui';
import { appController } from '../models/AppController';
import { appViewModel } from '../components/AppViewModel';
import { MultiModelGroupItem, ProjectModel } from '../models/ProjectModel';
import { WorkspaceModel } from '../models/WorkspaceModel';
import { ipcService } from '../services/IPCService';
import {
  CreateSessionMode,
  getCreateSessionModeFromMessage,
  normalizeLongRunModeForRuntime,
  normalizeMessageForRuntime,
} from './sessionCreateMode';

export interface MultiModelSendParams {
  project: ProjectModel;
  workspace: WorkspaceModel;
  models: string[];
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  planRules?: UsedPlanRule[];
  source: InputSendSource;
  page: string;
  getMultiModelThinkLevel: (modelKey: string) => number | undefined;
}

export interface MultiModelSendResult {
  anchorSessionId: string;
  items: MultiModelGroupItem[];
}

export async function sendMultiModelMessages(
  params: MultiModelSendParams,
): Promise<MultiModelSendResult> {
  const {
    project,
    workspace,
    models,
    message,
    attachedImages,
    planRules,
    source,
    page,
    getMultiModelThinkLevel,
  } = params;
  const createSessionMode = getCreateSessionModeFromMessage(message);
  const runtimeMode = normalizeLongRunModeForRuntime(message.mode);

  const [baseBranch, baseCommitHash] = await Promise.all([
    workspace.currentBranch?.name
      ? Promise.resolve(workspace.currentBranch.name)
      : ipcService.git.getCurrentBranchName(workspace.projectId, workspace.path).catch(() => ''),
    ipcService.git.getHeadCommit(workspace.projectId, workspace.path).catch(() => ''),
  ]);

  const anchorSession = await workspace.createSession({
    mode: createSessionMode,
    initialStatus: 'completed',
    baseCommitHash,
  });
  if (!anchorSession) {
    throw new Error(t`Failed to start multi-model task`);
  }

  project.registerMultiModelGroup({
    parentSessionId: anchorSession.id,
    sourceWorkspaceId: workspace.id,
    items: [],
  });

  spawnModelSessions({
    project,
    workspace,
    anchorSessionId: anchorSession.id,
    baseBranch,
    models,
    message,
    mode: createSessionMode,
    runtimeMode,
    attachedImages,
    planRules,
    source,
    page,
    getMultiModelThinkLevel,
  });

  return { anchorSessionId: anchorSession.id, items: [] };
}

function spawnModelSessions(params: {
  project: ProjectModel;
  workspace: WorkspaceModel;
  anchorSessionId: string;
  baseBranch: string;
  models: string[];
  message: UserMessageBody;
  mode?: CreateSessionMode;
  runtimeMode?: UserMessageBody['mode'];
  attachedImages: AttachedImage[];
  planRules?: UsedPlanRule[];
  source: InputSendSource;
  page: string;
  getMultiModelThinkLevel: (modelKey: string) => number | undefined;
}) {
  const {
    project,
    anchorSessionId,
    baseBranch,
    models,
    message,
    mode,
    runtimeMode,
    attachedImages,
    planRules,
    source,
    page,
    getMultiModelThinkLevel,
  } = params;

  const createModelSession = async (modelKey: string) => {
    let vWorkspace: Awaited<ReturnType<typeof project.createWorkspace>> | undefined;
    try {
      const modelInfo = appController.agentModels?.find(m => m.key === modelKey);
      const modelDisplayName = modelInfo?.label ?? modelKey;
      const safeBranchName = `${modelKey.replace(/[^a-zA-Z0-9._-]/g, '-')}-${Date.now()}`;

      vWorkspace = await project.createWorkspace(safeBranchName, baseBranch, {
        isVirtual: true,
      });
      const session = await vWorkspace.createSession({
        mode,
        parentSessionId: anchorSessionId,
        multiModelKey: modelKey,
      });
      if (!session) {
        project.deleteWorkspace(vWorkspace.id).catch(() => {});
        return;
      }

      const modelThinkLevel = getMultiModelThinkLevel(modelKey) ?? message.thinkLevel ?? 0;
      const singleModelMessage = {
        ...normalizeMessageForRuntime(message),
        planModel: modelKey,
        agentModel: modelKey,
        thinkLevel: modelThinkLevel,
        multiModelEnabled: false,
        presetId: undefined,
      };
      const configData = {
        thinkLevel: modelThinkLevel,
        mode: singleModelMessage.mode,
        agentModel: modelKey,
        planModel: modelKey,
        reviewModel: singleModelMessage.reviewModel,
        planRules,
      };
      session.updateChatboxAgentConfigData(configData);
      session.chatboxData.setSelection({
        type: 'single',
        id: modelKey,
        thinkLevel: modelThinkLevel,
      });
      if (runtimeMode) {
        session.chatboxData.setMode(runtimeMode);
      }
      session.chatboxData.setUserConfiged();
      void session
        .sendMessage(singleModelMessage, attachedImages, {
          source,
          page,
        })
        .catch(err => {
          console.error(`[MultiModel] sendMessage failed for model: ${modelKey}`, err);
        });

      const item: MultiModelGroupItem = {
        workspaceId: vWorkspace.id,
        sessionId: session.id,
        modelKey,
        modelDisplayName,
      };

      const group = project.multiModelGroups.get(anchorSessionId);
      if (group) {
        group.items.push(item);
        if (group.items.length === 1) {
          project.setMultiModelDisplaySession(session.id);
        }
      } else {
        project.deleteWorkspace(vWorkspace.id).catch(() => {});
      }
    } catch (e) {
      console.error(`[MultiModel] Failed to create session for model: ${modelKey}`, e);
      if (vWorkspace) project.deleteWorkspace(vWorkspace.id).catch(() => {});
    }
  };

  Promise.all(models.map(createModelSession)).then(() => {
    const group = project.multiModelGroups.get(anchorSessionId);
    if (group && group.items.length === 0) {
      project.deleteSession(anchorSessionId).catch(() => {});
      project.multiModelGroups.delete(anchorSessionId);
      appViewModel.showErrorToast(t`Message wasn’t sent`, t`No model tasks could be started`);
    }
  });
}
