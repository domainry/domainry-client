/**
 * New task entry view for selecting a project/workspace and sending the first message.
 */
import { NewTaskQuickActions } from '@/components/QuickActions/NewTaskQuickActions';
import {
  type NewTaskPromptOption,
  type NewTaskQuickAction,
  quickActionInputToEditorContent,
} from '@/components/QuickActions/quickActionsConfig';
import { useQuickActionChatboxController } from '@/components/QuickActions/useQuickActionChatboxController';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import type { AttachedImage, ChatboxSendData, ChatboxSendSource } from '@verdent/app-shared-ui';
import type { UserMessageBody } from '@verdent/shared';
import { isPresetThinkLevel } from '@verdent/shared/functions';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import newTaskHomeDarkImage from '../../../../assets/images/new-task-view/home-black.png';
import newTaskHomeLightImage from '../../../../assets/images/new-task-view/home-white.png';
import { appController } from '../../../../models/AppController';
import {
  createPendingProjectPluginsModel,
  type ManagerPluginsModel,
} from '../../../../models/ManagerPluginsModel';
import { sortProjectsByLatestActivity } from '../../../../models/projectActivity';
import type { ProjectModel } from '../../../../models/ProjectModel';
import type { ChatboxAgentConfigData } from '../../../../models/SessionModel';
import type { WorkspaceModel } from '../../../../models/WorkspaceModel';

import { ipcService } from '../../../../services/IPCService';

import {
  deriveFallbackBaseName,
  resolveAvailableFallbackName,
} from '../../../../utils/defaultProjectName';
import {
  getCreateSessionModeFromMessage,
  normalizeMessageForRuntime,
} from '../../../../utils/sessionCreateMode';
import { getUserMessagePlainText } from '../../../../utils/userMessageText';
import { AddToChatTarget, useAddToChatControllerBinding } from '../../../AddToChat';
import { appViewModel } from '../../../AppViewModel';
import { Chatbox } from '../../../Chatbox';
import type { ChatboxController } from '../../../Chatbox/ChatboxController';
import { ChatboxData } from '../../../Chatbox/ChatboxData';
import { createProjectForLocation } from '../../../ProjectAdd/projectCreation';

import { SessionAgentPicker } from '../../../ProjectPage/SessionLayout/SessionAgentPicker';
import { resolveMainRouteCatalog } from '../../detailRouteAvailability';
import type { MainRouteOf, MainRouteView } from '../../types';
import type { WorkbenchModel } from '../../WorkbenchModel';
import { MainTitleBar } from '../MainTitleBar';
import { TerminalToggleButton } from '../TerminalToggleButton';
import { handleSendLegacyMultiModel } from './newTaskBootstrap';
import type { NewTaskProjectRuntime } from './newTaskProjectRuntime';
import { clearNewTaskProjectPreservingClosedDetail } from './newTaskProjectSelection';
import { NewTaskProjectSelector } from './NewTaskProjectSelector';
import { useNewTaskQuickActionIntent } from './useNewTaskQuickActionIntent';

type NewTaskRoute = MainRouteOf<'new-task'>;
type NewTaskRouteProjectSource = NonNullable<NewTaskRoute['projectSource']>;

function routeProjectSource(source: NewTaskRouteProjectSource | undefined): NewTaskRouteProjectSource {
  return source ?? 'local';
}

function findNewTaskProject(projects: ProjectModel[], route: NewTaskRoute) {
  // Control has already selected the execution location for this account.
  if (!route.projectId) return projects.length === 1 && projects[0]?.baseWorkspace
    ? projects[0] : undefined;
  const source = routeProjectSource(route.projectSource);
  return projects.find(project => project.id === route.projectId && project.sourceKind === source);
}

function syncProjectDetailContext(
  project: ProjectModel | undefined,
  workspace: WorkspaceModel | undefined,
  model: WorkbenchModel,
) {
  if (resolveMainRouteCatalog(model.activeMainRoute, model.sidebarCatalog) !== 'projects') {
    return;
  }
  if (!project?.capabilities.detailPanes || !workspace) return;
  model.updateDetailContext('extension-editor', {
    projectId: project.id,
    workspaceId: workspace.id,
  });
  model.updateDetailContext('extension-terminal', {
    projectId: project.id,
    workspaceId: workspace.id,
  });
}

