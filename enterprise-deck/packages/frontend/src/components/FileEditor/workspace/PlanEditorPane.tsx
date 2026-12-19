/**
 * PlanEditorPane - Workspace plan editor pane.
 */

import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Trans } from '@lingui/react/macro';
import { CheckIcon, CopyAIcon, DownloadPlanWindowIcon } from '@verdent/design/icons';
import { Button, IconButton } from '@verdent/design/v2';
import { Container, SelectionInfo } from '@verdent/markdown';
import dayjs from 'dayjs';
import { debounce } from 'lodash-es';
import { observer } from 'mobx-react-lite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SubtleBadge } from '@/components/common/SubtleBadge';
import { useTheme } from '@/components/ThemeContext';
import { ChatboxData } from '../../../components/Chatbox/ChatboxData';
import { AgentModelSelector } from '../../../components/Chatbox/Toolbar/AgentModelSelector';
import { ThinkSwitcher } from '../../../components/Chatbox/Toolbar/ThinkSwitcher';
import { appController } from '../../../models/AppController';
import type { ProjectModel } from '../../../models/ProjectModel';
import type { SessionModel } from '../../../models/SessionModel';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import { ImageEditorInput } from '../../../services/editor/ImageEditorInput';
import {
  formatLegacyPlanFileName,
  formatPlanFileName,
  PlanEditorInput,
  sanitizeFileName,
} from '../../../services/editor/PlanEditorInput';
import { ipcService } from '../../../services/IPCService';
import { convertSvgToBase64, saveSvgAsPng } from '../../../utils/svgToPng';
import { useAddToChat } from '../../AddToChat';
import { appViewModel } from '../../AppViewModel';
import '../tiptap.css';
import { useWorkspaceEditor } from './WorkspaceEditorProvider';

