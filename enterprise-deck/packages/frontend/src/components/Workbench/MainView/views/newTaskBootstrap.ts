/**
 * NewTaskView "send" orchestration. Extracted into its own module to keep
 * NewTaskView.tsx focused on rendering.
 *
 * Branches:
 *  A. handleSendBootstrap          — empty project, optimistic pending route + bootstrapAndSend IPC
 *  B. handleSendSelectedProject    — already-selected project, optimistic pending route + ws.createSession
 *  C. handleSendLegacyMultiModel   — multi-model path; preserved as legacy synchronous flow
 *
 * 实现策略：不伪造 ProjectModel/SessionModel；点发送后立即把路由切到 `'project-task'`
 * 但 `projectId === -1` 或 `taskId === 'pending:<uuid>'`，由 ProjectTaskView 内部
 * 检测并渲染 pending conversation placeholder。后台 IPC 完成后 openMain 真实 ids，ProjectTaskView
 * 实例不重挂载，仅 props diff，从而无视觉闪烁。
 */
import { t } from '@lingui/core/macro';

import type { AttachedImage, ChatboxSendSource } from '@verdent/app-shared-ui';
import type {
  CreateSessionAndSendInput,
  CreateSessionAndSendPayload,
  SessionData,
} from '@verdent/core/types/data';
import type { UserAttachImage, UserMessageBody } from '@verdent/shared';

import { appController } from '../../../../models/AppController';
import type { ProjectModel } from '../../../../models/ProjectModel';
import type {
  ChatboxAgentConfigData,
  SessionModel,
} from '../../../../models/SessionModel';
import type { WorkspaceModel } from '../../../../models/WorkspaceModel';
import { getCachedDefaultProjectDir, ipcService } from '../../../../services/IPCService';
import {
  deriveFallbackBaseName,
  resolveAvailableFallbackName,
} from '../../../../utils/defaultProjectName';
import { joinPathSegments } from '../../../../utils/filePath';
import { sendMultiModelMessages } from '../../../../utils/multiModelSend';
import { getUserMessagePlainText } from '../../../../utils/userMessageText';

import { appViewModel } from '../../../AppViewModel';
import { makePendingTaskId, PENDING_PROJECT_ID } from '../../projectTaskPending';
import type { WorkbenchModel } from '../../WorkbenchModel';

interface CommonArgs {
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  configData: ChatboxAgentConfigData;
  model: WorkbenchModel;
  source: ChatboxSendSource;
}

/** Convert frontend AttachedImage[] to wire-level UserAttachImage[] for IPC. */
async function toUserAttachImages(images: AttachedImage[]): Promise<UserAttachImage[]> {
  const filtered = images.filter(image => image.file || image.urlPath);
  return Promise.all(
    filtered.map(async image => {
      const arrayBuffer =
        !image.urlPath && image.file ? await image.file.arrayBuffer() : undefined;
      return {
        urlPath: image.urlPath,
        size: image.size,
        type: image.type,
        data: arrayBuffer ? new Uint8Array(arrayBuffer) : undefined,
        name: image.name,
      };
    }),
  );
}

function extractPromptText(message: UserMessageBody): string {
  return getUserMessagePlainText(message);
}

// ─────────────────────────────────────────────────────────────────────────────
// Branch A: empty project — bootstrapAndSend with pending route
// ─────────────────────────────────────────────────────────────────────────────

