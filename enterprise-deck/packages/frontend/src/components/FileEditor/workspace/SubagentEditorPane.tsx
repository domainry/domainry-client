import type {
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  ChatTurnData,
  ToolCallStatus,
} from '@verdent/shared';
import { observer } from 'mobx-react-lite';
import { useCallback, useMemo, useRef, useState } from 'react';

import { appController } from '../../../models/AppController';
import type { ProjectModel } from '../../../models/ProjectModel';
import type { ProjectRef } from '../../../models/projectSource';
import type { SessionModel } from '../../../models/SessionModel';
import type { WorkspaceModel } from '../../../models/WorkspaceModel';
import type { EditorGroup, IEditorTabState } from '../../../services/editor/EditorGroup';
import type { SubagentEditorInput } from '../../../services/editor/SubagentEditorInput';
import type { ChatboxController } from '../../Chatbox/ChatboxController';
import { ChatMessageContext } from '../../ChatMessage/context/ChatMessageContext';
import { ChatTurnItemProvider } from '../../ChatMessage/context/ChatTurnItemContenxt';
import { SubagentConversationViewport } from './SubagentConversationViewport';
import {
  createSubagentConversationTree,
  createSubagentResultFallbackTree,
  ensureSubagentFinalResult,
} from './subagentConversationTree';
import { useWorkspaceEditor } from './useWorkspaceEditor';

export interface SubagentEditorPaneProps {
  input: SubagentEditorInput;
  tabState: IEditorTabState;
  editorGroup: EditorGroup;
}

interface SessionContext {
  session: SessionModel;
  workspace: WorkspaceModel;
  project: ProjectModel;
  childTree: AgentWorkingTreeData;
  turn?: ChatTurnData;
  toolCall?: AgentWorkingTreeToolCallMessage<'spawn_subagent'>;
}

export function findSessionContext(
  projectRef: ProjectRef,
  workspaceId: string,
  sessionId: string,
  toolReqId: string,
  parentToolReqId: string | undefined,
  subagentIndex: number | undefined,
  directWorkingTree?: AgentWorkingTreeData,
): SessionContext | null {
  const project = appController.getProjectByRef(projectRef);
  if (!project) return null;

  const workspace = project.findWorkspaceById(workspaceId);
  const session = workspace?.sessions.find(candidate => candidate.id === sessionId);
  if (!session || !workspace) return null;

  const turnContext = findTurnContextByToolReqId(
    session,
    parentToolReqId ?? toolReqId,
  );
  const conversationRootToolReqId = parentToolReqId ?? toolReqId;
  const liveTree = turnContext?.childTree;
  const selectedLiveTree = liveTree
    ? createSubagentConversationTree(liveTree, {
        parentToolReqId: conversationRootToolReqId,
        subagentIndex,
        filterBySubagentIndex: true,
      })
    : undefined;
  const selectedDirectTree = directWorkingTree
    ? createSubagentConversationTree(directWorkingTree, {
        parentToolReqId: conversationRootToolReqId,
      })
    : undefined;
  const selectedTree = selectedLiveTree?.messages.length
    ? selectedLiveTree
    : selectedDirectTree?.messages.length
      ? selectedDirectTree
      : selectedLiveTree ?? selectedDirectTree;
  const resultFallbackTree = createSubagentResultFallbackTree({
    toolReqId: conversationRootToolReqId,
    toolResult: turnContext?.toolCall.toolResult,
    subagentIndex,
  });
  const childTree = ensureSubagentFinalResult(selectedTree, resultFallbackTree);
  if (!childTree) return null;

  return {
    session,
    workspace,
    project,
    childTree,
    turn: turnContext?.turn,
    toolCall: turnContext?.toolCall,
  };
}

function findTurnContextByToolReqId(
  session: SessionModel,
  toolReqId: string,
): {
  childTree: AgentWorkingTreeData | null;
  toolCall: AgentWorkingTreeToolCallMessage<'spawn_subagent'>;
  turn: ChatTurnData;
} | null {
  for (const turn of session.chatTurns) {
    for (const msg of turn.agentWorkingTree.messages) {
      if (msg.type === 'toolCall' && msg.id === toolReqId && msg.toolName === 'spawn_subagent') {
        const toolCall = msg as AgentWorkingTreeToolCallMessage<'spawn_subagent'>;
        return {
          childTree: toolCall.childTree ?? null,
          toolCall,
          turn,
        };
      }
    }
  }
  return null;
}

export function getSubagentProcessStatus(
  toolStatus: ToolCallStatus | undefined,
  tree: AgentWorkingTreeData,
): 'running' | 'success' | 'error' {
  const hasFinalOutput = tree.messages.some(
    message =>
      message.type === 'view' &&
      message.textType === 'text' &&
      message.phase === 'final' &&
      message.status === 'finished',
  );
  if (hasFinalOutput) return 'success';
  if (toolStatus === 'calling' || toolStatus === 'streaming') return 'running';
  if (toolStatus === 'error') return 'error';
  if (toolStatus === 'success') return 'success';

  return 'running';
}

function getTimestamp(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

export const SubagentEditorPane = observer(
  ({ input, tabState: _tabState, editorGroup: _editorGroup }: SubagentEditorPaneProps) => {
    const { editorService } = useWorkspaceEditor();
    const sessionContext = findSessionContext(
      {
        source: editorService.projectSource,
        projectId: editorService.projectId,
      },
      editorService.workspaceId,
      input.sessionId,
      input.toolReqId,
      input.parentToolReqId,
      input.subagentIndex,
      input.workingTree,
    );

    const [validatedFiles] = useState(() => new Set<string>());
    const chatboxRef = useRef<ChatboxController | null>(null);

    const validateFileReference = useCallback(() => {
      // no-op in editor pane
    }, []);

    const handleFileClick = useCallback(() => {
      // no-op in editor pane
    }, []);

    const contextValue = useMemo(() => {
      if (!sessionContext) return null;
      return {
        project: sessionContext.project,
        session: sessionContext.session,
        workspace: sessionContext.workspace,
        chatboxRef,
        validatedFiles,
        validateFileReference,
        handleFileClick,
      };
    }, [sessionContext, validatedFiles, validateFileReference, handleFileClick]);

    if (!sessionContext || !contextValue) {
      return (
        <div className='flex h-full w-full items-center justify-center text-clear-500'>
          No content available
        </div>
      );
    }

    const content = (
      <SubagentConversationViewport
        sessionId={input.sessionId}
        toolReqId={input.parentToolReqId ?? input.toolReqId}
        subagentIndex={input.subagentIndex}
        scene={input.scene}
        tree={sessionContext.childTree}
        status={getSubagentProcessStatus(
          sessionContext.toolCall?.toolStatus ?? input.toolStatus,
          sessionContext.childTree,
        )}
        startTimestamp={
          getTimestamp(sessionContext.toolCall?.startAt) ??
          sessionContext.turn?.userMessageTimestamp
        }
        turnEndTimestamp={
          getTimestamp(sessionContext.toolCall?.endAt) ??
          sessionContext.turn?.assistantTimestamp
        }
      />
    );

    return (
      <ChatMessageContext.Provider value={contextValue}>
        {sessionContext.turn ? (
          <ChatTurnItemProvider turn={sessionContext.turn}>{content}</ChatTurnItemProvider>
        ) : (
          content
        )}
      </ChatMessageContext.Provider>
    );
  },
);

SubagentEditorPane.displayName = 'SubagentEditorPane';