function resolveNewTaskWorkspace(project: ProjectModel | undefined, workspaceId?: string) {
  if (!project) return undefined;
  return workspaceId
    ? project.visibleWorkspaces.find(workspace => workspace.id === workspaceId)
    : (project.baseWorkspace ?? project.activeWorkspace);
}

interface CreatedProjectForNewTask {
  project: ProjectModel;
  workspace: WorkspaceModel;
  promptText: string;
  localDefaultDir?: string;
}

async function createAutomaticNewTaskProject(
  runtime: NewTaskProjectRuntime,
  message: UserMessageBody,
): Promise<CreatedProjectForNewTask> {
  const promptText = getUserMessagePlainText(message);
  const baseName = deriveFallbackBaseName(promptText);
  let localDefaultDir: string | undefined;

  const project = await createProjectForLocation(runtime, {
    createLocalProject: async () => {
      const defaultDir = await ipcService.projects.getDefaultProjectDir();
      localDefaultDir = defaultDir;
      const { path: fallbackPath } = await resolveAvailableFallbackName({
        baseName,
        defaultDir,
      });
      const createdProject = await appController.createProject(fallbackPath);
      if (!createdProject) throw new Error('Failed to create project');
      return createdProject;
    },
  });
  const workspace = project.visibleWorkspaces[0] ?? project.activeWorkspace;
  if (!workspace) {
      appController.deleteProject(project.id);
    throw new Error('No workspace available');
  }

  return { project, workspace, promptText, localDefaultDir };
}

function scheduleLocalProjectRename(
  project: ProjectModel,
  promptText: string,
  defaultDir: string,
  message: UserMessageBody,
) {
  const renameSessionId = crypto.randomUUID();
  const modelOptions = appController.user.getConfiguredModelOptions(message.agentModel);
  ipcService.projects
    .generateProjectName(promptText, renameSessionId, defaultDir, modelOptions)
    .then(aiName => project.rename(aiName))
    .catch(() => {});
}

async function sendFirstTaskMessage({
  project,
  workspace,
  message,
  attachedImages,
  source,
  configData,
  model,
  pendingProjectPluginsModel,
  shouldApplyPendingPlugins,
  cloudProjectRenamePrompt,
}: {
  project: ProjectModel;
  workspace: WorkspaceModel;
  message: UserMessageBody;
  attachedImages: AttachedImage[];
  source: ChatboxSendSource;
  configData: Partial<ChatboxAgentConfigData>;
  model: WorkbenchModel;
  pendingProjectPluginsModel: ManagerPluginsModel;
  shouldApplyPendingPlugins: boolean;
  cloudProjectRenamePrompt?: string;
}): Promise<boolean> {
  let routedSessionId: string | null = null;
  try {
    if (shouldApplyPendingPlugins) {
      await pendingProjectPluginsModel.applyPendingSelectionToProject(
        project.ref,
        project.transport,
      );
    }

    const session = await workspace.createSession({
      mode: getCreateSessionModeFromMessage(message),
      ...(window.praxisCloudCodex?.() ? {
        name: Array.from(getUserMessagePlainText(message).trim()).slice(0, 55).join('') || '新建任务',
        cloudCli: { agent: message.agentModel, options: message.cliOptions },
      } : {}),
    });
    if (!session) throw new Error(t`Failed to create task`);

    session.updateChatboxAgentConfigData(configData);
    model.openProjectTask(project, session.id, workspace.id);
    routedSessionId = session.id;

    await session.sendMessage(message, attachedImages, { source, page: 'task' });

    workspace.newTaskDraft?.clear();
    return true;
  } catch (error) {
    if (!routedSessionId) {
      project.selectSession(undefined);
    }
    appViewModel.showErrorToast(t`Message wasn’t sent`, error);
    return false;
  }
}