export async function handleSendBootstrap(args: CommonArgs): Promise<boolean> {
  const { message, attachedImages, configData, model, source } = args;

  const promptText = extractPromptText(message);
  const baseName = deriveFallbackBaseName(promptText);

  let defaultDir: string;
  try {
    defaultDir = await getCachedDefaultProjectDir();
  } catch (err) {
    appViewModel.showErrorToast(t`Failed to start conversation`, err);
    return false;
  }

  const { name: fallbackName, path: fallbackPath } = await resolveAvailableFallbackName({
    baseName,
    defaultDir,
  });

  const userId = appController.user.userId;
  if (!userId) {
    appViewModel.showErrorToast(t`Not signed in`, new Error('userId required'));
    return false;
  }

  // 1) Optimistic route swap to pending project-task. ProjectTaskView detects
  //    pending and renders a conversation placeholder immediately (no IPC, no ChatPane).
  const pendingTaskId = makePendingTaskId();
  model.openProjectTaskRoute({
    projectId: PENDING_PROJECT_ID,
    taskId: pendingTaskId,
    pendingMessage: message,
    pendingImagesCount: attachedImages.length,
  });

  // 2) Background IPC; on success swap to real ids (same component instance,
  //    just props diff).
  void runBootstrapInBackground({
    pendingTaskId,
    fallbackPath,
    fallbackName,
    promptText,
    defaultDir,
    userId,
    message,
    attachedImages,
    configData,
    model,
    source,
  });

  return true;
}

interface RunBootstrapArgs {
  pendingTaskId: string;
  fallbackPath: string;
  fallbackName: string;
  promptText: string;
  defaultDir: string;
  userId: string;
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  configData: ChatboxAgentConfigData;
  model: WorkbenchModel;
  source: ChatboxSendSource;
}