export interface PlanEditorPaneProps {
  input: PlanEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

// Resolve the owning source first; a referenced historical plan may outlive
// its in-memory session, but must still use the project's transport.
function findSessionContext(input: PlanEditorInput): {
  session: SessionModel | undefined;
  project: ProjectModel;
  workspaceId: string;
} | null {
  const project = appController.getProjectByRef({
    source: input.projectSource,
    projectId: input.projectId,
  });
  if (!project) return null;
  const sessionWorkspace = project.workspaces.find(workspace =>
    workspace.sessions.some(item => item.id === input.sessionId),
  );
  const workspace = sessionWorkspace ?? project.findWorkspaceById(input.workspaceId);
  const session = sessionWorkspace?.sessions.find(item => item.id === input.sessionId);
  return { session, project, workspaceId: workspace?.id ?? input.workspaceId };
}

// Helper to find tool userResponse from session by toolReqId
function findToolUserResponse(
  session: SessionModel,
  toolReqId: string,
): { content: string | undefined } | undefined {
  for (const turn of session.chatTurns) {
    const tool = turn.agentWorkingTree.messages.find(
      msg => msg.type === 'toolCall' && msg.id === toolReqId && msg.toolName === 'submit_plan',
    );
    if (tool && tool.type === 'toolCall' && tool.userResponse) {
      return tool.userResponse as { content: string | undefined };
    }
  }
  return undefined;
}

export const PlanEditorPane = observer(
  ({ input, tabState: _tabState, editorGroup }: PlanEditorPaneProps) => {
    const { i18n } = useLingui();
    const { theme } = useTheme();
    const addToChatService = useAddToChat();

    const [isCopySuccess, setIsCopySuccess] = useState(false);
    const [isSaveSuccess, setIsSaveSuccess] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [planContent, setPlanContent] = useState<string>('');
    const changeVersionRef = useRef<number>(0);
    const lastWrittenVersionRef = useRef<number>(0);
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { editorService } = useWorkspaceEditor();
    const sessionContext = findSessionContext(input);
    const session = sessionContext?.session;
    const sourceProject = sessionContext?.project;
    const planTransport = sourceProject?.transport ?? ipcService;
    const planEventSource = sourceProject?.eventSource;
    const workspaceId = sessionContext?.workspaceId ?? input.workspaceId;
    const telemetryProject = sourceProject ?? appController.activeProject ?? undefined;
    const telemetryWorkspace = telemetryProject?.workspaces.find(
      workspace => workspace.id === workspaceId,
    );
    const userResponse = session ? findToolUserResponse(session, input.toolReqId) : undefined;

    const canApprovePlan = session?.canApprovePlan(input.toolReqId) ?? false;
    const isEditable = input.editable && !!session && userResponse === undefined;

    useEffect(() => {
      return () => {
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      };
    }, []);

    const planFilePath = useMemo(() => {
      if (!workspaceId) return null;
      const projectId = session?.projectId || input?.projectId;
      const sanitizedTitle = sanitizeFileName(input.title || 'plan');
      const fileName = formatPlanFileName(input.sessionId, input.toolReqId, sanitizedTitle);
      return `${projectId}/${workspaceId}/${fileName}`;
    }, [session, workspaceId, input.sessionId, input.toolReqId, input.title]);

    const legacyPlanFilePath = useMemo(() => {
      if (!workspaceId) return null;
      const projectId = session?.projectId || input?.projectId;
      const fileName = formatLegacyPlanFileName(
        input.sessionId,
        input.toolReqId,
        input.title || 'plan',
      );
      return `${projectId}/${workspaceId}/${fileName}`;
    }, [session, workspaceId, input.sessionId, input.toolReqId, input.title]);

    const planAbsolutePathRef = useRef<string | null>(null);

    useEffect(() => {
      if (!planFilePath) {
        planAbsolutePathRef.current = null;
        return;
      }
      void planTransport.file.getPlanAbsolutePath(planFilePath).then(path => {
        planAbsolutePathRef.current = path;
      });
    }, [planFilePath, planTransport]);

    useEffect(() => {
      if (!planFilePath) return;

      const loadPlanContent = async () => {
        let content = await planTransport.file.readTempFile(planFilePath);
        if (!content && legacyPlanFilePath && legacyPlanFilePath !== planFilePath) {
          content = await planTransport.file.readTempFile(legacyPlanFilePath);
        }
        if (content) {
          setPlanContent(content);
        } else if (input.markdown) {
          await planTransport.file.writeTempFile(planFilePath, input.markdown);
          setPlanContent(input.markdown);
        }
      };

      void loadPlanContent();
    }, [planFilePath, legacyPlanFilePath, input.markdown, planTransport]);

    useEffect(() => {
      if (!planFilePath || !planEventSource) return;

      const cleanup = planEventSource.on(
        'file:plan-changed',
        (data: { filePath: string; content: string }) => {
          if (data.filePath.endsWith(planFilePath)) {
            if (changeVersionRef.current > lastWrittenVersionRef.current) {
              return;
            }
            setPlanContent(data.content);
          }
        },
      );

      return cleanup;
    }, [planFilePath, planEventSource]);

    const handleInsertToChat = useCallback(
      (selection: SelectionInfo) => {
        addToChatService.insertPlanMention({
          planId: input.toolReqId,
          title: input.title,
          sessionId: input.sessionId,
          path: planAbsolutePathRef.current ?? undefined,
          startPos: selection.startPos,
          endPos: selection.endPos,
          startLine: selection.startLine,
          endLine: selection.endLine,
          selectContent: selection.selectContent,
        });
      },
      [addToChatService, input.toolReqId, input.title, input.sessionId],
    );

    const handleInsertToNewTask = useCallback(
      (selection: SelectionInfo) => {
        const project = appController.activeProject;
        if (!project?.activeWorkspace) return;

        const workspace = project.activeWorkspace;

        if (workspace.activeSessionId === undefined) {
          handleInsertToChat(selection);
          return;
        }

        const content = addToChatService.insertPlanMentionToNewTask({
          planId: input.toolReqId,
          title: input.title,
          sessionId: input.sessionId,
          path: planAbsolutePathRef.current ?? undefined,
          startPos: selection.startPos,
          endPos: selection.endPos,
          startLine: selection.startLine,
          endLine: selection.endLine,
          selectContent: selection.selectContent,
        });

        if (!workspace.newTaskDraft) {
          workspace.newTaskDraft = new ChatboxData({ ignorePersistedManualSelection: true });
        }
        workspace.newTaskDraft.cacheDraft(content, []);
        workspace.newTaskDraft.whenChatboxReady(controller => controller.focus());
        appController.router?.openNewTask(project.id, workspace.id, project.sourceKind);
      },
      [addToChatService, handleInsertToChat, input.toolReqId, input.title, input.sessionId],
    );

    const handleCopy = useCallback(async () => {
      try {
        await navigator.clipboard.writeText(planContent);
        setIsCopySuccess(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setIsCopySuccess(false), 1500);
      } catch (error) {
        console.error('Failed to copy:', error);
      }
    }, [planContent]);

    const handleSave = useCallback(async () => {
      const sanitizedTitle = sanitizeFileName(input.title) || 'plan';
      const ts = dayjs().format('MMDDHHmm');
      const fileName = `${sanitizedTitle}-${ts}.plan.md`;
      const dirPath = `${input.workingDir}/.verdent/plans`;
      const filePath = `${dirPath}/${fileName}`;

      try {
        await editorService.modelTransport.file.createDirectory(input.projectId, dirPath);
        await editorService.modelTransport.file.writeFile(input.projectId, filePath, planContent);
        setIsSaveSuccess(true);
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => setIsSaveSuccess(false), 1500);
        await editorService.openFile(filePath, 'default');
      } catch (error) {
        console.error('Failed to save plan:', error);
      }
    }, [input.title, input.projectId, input.workingDir, editorService, planContent]);

    const handleMermaidDownload = useCallback(
      async (svgString: string) => {
        const defaultFileName = `mermaid-${dayjs().format('YYYYMMDD-HHmmss')}.png`;
        const result = await ipcService.client.showSaveDialog({
          defaultPath: defaultFileName,
          filters: [{ name: 'PNG Image', extensions: ['png'] }],
        });

        if (result.canceled || !result.filePath) return;

        try {
          await saveSvgAsPng({
            svgString,
            filePath: result.filePath,
            theme,
          });
        } catch (error) {
          console.error('Failed to save mermaid image:', error);
        }
      },
      [theme],
    );

    const handleMermaidPreview = useCallback(
      async (svgString: string) => {
        try {
          const base64Data = await convertSvgToBase64({ svgString, theme });
          const fileName = 'mermaid-preview.png';
          const filePath = await ipcService.file.saveBase64ToTemp(base64Data, fileName);

          const imageInput = new ImageEditorInput({
            filePath,
            workingDir: '',
            projectId: input.projectId,
          });

          await editorGroup.openEditor(imageInput);
        } catch (error) {
          console.error('Failed to preview mermaid image:', error);
        }
      },
      [input.projectId, editorGroup, theme],
    );

    const handleSubmit = useCallback(async () => {
      if (isSubmitting) return;
      if (!session) {
        appViewModel.showErrorToast(
          t`Task not found`,
          new Error(`Session not found: ${input.sessionId}`),
        );
        return;
      }

      setIsSubmitting(true);
      try {
        session.syncPlanToChatbox();
        await session.approvePlan(input.toolReqId, planContent);

        const viewOnlyInput = new PlanEditorInput({
          toolReqId: input.toolReqId,
          sessionId: input.sessionId,
          markdown: planContent,
          editable: false,
          title: input.title,
          projectId: input.projectId,
          projectSource: input.projectSource,
          workingDir: input.workingDir,
          workspaceId: input.workspaceId,
        });

        editorGroup.replaceEditor(input, viewOnlyInput);
      } catch (error) {
        appViewModel.showErrorToast(t`Failed to submit plan`, error);
      } finally {
        setIsSubmitting(false);
      }
    }, [editorGroup, input, isSubmitting, session, planContent]);

    const debouncedUpdateFile = useMemo(
      () =>
        debounce((filePath: string, content: string, version: number) => {
          void planTransport.file.updateTempFile(filePath, content).then(() => {
            lastWrittenVersionRef.current = version;
          });
        }, 500),
      [planTransport],
    );

    const handleMarkdownChange = useCallback(
      (md: string) => {
        if (!planFilePath) return;
        changeVersionRef.current += 1;
        const currentVersion = changeVersionRef.current;
        setPlanContent(md);
        session?.setPlanDraft(input.toolReqId, md);
        debouncedUpdateFile(planFilePath, md, currentVersion);
      },
      [planFilePath, debouncedUpdateFile, session, input.toolReqId],
    );

    return (
      <div className='markdown-preview-wrapper flex flex-col h-full bg-transparent'>
        {/* Header / Toolbar */}
        <div className='overflow-scroll scrollbar-hide flex'>
          <div className='relative min-w-110 flex flex-grow justify-between items-center gap-2 px-3 py-2 border-b border-clear-100'>
            <div className='flex min-w-0 flex-1 items-center gap-2'>
              <span className='min-w-0 truncate text-sm font-semibold text-clear-800'>
                {input.title}
              </span>
              <SubtleBadge>
                {isEditable ? <Trans>Edit mode</Trans> : <Trans>View only</Trans>}
              </SubtleBadge>
            </div>
            <div className='flex flex-none shrink-0 items-center justify-end gap-2'>
              <div className='flex items-center gap-1'>
                <IconButton
                  icon={
                    isSaveSuccess ? (
                      <CheckIcon size={14} className='text-status-success-success-v2' />
                    ) : (
                      <DownloadPlanWindowIcon size={14} />
                    )
                  }
                  size={24}
                  tooltip={t`Save to workspace`}
                  onPress={handleSave}
                  className='text-black-clear-65-v2'
                />
                <IconButton
                  icon={
                    isCopySuccess ? (
                      <CheckIcon size={14} className='text-status-success-success-v2' />
                    ) : (
                      <CopyAIcon size={14} />
                    )
                  }
                  size={24}
                  tooltip={t`Copy`}
                  onPress={handleCopy}
                  className='text-black-clear-65-v2'
                />
              </div>
              {canApprovePlan && session && (
                <>
                  <span aria-hidden='true' className='h-4 w-px shrink-0 bg-border-clear-10-6-v2' />
                  <div className='flex items-center gap-0'>
                    <AgentModelSelector
                      chatboxData={session.getPlanChatboxData()}
                      height={24}
                      useButtonTrigger
                      buttonClassName='!px-2'
                      iconClassName='translate-y-px'
                      getTelemetryContext={() => ({
                        session,
                        project: telemetryProject,
                        workspace: telemetryWorkspace,
                      })}
                    />
                    <ThinkSwitcher
                      chatboxData={session.getPlanChatboxData()}
                      isCompact
                      height={24}
                      useButtonTrigger
                    />
                    {isEditable && (
                      <Button
                        variant='primary'
                        size={24}
                        className='ml-2 !font-normal [&_*]:!font-normal'
                        onPress={handleSubmit}
                        isDisabled={isSubmitting || session.status === 'running'}
                      >
                        {isSubmitting ? <Trans>Running…</Trans> : <Trans>Build</Trans>}
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className='flex-1 overflow-auto relative'>
          <Container
            i18n={i18n}
            defaultValue={planContent}
            theme={theme}
            isEditable={isEditable}
            onMdChange={handleMarkdownChange}
            onInsertToChat={handleInsertToChat}
            onInsertToNewTask={handleInsertToNewTask}
            onMermaidDownload={handleMermaidDownload}
            onMermaidPreview={handleMermaidPreview}
          />
        </div>
      </div>
    );
  },
);