export const NewTaskView: MainRouteView<'new-task'> = observer(function NewTaskView({
  route,
  model,
}) {
  useLingui();
  const bindMainChatbox = useAddToChatControllerBinding(AddToChatTarget.Main);
  const newTaskState = useNewTaskViewState(route, model);
  const {
    chatboxRef,
    chatboxData,
    displayWorkspace,
    handleProjectClear,
    handleProjectSelect,
    handleRuntimeChange,
    pendingProjectPluginsModel,
    pendingProjectSendRef,
    quickActionResetKey,
    requestedQuickAction,
    selectedProject,
    selectedWorkspace,
    selectableProjects,
    setQuickActionResetKey,
    setSelectedProject,
    setSelectedWorkspace,
    workspace,
  } = newTaskState;
  const { controller: chatboxController, handleControllerChange: handleChatboxControllerChange } =
    useQuickActionChatboxController(chatboxRef, bindMainChatbox);

  useEffect(() => {
    if (!chatboxController) return;
    return chatboxController.editorController.addDisplayLabelRemoveHandler(() => {
      setQuickActionResetKey(value => value + 1);
    });
  }, [chatboxController, setQuickActionResetKey]);

  const handleSend = useCallback(
    async (data: ChatboxSendData, source: ChatboxSendSource) => {
      const { attachedImages, planRules } = data;
      const message = normalizeMessageForRuntime(data.message);
      if (!message.content.length) return true;

      const project = selectedProject;
      const ws = workspace;

      const configData = {
        thinkLevel: message.thinkLevel,
        mode: message.mode,
        agentModel: message.agentModel,
        planModel: message.planModel,
        reviewModel: message.reviewModel,
        modelTierSelection: chatboxData.modelTierSelection,
        ...(isPresetThinkLevel(message) && { presetId: message.presetId }),
        planRules,
      };

      const models = chatboxRef.current?.chatboxData.selectedMultiModels ?? [];
      const isMultiModel = !!(
        project?.capabilities.multiModelTasks &&
        chatboxRef.current?.chatboxData.multiModel &&
        models.length > 1
      );

      // ── Multi-model path is shared between desktop / web (legacy sync flow).
      if (isMultiModel) {
        return await handleSendLegacyMultiModel({
          project,
          ws,
          message,
          attachedImages,
          planRules,
          models,
          source,
          model,
          getMultiModelThinkLevel: key =>
            chatboxRef.current?.chatboxData.getMultiModelThinkLevel(key),
        });
      }

      // ── Desktop: original main-branch flow (multi-IPC serial await) ────────
      let activeProject = project;
      let activeWs = ws;
      let cloudProjectRenamePrompt: string | undefined;
      let shouldApplyPendingPlugins = false;

      if (!activeProject) {
        const runtime = model.projectsNewTaskRuntime;

        try {
          const created = await createAutomaticNewTaskProject(runtime, message);
          activeProject = created.project;
          shouldApplyPendingPlugins = true;
          activeWs = created.workspace;
          cloudProjectRenamePrompt = undefined;

          setSelectedProject(activeProject);
          setSelectedWorkspace(activeWs);

          if (created.localDefaultDir) {
            scheduleLocalProjectRename(
              created.project,
              created.promptText,
              created.localDefaultDir,
              message,
            );
          }
        } catch (error) {
          appViewModel.showErrorToast(t`Failed to create project`, error);
          return false;
        }
      }

      if (!activeWs) {
        activeWs = activeProject.baseWorkspace ?? activeProject.activeWorkspace;
      }
      if (!activeWs) {
        appViewModel.showErrorToast(
          t`No workspace is available for this project`,
          new Error('No workspace available for the selected project'),
        );
        return false;
      }

      return await sendFirstTaskMessage({
        project: activeProject,
        workspace: activeWs,
        message,
        attachedImages,
        source,
        configData,
        model,
        pendingProjectPluginsModel,
        shouldApplyPendingPlugins,
        cloudProjectRenamePrompt,
      });
    },
    [
      selectedProject,
      workspace,
      model,
      handleProjectSelect,
      pendingProjectPluginsModel,
      chatboxData,
    ],
  );

  useEffect(() => {
    const pendingSend = pendingProjectSendRef.current;
    if (!pendingSend || !selectedProject || !workspace) return;

    pendingProjectSendRef.current = null;
    void handleSend(pendingSend.data, pendingSend.source).then(pendingSend.resolve);
  }, [handleSend, selectedProject, workspace]);

  const handleQuickActionExplore = useCallback(
    (action: Extract<NewTaskQuickAction, { kind: 'explore' }>) => {
      chatboxRef.current?.editorController.setDisplayLabel(
        action.id,
        action.label,
        action.icon ?? 'rocket',
        quickActionInputToEditorContent(action),
        action.placeholder,
        action.message,
        'end',
      );
    },
    [],
  );

  const handleQuickActionSend = useCallback((message: string) => {
    void chatboxRef.current?.send('button', [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: message }],
      },
    ]);
  }, []);

  const handleQuickPromptSelect = useCallback(
    (
      action: Extract<NewTaskQuickAction, { kind: 'explore' }>,
      prompt: NewTaskPromptOption,
    ) => {
      chatboxRef.current?.editorController.setDisplayLabel(
        action.id,
        action.label,
        action.icon ?? 'rocket',
        quickActionInputToEditorContent(prompt),
        action.placeholder,
        action.message,
        'document-start',
      );
    },
    [],
  );

  const terminalToggleButton = (
    <TerminalToggleButton
      open={model.bottomTerminalOpen}
      onToggle={() => model.toggleBottomTerminal()}
    />
  );

  return (
    <div className='relative flex min-h-0 flex-1 flex-col overflow-hidden'>
      <MainTitleBar
        model={model}
        className='px-3'
        trailing={terminalToggleButton}
      >
        <span className='text-[14px] font-semibold leading-5 text-black-clear-85-v2'>
          <Trans>New task</Trans>
        </span>
      </MainTitleBar>

      <div className='flex min-h-0 flex-1 flex-col items-center justify-start overflow-y-auto pb-8 pt-[clamp(24px,10vh,117px)]'>
        {/* Branding */}
        <div className='relative z-10 flex flex-col items-center gap-0 text-center'>
          <img
            src={newTaskHomeLightImage}
            alt=''
            aria-hidden='true'
            className='h-[74px] w-[120px] object-contain dark:hidden'
          />
          <img
            src={newTaskHomeDarkImage}
            alt=''
            aria-hidden='true'
            className='hidden h-[74px] w-[120px] object-contain dark:block'
          />
          <p className='whitespace-nowrap text-[18px] font-semibold leading-7 text-black-clear-85-v2'>
            Let it be Verdent
          </p>
        </div>

        {/* Input area */}
        <div className='relative z-10 mt-12 w-full min-w-[328px] max-w-[800px] px-3'>
          {/* Project selector. In web mode, also show in-flight clone
              progress text right next to the selector. */}
          <div className='mb-3'>
            <NewTaskProjectSelector
              projects={selectableProjects}
              selectedProject={selectedProject}
              selectedWorkspace={selectedWorkspace}
              selectedRuntime={model.projectsNewTaskRuntime}
              onSelect={handleProjectSelect}
              onClear={handleProjectClear}
              onRuntimeChange={handleRuntimeChange}
              source='chatbox'
            />

          </div>

          {/* Chatbox */}
          <div className='relative'>
            {displayWorkspace && (
              <div className='absolute right-6 top-5 z-20'>
                <SessionAgentPicker session={undefined} workspace={displayWorkspace} />
              </div>
            )}
            <Chatbox
              ref={chatboxRef}
              onControllerChange={handleChatboxControllerChange}
              appearance='landing'
              testIdPrefix={`chat-composer-new-task-project-${selectedProject?.key ?? 'none'}-workspace-${displayWorkspace?.key ?? 'none'}`}
              cacheKey='new-task'
              project={selectedProject}
              workspace={displayWorkspace}
              isHomePage
              onSend={handleSend}
              onStop={() => {}}
              btnType='send'
              enablePlanModeShortcut
              sendDisabled={false}

              chatboxData={chatboxData}
              placeholder={
                t`What would you like Verdent to work on? Use @ to add context.`
              }
              telemetryContext={{ from: 'manager', page: 'task' }}
              pluginsModel={selectedProject ? undefined : pendingProjectPluginsModel}
              pluginsPlacement='bottom'
              showMultiModelToggle={
                selectedProject?.capabilities.multiModelTasks &&
                (appController.featureFlags?.multiModel ||
                  appController.user.isMultiModelEligible)
              }
            />
          </div>

          <NewTaskQuickActions
            scope='project'
            telemetryContext={{ from: 'manager', page: 'task', position: 'below_input' }}
            resetKey={quickActionResetKey}
            requestedSelection={requestedQuickAction}
            onExplore={handleQuickActionExplore}
            onPromptSelect={handleQuickPromptSelect}
            onDirectSend={handleQuickActionSend}
          />
        </div>

      </div>
    </div>
  );
});