async function runBootstrapInBackground(args: RunBootstrapArgs): Promise<void> {
  try {
    const wireImages = await toUserAttachImages(args.attachedImages);
    const startTimestamp = Date.now();
    const payload = await ipcService.sessions.bootstrapAndSend({
      projectPath: args.fallbackPath,
      projectName: args.fallbackName,
      userId: args.userId,
      userMessage: args.message,
      images: wireImages,
      metadata: null,
      sessionDefaults: {
        agentType: 'verdent',
        workingDirMode: 'base',
      },
      timestamp: startTimestamp,
      telemetry: {
        startTimestamp,
        source: args.source,
        from: 'manager',
        page: 'task',
        promptSource: 'user',
      },
    });

    swapToReal({
      payload,
      pendingTaskId: args.pendingTaskId,
      model: args.model,
      configData: args.configData,
    });
    // 11 + 21 fe_send are logged by the cached `session:before-send` payload
    // (snapshot fallback), not a post-IPC logInputSendWithContext.
    appController.flushPendingBeforeSendTelemetry(payload.project.id, payload.sessionId);

    // AI naming — fire after success, refresh on UI when it returns.
    const modelOptions = appController.user.getConfiguredModelOptions(args.message.agentModel);
    ipcService.projects
      .generateProjectName(args.promptText, payload.sessionId, args.defaultDir, modelOptions)
      .then(aiName => {
        appController.projectByIdMap.get(payload.project.id)?.rename(aiName);
      })
      .catch(() => {});
  } catch (err) {
    // Detect partial-success: project + session were created but send failed.
    const partial = extractPartialPayload(err);
    if (partial) {
      swapToReal({
        payload: partial,
        pendingTaskId: args.pendingTaskId,
        model: args.model,
        configData: args.configData,
      });
      appController.flushPendingBeforeSendTelemetry(partial.project.id, partial.sessionId);
      appViewModel.showErrorToast(t`Message wasn’t sent`, err);
      return;
    }
    appViewModel.showErrorToast(t`Failed to start conversation`, err);
    args.model.replacePendingProjectTask(args.pendingTaskId, { kind: 'new-task' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Branch B: selected project — pending route + createSession + sendMessage
// ─────────────────────────────────────────────────────────────────────────────

export async function handleSendSelectedProject(
  args: CommonArgs & { project: ProjectModel; ws: WorkspaceModel },
): Promise<boolean> {
  const { project, ws, message, attachedImages, configData, model, source } = args;

  // Optimistic pending route — UI swaps in a conversation placeholder immediately.
  const pendingTaskId = makePendingTaskId();
  model.openProjectTaskRoute({
    projectId: project.id,
    projectSource: project.sourceKind,
    taskId: pendingTaskId,
    workspaceId: ws.id,
    pendingMessage: message,
    pendingImagesCount: attachedImages.length,
  });
  ws.newTaskDraft?.clear();

  void (async () => {
    try {
      const wireImages = await toUserAttachImages(attachedImages);

      // Single merged IPC: backend creates the session and persists the user
      // message in one round-trip. By the time this resolves, the DB already
      // contains the user message — any subsequent `loadHistory` snapshot
      // will include it, eliminating the empty-snapshot race that caused
      // a blank frame between the pending placeholder and the real ChatPane.
      const startTimestamp = Date.now();
      const input: CreateSessionAndSendInput = {
        workspaceId: ws.id,
        projectId: project.id,
        projectPath: project.path,
        userMessage: message,
        images: wireImages,
        metadata: null,
        timestamp: startTimestamp,
        telemetry: {
          startTimestamp,
          source,
          from: 'manager',
          page: 'task',
          promptSource: 'user',
        },
      };
      const payload = await invokeCreateSessionAndSend(input);

      const sessionModel = ws.addSession(payload.session);
      sessionModel.updateChatboxAgentConfigData(configData);
      // 11 + 21 fe_send are logged by the cached `session:before-send`
      // payload (snapshot fallback), not a post-IPC logInputSendWithContext.
      appController.flushPendingBeforeSendTelemetry(project.id, sessionModel.id);

      model.replacePendingProjectTask(pendingTaskId, {
        kind: 'project-task',
        projectId: project.id,
        projectSource: project.sourceKind,
        taskId: sessionModel.id,
        workspaceId: ws.id,
      });
    } catch (err) {
      const partial = extractCreateSessionAndSendPartial(err);
      if (partial) {
        // session was created but `send` failed — keep the session in the
        // store, route the user to it, and surface a "send failed" toast so
        // the user can retry from inside the conversation.
        const sessionModel = ws.addSession(partial.session);
        sessionModel.updateChatboxAgentConfigData(configData);
        appController.flushPendingBeforeSendTelemetry(project.id, sessionModel.id);
        model.replacePendingProjectTask(pendingTaskId, {
          kind: 'project-task',
          projectId: project.id,
          projectSource: project.sourceKind,
          taskId: sessionModel.id,
          workspaceId: ws.id,
        });
        appViewModel.showErrorToast(t`Message wasn’t sent`, err);
        return;
      }
      appViewModel.showErrorToast(t`Failed to create task`, err);
      model.replacePendingProjectTask(pendingTaskId, { kind: 'new-task' });
    }
  })();

  return true;
}

// Web-only `sessions.createAndSend` mutation. The desktop IPC handler is
// intentionally unaware of this method; the VerdentAPI type therefore lacks
// it. This file is only exercised from the web Branch B path, where the
// proxy routes through tRPC. We bypass the static type via a structural
// cast — no runtime risk because the tRPC router on the fullserver does
// expose the `createAndSend` mutation.
type CreateAndSendFn = (
  input: CreateSessionAndSendInput,
) => Promise<CreateSessionAndSendPayload>;

function invokeCreateSessionAndSend(
  input: CreateSessionAndSendInput,
): Promise<CreateSessionAndSendPayload> {
  const sessions = ipcService.sessions as unknown as {
    createAndSend: CreateAndSendFn;
  };
  return sessions.createAndSend(input);
}

interface CreateSessionAndSendPartialPayload {
  session: SessionData;
  workspaceId: string;
}

/** Detect a "partial success" error from `sessions.createAndSend`. The
 *  backend throws `CreateSessionAndSendPartialError` whose `.payload`
 *  carries the created session so the frontend can hydrate. After the IPC
 *  roundtrip the prototype is lost; we identify it by `e.name`. */
function extractCreateSessionAndSendPartial(
  err: unknown,
): CreateSessionAndSendPartialPayload | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as Record<string, unknown>;
  if (e.name !== 'CreateSessionAndSendPartialError') return null;
  if (typeof e.payload !== 'object' || e.payload === null) return null;
  const p = e.payload as Record<string, unknown>;
  if (
    typeof p.workspaceId !== 'string' ||
    typeof p.session !== 'object' ||
    p.session === null
  ) {
    return null;
  }
  return p as unknown as CreateSessionAndSendPartialPayload;
}

// ─────────────────────────────────────────────────────────────────────────────
// Branch C: legacy multi-model — preserve sync behavior
// ─────────────────────────────────────────────────────────────────────────────

export async function handleSendLegacyMultiModel(args: {
  project: ProjectModel | null | undefined;
  ws: WorkspaceModel | null | undefined;
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  planRules: unknown;
  models: string[];
  source: ChatboxSendSource;
  model: WorkbenchModel;
  getMultiModelThinkLevel: (modelKey: string) => number | undefined;
}): Promise<boolean> {
  let { project, ws } = args;
  if (!project) {
    try {
      const defaultDir = await getCachedDefaultProjectDir();
      const fallbackPath = joinPathSegments(defaultDir, `new-project-${Date.now()}`);
      const newProject = await appController.createProject(fallbackPath);
      if (!newProject) throw new Error('Failed to create project');
      project = newProject;
      ws = newProject.visibleWorkspaces[0] ?? null;
      if (!ws) {
        appController.deleteProject(newProject.id);
        throw new Error('No workspace available');
      }
    } catch (err) {
      appViewModel.showErrorToast(t`Failed to create project`, err);
      return false;
    }
  }
  const effectiveWs = ws ?? project.baseWorkspace ?? project.activeWorkspace;
  if (!effectiveWs) {
    appViewModel.showErrorToast(
      t`No workspace is available for this project`,
      new Error('No workspace available'),
    );
    return false;
  }
  try {
    const result = await sendMultiModelMessages({
      project,
      workspace: effectiveWs,
      models: args.models,
      message: args.message,
      attachedImages: args.attachedImages,
      planRules: args.planRules as never,
      source: args.source,
      page: 'task',
      getMultiModelThinkLevel: args.getMultiModelThinkLevel,
    });
    effectiveWs.newTaskDraft?.clear();
    args.model.openProjectTaskRoute({
      projectId: project.id,
      projectSource: project.sourceKind,
      taskId: result.anchorSessionId,
      workspaceId: effectiveWs.id,
    });
    return true;
  } catch (err) {
    appViewModel.showErrorToast(t`Message wasn’t sent`, err);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

interface RealPayload {
  project: { id: number };
  sessionId: string;
  workspaceId: string;
}

/** Detect a "partial success" error thrown across the IPC boundary. The
 *  backend throws `BootstrapAndSendPartialError` whose `.payload` carries the
 *  created project + sessionId so the frontend can still hydrate. After the
 *  IPC roundtrip the prototype is lost; we identify it by `e.name`. */
function extractPartialPayload(err: unknown): RealPayload | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as Record<string, unknown>;
  if (e.name !== 'BootstrapAndSendPartialError') return null;
  if (typeof e.payload !== 'object' || e.payload === null) return null;
  const p = e.payload as Record<string, unknown>;
  if (
    typeof p.sessionId !== 'string' ||
    typeof p.workspaceId !== 'string' ||
    typeof p.project !== 'object' ||
    p.project === null
  ) {
    return null;
  }
  return p as unknown as RealPayload;
}

function swapToReal(args: {
  payload: RealPayload;
  pendingTaskId: string;
  model: WorkbenchModel;
  configData: ChatboxAgentConfigData;
}): SessionModel | undefined {
  const { payload, model, configData } = args;

  // Real ProjectModel/SessionModel are inserted by the existing project:created /
  // session:created event listeners in AppController (no extra plumbing needed).
  model.replacePendingProjectTask(args.pendingTaskId, {
    kind: 'project-task',
    projectId: payload.project.id,
    taskId: payload.sessionId,
    workspaceId: payload.workspaceId,
  });

  const realProject = appController.projectByIdMap.get(payload.project.id);
  const realWs = realProject?.workspaces.find(w => w.id === payload.workspaceId);
  const realSession: SessionModel | undefined = realWs?.sessions.find(
    s => s.id === payload.sessionId,
  );
  realSession?.updateChatboxAgentConfigData(configData);
  return realSession;
}