function useNewTaskViewState(route: NewTaskRoute, model: WorkbenchModel) {
  const chatboxRef = useRef<ChatboxController>(null);
  const pendingProjectSendRef = useRef<{
    data: ChatboxSendData;
    source: ChatboxSendSource;
    resolve: (success: boolean) => void;
  } | null>(null);

  const [pendingLocalProjectPluginsModel] = useState(() =>
    createPendingProjectPluginsModel('local', ipcService),
  );
  const pendingProjectPluginsModel =
    pendingLocalProjectPluginsModel;
  const selectableProjects = useMemo(
    () =>
      sortProjectsByLatestActivity([
        ...appController.projects,
      ]),
    [appController.projects],
  );
  const [selectedProject, setSelectedProject] = useState<ProjectModel | undefined>(() =>
    findNewTaskProject(selectableProjects, route),
  );
  const [quickActionResetKey, setQuickActionResetKey] = useState(0);
  const [selectedWorkspace, setSelectedWorkspace] = useState<WorkspaceModel | undefined>(() => {
    const project = findNewTaskProject(selectableProjects, route);
    return resolveNewTaskWorkspace(project, route.workspaceId);
  });
  const workspace = selectedWorkspace;
  const displayWorkspace = workspace ?? selectedProject?.baseWorkspace ?? selectedProject?.activeWorkspace;
  const [fallbackChatboxData] = useState(
    () => new ChatboxData({ ignorePersistedManualSelection: true }),
  );
  const [detachedChatboxData, setDetachedChatboxData] = useState<ChatboxData>();
  const workspaceChatboxData =
    displayWorkspace?.newTaskDraft ??
    (displayWorkspace
      ? (displayWorkspace.newTaskDraft ??= new ChatboxData({ ignorePersistedManualSelection: true }))
      : fallbackChatboxData);
  const chatboxData = detachedChatboxData ?? workspaceChatboxData;

  const requestedQuickAction = useNewTaskQuickActionIntent(chatboxData);

  useEffect(() => {
    const project = findNewTaskProject(selectableProjects, route);
    const ws = resolveNewTaskWorkspace(project, route.workspaceId);
    setSelectedProject(project);
    setSelectedWorkspace(ws);
    syncProjectDetailContext(project, ws, model);
  }, [route.projectId, route.workspaceId, route.projectSource, model, selectableProjects]);

  useEffect(() => {
    if (
      !selectedProject ||
      selectableProjects.some(
        project =>
          project.id === selectedProject.id && project.sourceKind === selectedProject.sourceKind,
      )
    ) {
      return;
    }

    const fallbackProject = selectableProjects[0];
    const fallbackWorkspace = fallbackProject?.baseWorkspace ?? fallbackProject?.activeWorkspace;
    setSelectedProject(fallbackProject);
    setSelectedWorkspace(fallbackWorkspace);
    syncProjectDetailContext(fallbackProject, fallbackWorkspace, model);
  }, [selectableProjects, model, selectedProject]);

  useEffect(() => {
  }, [chatboxData]);

  useEffect(() => {
    const syncKey = 'new-task-draft';
    chatboxData.enableSync(syncKey);
    return () => chatboxData.disableSync();
  }, [chatboxData]);

  const handleProjectSelect = useCallback((project: ProjectModel, ws: WorkspaceModel) => {
    setDetachedChatboxData(undefined);
    setSelectedProject(project);
    setSelectedWorkspace(ws);
    syncProjectDetailContext(project, ws, model);
    model.openMain('new-task', {
      projectId: project.id,
      workspaceId: ws.id,
      projectSource: project.sourceKind,
    });
  }, [model]);

  const handleProjectClear = useCallback(() => {
    setDetachedChatboxData(chatboxData);
    setSelectedProject(undefined);
    setSelectedWorkspace(undefined);
    clearNewTaskProjectPreservingClosedDetail(model);
  }, [chatboxData, model]);

  const handleRuntimeChange = useCallback((runtime: NewTaskProjectRuntime) => {
    model.setProjectsNewTaskRuntime(runtime);
  }, [model]);

  return {
    chatboxRef,
    chatboxData,
    displayWorkspace,
    handleProjectClear,
    handleProjectSelect,
    handleRuntimeChange,
    pendingProjectPluginsModel,
    pendingProjectSendRef,
    quickActionResetKey,
    requestedQuickAction,
    selectedProject,
    selectedWorkspace,
    selectableProjects,
    setQuickActionResetKey,
    setSelectedProject,
    setSelectedWorkspace,
    workspace,
  };
}
