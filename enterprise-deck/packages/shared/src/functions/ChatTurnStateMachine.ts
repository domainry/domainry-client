import {
  AgentStreamEvent,
  AgentUpstreamMessage,
  AgentWorkingTreeData,
  AgentWorkingTreeToolCallMessage,
  AgentWorkingTreeViewMessage,
  AgentWorkingTreeWorkingInfoMessage,
  ChatTurnData,
  isInteractiveToolName,
  TodoItem,
  ToolUseName,
  TurnBoundaryId,
  UserControlBody,
  UserMessageBody,
  UserPendingStatus,
} from '../types/index.js';
import { isPresetThinkLevel } from './thinkLevelGuards.js';

const TODO_TOOL_NAMES = new Set<string>(['TodoWrite', 'todo_update', 'tool_todo_update']);

type TreePath = number[];

function mergeTurnMetadata(
  baseMetadata: ChatTurnData['metadata'],
  incomingMetadata: ChatTurnData['metadata'],
): ChatTurnData['metadata'] {
  if (!baseMetadata) return incomingMetadata;
  if (!incomingMetadata) return baseMetadata;
  return {
    ...baseMetadata,
    ...incomingMetadata,
  };
}

function mergeTurnUsage(
  baseUsage: ChatTurnData['usage'],
  incomingUsage: ChatTurnData['usage'],
): ChatTurnData['usage'] {
  if (!incomingUsage) return baseUsage;
  return {
    ...incomingUsage,
    turnConvIdSeed: incomingUsage.turnConvIdSeed ?? baseUsage?.turnConvIdSeed,
  };
}

export class ChatTurnStateMachine {
  constructor() {}

  /**
   * Reduce one upstream message into the turn that owns it.
   *
   * A user confirmation starts a separate control turn, but the resumed
   * interactive tool result still belongs to the earlier turn that contains
   * the matching tool call. Routing by tool-call id keeps the original card
   * authoritative while later assistant text remains in the control turn.
   */
  reduceAgentUpstreamMessageInTurns(
    turns: readonly ChatTurnData[],
    message: AgentUpstreamMessage,
  ): { turnIndex: number; nextState: ChatTurnData } | null {
    if (turns.length === 0) return null;

    let turnIndex = turns.length - 1;
    if (message.type === 'tool_result') {
      for (let index = turns.length - 1; index >= 0; index--) {
        if (this.treeContainsToolCall(turns[index].agentWorkingTree, message.body.id)) {
          turnIndex = index;
          break;
        }
      }
    }

    return {
      turnIndex,
      nextState: this.reduce(turns[turnIndex], {
        type: 'agent-stream',
        message,
      }),
    };
  }

  getInitialState(id: string): ChatTurnData {
    return {
      userMessage: null,
      userMessageType: undefined,
      userMessageId: null,
      agentSessionId: null,
      agentWorkingTree: this.getNewWorkingTree(id),
      wip: false,
      agentModel: undefined,
      agentMode: undefined,
    };
  }

  getNewWorkingTree(id: string): AgentWorkingTreeData {
    return {
      id,
      messages: [],
      todos: [],
    };
  }

  reduce(previousState: ChatTurnData, event: AgentStreamEvent): ChatTurnData {
    if (event.type === 'user-message') {
      const baseState = this.getInitialState(String(event.msgId));
      return this.reduceUserMessage(
        baseState,
        event.message,
        event.msgId,
        event.metadata,
        event.userCheckpointId,
        event.userMessageTimestamp,
      );
    }
    if (event.type === 'steer-message') {
      return this.reduceSteerMessage(previousState, event);
    }
    if (event.type === 'agent-stream') {
      return this.reduceFromAgentUpstreamMessage(previousState, event.message);
    }
    if (event.type === 'user-control') {
      return this.reduceUserControl(previousState, event);
    }
    if (event.type === 'agent-status') {
      const clearedTree = this.clearWorkingInfoMessages(previousState.agentWorkingTree, {
        preserveCompactCancellation: event.code === 'stop',
      });
      if (event.code === 'pending') {
        return {
          ...previousState,
          wip: false,
          agentWorkingTree: this.updateUserPendingStatusInTree(clearedTree, undefined, 'pending'),
          usage: mergeTurnUsage(previousState.usage, event.usage),
          metadata: mergeTurnMetadata(previousState.metadata, event.metadata),
          statusCheckpointId: event.statusCheckpointId ?? previousState.statusCheckpointId,
          statusMessageId: event.msgId ?? previousState.statusMessageId,
          assistantTimestamp: event.assistantTimestamp ?? previousState.assistantTimestamp,
          turnResult: {
            statusCode: 'pending',
          },
        };
      }
      const processedTree = this.markPendingInteractiveToolsAsSkipInTree(
        this.markIncompeleteNode(clearedTree),
      );
      return {
        ...previousState,
        wip: false,
        agentWorkingTree: processedTree,
        turnResult: {
          statusCode: event.code,
          detail: event.detail,
        },
        usage: mergeTurnUsage(previousState.usage, event.usage),
        statusMessageId: event.msgId ?? previousState.statusMessageId,
        assistantTimestamp: event.assistantTimestamp ?? previousState.assistantTimestamp,
        metadata: mergeTurnMetadata(previousState.metadata, event.metadata),
        statusCheckpointId: event.statusCheckpointId ?? previousState.statusCheckpointId,
      };
    }
    return previousState;
  }

  private reduceUserMessage(
    previousState: ChatTurnData,
    message: UserMessageBody,
    msgId: TurnBoundaryId,
    metadata?: ChatTurnData['metadata'],
    userCheckpointId?: string | null,
    userMessageTimestamp?: number,
  ): ChatTurnData {
    const thinkLevelFields = isPresetThinkLevel(message)
      ? {
          thinkLevel: message.thinkLevel,
          presetId: message.presetId,
          multiModelEnabled: message.multiModelEnabled,
        }
      : { thinkLevel: message.thinkLevel };

    return {
      ...previousState,
      userMessage: message,
      userMessageType: 'input',
      userMessageId: msgId,
      metadata,
      userMessageTimestamp,
      wip: true,
      userCheckpointId,
      agentModel: message.agentModel,
      planModel: message.planModel,
      reviewModel: message.reviewModel,
      agentMode: message.mode,
      ...thinkLevelFields,
    };
  }

  private reduceSteerMessage(
    previousState: ChatTurnData,
    event: Extract<AgentStreamEvent, { type: 'steer-message' }>,
  ): ChatTurnData {
    const steerMessage: AgentWorkingTreeData['messages'][number] = {
      id: `user-steer-${String(event.msgId)}`,
      type: 'userSteer',
      msgId: event.msgId,
      message: event.message,
      timestamp: event.userMessageTimestamp,
    };

    const existingIndex = previousState.agentWorkingTree.messages.findIndex(
      msg => msg.type === 'userSteer' && String(msg.msgId) === String(event.msgId),
    );
    const nextMessages =
      existingIndex === -1
        ? [...previousState.agentWorkingTree.messages, steerMessage]
        : previousState.agentWorkingTree.messages.map((msg, index) =>
            index === existingIndex ? steerMessage : msg,
          );

    return {
      ...previousState,
      agentWorkingTree: {
        ...previousState.agentWorkingTree,
        messages: nextMessages,
      },
    };
  }

  private reduceFromAgentUpstreamMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage,
  ): ChatTurnData {
    if (message.type === 'agent_created') {
      return {
        ...previousState,
        agentSessionId: message.session_id ?? null,
        userMessage:
          message.body?.model && previousState.userMessage
            ? { ...previousState.userMessage, resolvedModel: message.body.model }
            : previousState.userMessage,
      };
    }
    if (message.type === 'stream_text' || message.type === 'complete_text') {
      return this.reduceAgentUpstreamTextMessage(previousState, message);
    }
    if (message.type === 'llm_trace_context') {
      return this.reduceLlmTraceContext(previousState, message);
    }
    if (message.type === 'stream_reset') {
      return this.reduceAgentUpstreamStreamResetMessage(previousState, message);
    }
    if (message.type === 'tool_view') {
      return this.reduceAgentUpstreamToolViewMessage(previousState, message);
    }
    if (message.type === 'tool_use') {
      return this.reduceAgentUpstreamToolMessage(previousState, message);
    }

    if (message.type === 'tool_result') {
      return this.reduceAgentUpstreamToolMessage(previousState, message);
    }
    if (message.type === 'working_info') {
      return this.reduceAgentUpstreamWorkingInfoMessage(previousState, message);
    }
    if (message.type === 'next_action') {
      return this.reduceAgentUpstreamNextActionMessage(previousState, message);
    }
    if (
      message.type === 'agent_end' ||
      message.type === 'agent_error' ||
      message.type === 'agent_pending'
    ) {
      return this.reduceAgentUpstreamEndMessage(previousState, message);
    }
    return previousState;
  }

  private reduceLlmTraceContext(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'llm_trace_context'>,
  ): ChatTurnData {
    return {
      ...previousState,
      usage: {
        ...previousState.usage,
        input_tokens: previousState.usage?.input_tokens ?? 0,
        output_tokens: previousState.usage?.output_tokens ?? 0,
        cache_creation_input_tokens: previousState.usage?.cache_creation_input_tokens ?? 0,
        cache_read_input_tokens: previousState.usage?.cache_read_input_tokens ?? 0,
        turnConvIdSeed: message.body.turnConvIdSeed,
      },
    };
  }

  private reduceAgentUpstreamEndMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'agent_end' | 'agent_error' | 'agent_pending'>,
  ): ChatTurnData {
    if (message.type === 'agent_end') {
      return {
        ...previousState,
        wip: false,
        permissionPendings: undefined,
        turnResult: {
          statusCode: 'success',
        },
      };
    }
    if (message.type === 'agent_error') {
      return {
        ...previousState,
        wip: false,
        permissionPendings: undefined,
        turnResult: {
          statusCode: message.body.error_code || 'UNKNOWN_ERROR',
          detail: message.body.error_msg,
        },
      };
    }
    if (message.type === 'agent_pending') {
      const body = message.body as NonNullable<ChatTurnData['permissionPendings']>[string] | null;
      const pending = body?.permissionContext ? body : null;

      let permissionPendings = previousState.permissionPendings;
      if (pending?.toolCallId) {
        permissionPendings = {
          ...permissionPendings,
          [pending.toolCallId]: pending,
        };
      } else if (!pending) {
        permissionPendings = undefined;
      }

      return {
        ...previousState,
        wip: false,
        permissionPendings,
        agentWorkingTree: pending
          ? previousState.agentWorkingTree
          : this.updateUserPendingStatusInTree(
              previousState.agentWorkingTree,
              undefined,
              'pending',
            ),
      };
    }
    return previousState;
  }

  private reduceAgentUpstreamWorkingInfoMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'working_info'>,
  ): ChatTurnData {
    if (message.type !== 'working_info') return previousState;

    const { body } = message;

    if (body.type === 'compact_start' || body.type === 'compact_end') {
      const compactInfoIndices = previousState.agentWorkingTree.messages.reduce<
        { index: number; active: boolean }[]
      >(
        (items, msg, index) => {
          if (
            msg.type === 'workingInfo' &&
            (msg.info.type === 'compact_start' || msg.info.type === 'compact_end')
          ) {
            items.push({ index, active: msg.info.type === 'compact_start' });
          }
          return items;
        },
        [],
      );
      const activeCompactInfo = compactInfoIndices.find(item => item.active);
      const compactInfo = activeCompactInfo ?? compactInfoIndices.at(-1);

      if (!compactInfo) {
        if (body.type === 'compact_end' && body.text !== 'Compression cancelled.') return previousState;
        const id = `workingInfo-${message.timestamp}`;
        const newMessage: AgentWorkingTreeWorkingInfoMessage = {
          id,
          type: 'workingInfo',
          info: body,
          startTimestamp: body.type === 'compact_start' ? Date.now() : undefined,
        };

        return {
          ...previousState,
          agentWorkingTree: {
            ...previousState.agentWorkingTree,
            messages: [...previousState.agentWorkingTree.messages, newMessage],
          },
        };
      } else {
        const messages = previousState.agentWorkingTree.messages.flatMap((msg, index) => {
          if (
            msg.type === 'workingInfo' &&
            (msg.info.type === 'compact_start' || msg.info.type === 'compact_end')
          ) {
            if (index !== compactInfo.index) return [];
            if (body.type === 'compact_start' && msg.info.type === 'compact_start') return msg;
            return {
              ...msg,
              info: body,
              startTimestamp: body.type === 'compact_start' ? Date.now() : undefined,
            };
          }
          return msg;
        });
        return {
          ...previousState,
          agentWorkingTree: {
            ...previousState.agentWorkingTree,
            messages,
          },
        };
      }
    }

    const id = `workingInfo-${message.timestamp}`;
    const needsTimestamp = [
      'compact_start',
      'retry_by_err',
      'retry_by_network',
      'retrying',
    ].includes(body.type);
    const newMessage: AgentWorkingTreeWorkingInfoMessage = {
      id,
      type: 'workingInfo',
      info: body,
      startTimestamp: needsTimestamp ? Date.now() : undefined,
    };

    return {
      ...previousState,
      agentWorkingTree: {
        ...previousState.agentWorkingTree,
        messages: [...previousState.agentWorkingTree.messages, newMessage],
      },
    };
  }

  private reduceAgentUpstreamToolViewMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'tool_view'>,
  ): ChatTurnData {
    if (message.type !== 'tool_view') return previousState;

    const { id, finished, streaming_field, tool_body } = message.body;
    const text = finished
      ? tool_body.content || ''
      : (tool_body[streaming_field as 'content'] ?? '');
    const status: AgentWorkingTreeViewMessage['status'] = finished ? 'finished' : 'streaming';

    const clearedTree = this.clearWorkingInfoMessages(previousState.agentWorkingTree);
    const path = this.findTreePath(clearedTree, message.body.parent_tool_use_id);
    if (!path) return previousState;

    const newTree = this.updateTreeAtPath(clearedTree, path, tree =>
      this.upsertViewMessage(
        tree,
        id,
        'thinking',
        status,
        text,
        !finished,
        message.timestamp,
        message.body.parent_tool_use_id,
        message.body.subagent_index,
        undefined,
        undefined,
        message.body.subagent_stream_id,
      ),
    );

    return {
      ...previousState,
      agentWorkingTree: newTree,
    };
  }

  private reduceAgentUpstreamTextMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage,
  ): ChatTurnData {
    if (message.type !== 'stream_text' && message.type !== 'complete_text') return previousState;

    const isStreaming = message.type === 'stream_text';
    const status: AgentWorkingTreeViewMessage['status'] = isStreaming ? 'streaming' : 'finished';
    const parentToolUseId = message.body.parent_tool_use_id;

    const clearedTree = this.clearWorkingInfoMessages(previousState.agentWorkingTree);

    const dbMsgId = 'dbMsgId' in message.body ? (message.body as { dbMsgId?: number }).dbMsgId : undefined;

    let newTree: AgentWorkingTreeData;
    if (!parentToolUseId) {
      // Fast path: root-level text, skip findTreePath/updateTreeAtPath
      newTree = this.upsertViewMessage(
        clearedTree,
        message.body.id,
        'text',
        status,
        message.body.text,
        isStreaming,
        message.timestamp,
        parentToolUseId,
        message.body.subagent_index,
        dbMsgId,
        message.type === 'complete_text' ? message.body.phase : undefined,
        message.body.subagent_stream_id,
      );
    } else {
      const path = this.findTreePath(clearedTree, parentToolUseId);
      if (!path) {
        return previousState;
      }

      newTree = this.updateTreeAtPath(clearedTree, path, tree =>
        this.upsertViewMessage(
          tree,
          message.body.id,
          'text',
          status,
          message.body.text,
          isStreaming,
          message.timestamp,
          parentToolUseId,
          message.body.subagent_index,
          dbMsgId,
          message.type === 'complete_text' ? message.body.phase : undefined,
          message.body.subagent_stream_id,
        ),
      );
    }

    let nextState: ChatTurnData = {
      ...previousState,
      agentWorkingTree: newTree,
    };

    if (message.type === 'complete_text' && !parentToolUseId && message.body.usage) {
      nextState = {
        ...nextState,
        usage: {
          ...message.body.usage,
          turnConvIdSeed: nextState.usage?.turnConvIdSeed,
        },
      };
    }

    return nextState;
  }

  private reduceAgentUpstreamStreamResetMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'stream_reset'>,
  ): ChatTurnData {
    const parentToolUseId = message.body.parent_tool_use_id;
    const removeMatchingStream = (tree: AgentWorkingTreeData): AgentWorkingTreeData => {
      let changed = false;
      const messages = tree.messages.flatMap(item => {
        if (
          item.type === 'view' &&
          item.id === message.body.id &&
          item.subagentStreamId === message.body.subagent_stream_id
        ) {
          changed = true;
          return [];
        }
        if (
          item.type === 'toolCall' &&
          item.id === message.body.id &&
          item.subagentStreamId === message.body.subagent_stream_id
        ) {
          changed = true;
          return [];
        }
        return item;
      });
      if (!changed) {
        return tree;
      }
      return { ...tree, messages };
    };

    if (!parentToolUseId) {
      return {
        ...previousState,
        agentWorkingTree: removeMatchingStream(previousState.agentWorkingTree),
      };
    }

    const path = this.findTreePath(previousState.agentWorkingTree, parentToolUseId);
    if (!path) {
      return previousState;
    }
    return {
      ...previousState,
      agentWorkingTree: this.updateTreeAtPath(
        previousState.agentWorkingTree,
        path,
        removeMatchingStream,
      ),
    };
  }

  private reduceAgentUpstreamNextActionMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage<'next_action'>,
  ): ChatTurnData {
    if (message.type !== 'next_action') return previousState;

    const { body } = message;
    const existingActions = previousState.nextActions ?? [];
    return {
      ...previousState,
      nextActions: [...existingActions, body],
    };
  }

  private reduceAgentUpstreamToolMessage(
    previousState: ChatTurnData,
    message: AgentUpstreamMessage,
  ): ChatTurnData {
    if (message.type !== 'tool_use' && message.type !== 'tool_result') return previousState;

    const clearedTree = this.clearWorkingInfoMessages(previousState.agentWorkingTree);
    const path = this.findTreePath(clearedTree, message.body.parent_tool_use_id);
    if (!path) {
      return previousState;
    }

    const newTree = this.updateTreeAtPath(clearedTree, path, tree =>
      this.upsertToolCallMessage(
        tree,
        message as AgentUpstreamMessage<'tool_use' | 'tool_result'>,
        message.body.parent_tool_use_id,
        message.timestamp,
      ),
    );

    let nextState: ChatTurnData = {
      ...previousState,
      agentWorkingTree: newTree,
    };

    if (
      message.type === 'tool_use' &&
      message.body.finished &&
      TODO_TOOL_NAMES.has(message.body.name)
    ) {
      nextState = this.reduceTodosFromToolInput(
        nextState,
        message.body.parent_tool_use_id,
        message.body.tool_body,
      );
    }

    if (
      message.type === 'tool_result' &&
      message.body.name === 'activate_plan_mode' &&
      !message.body.is_error
    ) {
      nextState = {
        ...nextState,
        agentMode: 'plan',
      };
    }

    if (
      message.type === 'tool_result' &&
      message.body.name === 'exit_plan_mode' &&
      !message.body.is_error
    ) {
      nextState = {
        ...nextState,
        agentMode: 'normal',
      };
    }

    return nextState;
  }

  private upsertViewMessage(
    tree: AgentWorkingTreeData,
    id: string,
    textType: 'text' | 'thinking',
    status: 'streaming' | 'finished',
    text: string,
    appendText: boolean,
    timestamp?: string,
    parentToolUseId?: string | null,
    subagentIndex?: number,
    dbMsgId?: number,
    phase?: AgentWorkingTreeViewMessage['phase'],
    subagentStreamId?: string,
  ): AgentWorkingTreeData {
    const resolvedSubagentIndex =
      subagentIndex ?? this.findSubagentIndexByStream(tree, subagentStreamId);
    // Fast path: during streaming, the target is almost always the last message
    const messages = tree.messages;
    let existingIndex = -1;
    const lastMsg = messages[messages.length - 1];
    if (
      lastMsg &&
      lastMsg.type === 'view' &&
      lastMsg.id === id &&
      lastMsg.subagentStreamId === subagentStreamId
    ) {
      existingIndex = messages.length - 1;
    } else {
      existingIndex = messages.findIndex(
        (msg): msg is AgentWorkingTreeViewMessage =>
          msg.type === 'view' &&
          msg.id === id &&
          msg.subagentStreamId === subagentStreamId,
      );
    }

    if (existingIndex >= 0) {
      const existing = messages[existingIndex] as AgentWorkingTreeViewMessage;
      const newText = appendText ? `${existing.text}${text}` : (text ?? existing.text);
      const updatedMessage: AgentWorkingTreeViewMessage = {
        ...existing,
        subagentIndex: existing.subagentIndex ?? resolvedSubagentIndex,
        text: newText,
        status,
        endAt: status === 'finished' ? timestamp : existing.endAt,
        ...(phase ? { phase } : {}),
        ...(dbMsgId != null ? { dbMsgId } : {}),
      };
      const newMessages = [...messages];
      newMessages[existingIndex] = updatedMessage;
      return this.applySubagentIndexToStream(
        { ...tree, messages: newMessages },
        subagentStreamId,
        resolvedSubagentIndex,
      );
    }

    const newMessage: AgentWorkingTreeViewMessage = {
      id,
      type: 'view',
      parentToolUseId,
      subagentStreamId,
      subagentIndex: resolvedSubagentIndex,
      textType,
      ...(phase ? { phase } : {}),
      status,
      text,
      startAt: timestamp,
      endAt: status === 'finished' ? timestamp : undefined,
      ...(dbMsgId != null ? { dbMsgId } : {}),
    };
    return this.applySubagentIndexToStream(
      { ...tree, messages: [...messages, newMessage] },
      subagentStreamId,
      resolvedSubagentIndex,
    );
  }

  private findSubagentIndexByStream(
    tree: AgentWorkingTreeData,
    subagentStreamId: string | undefined,
  ): number | undefined {
    if (!subagentStreamId) return undefined;
    for (let index = tree.messages.length - 1; index >= 0; index--) {
      const message = tree.messages[index];
      if (
        (message.type === 'view' || message.type === 'toolCall') &&
        message.subagentStreamId === subagentStreamId &&
        message.subagentIndex !== undefined
      ) {
        return message.subagentIndex;
      }
    }
    return undefined;
  }

  private applySubagentIndexToStream(
    tree: AgentWorkingTreeData,
    subagentStreamId: string | undefined,
    subagentIndex: number | undefined,
  ): AgentWorkingTreeData {
    if (!subagentStreamId || subagentIndex === undefined) return tree;

    let changed = false;
    const messages = tree.messages.map(message => {
      if (
        (message.type === 'view' || message.type === 'toolCall') &&
        message.subagentStreamId === subagentStreamId &&
        message.subagentIndex === undefined
      ) {
        changed = true;
        return { ...message, subagentIndex };
      }
      return message;
    });
    return changed ? { ...tree, messages } : tree;
  }

  private upsertToolCallMessage(
    tree: AgentWorkingTreeData,
    toolMessage: AgentUpstreamMessage<'tool_use' | 'tool_result'>,
    parentToolUseId?: string | null,
    timestamp?: string,
  ): AgentWorkingTreeData {
    const resolvedSubagentIndex =
      toolMessage.body.subagent_index ??
      this.findSubagentIndexByStream(tree, toolMessage.body.subagent_stream_id);
    const existingIndex = tree.messages.findIndex(
      (msg): msg is AgentWorkingTreeToolCallMessage =>
        msg.type === 'toolCall' &&
        msg.id === toolMessage.body.id &&
        msg.subagentStreamId === toolMessage.body.subagent_stream_id,
    );

    if (toolMessage.type === 'tool_use') {
      if (existingIndex >= 0) {
        const existing = tree.messages[existingIndex] as AgentWorkingTreeToolCallMessage;
        const updatedMessage = this.applyToolUseStream(
          {
            ...existing,
            subagentIndex: existing.subagentIndex ?? resolvedSubagentIndex,
          },
          toolMessage,
          timestamp,
        );
        const newMessages = [...tree.messages];
        newMessages[existingIndex] = updatedMessage;
        return this.applySubagentIndexToStream(
          { ...tree, messages: newMessages },
          toolMessage.body.subagent_stream_id,
          resolvedSubagentIndex,
        );
      }

      const newMessage: AgentWorkingTreeToolCallMessage = {
        id: toolMessage.body.id,
        type: 'toolCall',
        parentToolUseId,
        subagentStreamId: toolMessage.body.subagent_stream_id,
        subagentIndex: resolvedSubagentIndex,
        toolName: toolMessage.body.name,
        displayName: toolMessage.body.display_name,
        toolInput: null,
        toolStatus: 'streaming',
      };
      const appliedMessage = this.applyToolUseStream(newMessage, toolMessage, timestamp);
      return this.applySubagentIndexToStream(
        { ...tree, messages: [...tree.messages, appliedMessage] },
        toolMessage.body.subagent_stream_id,
        resolvedSubagentIndex,
      );
    }

    if (toolMessage.type === 'tool_result' && existingIndex >= 0) {
      const existing = tree.messages[existingIndex] as AgentWorkingTreeToolCallMessage;
      const images = toolMessage.body.tool_body.images;
      const updatedMessage: AgentWorkingTreeToolCallMessage = {
        ...existing,
        subagentIndex: existing.subagentIndex ?? resolvedSubagentIndex,
        toolStatus: toolMessage.body.is_error ? 'error' : 'success',
        toolResult: toolMessage.body.tool_body.content,
        ...(images && images.length > 0 ? { toolResultImages: images } : {}),
        ...(timestamp != null ? { endAt: timestamp } : {}),
      };
      const newMessages = [...tree.messages];
      newMessages[existingIndex] = updatedMessage;
      return this.applySubagentIndexToStream(
        { ...tree, messages: newMessages },
        toolMessage.body.subagent_stream_id,
        resolvedSubagentIndex,
      );
    }

    return tree;
  }

  private applyToolUseStream(
    existing: AgentWorkingTreeToolCallMessage,
    upstreamMessage: AgentUpstreamMessage<'tool_use'>,
    timestamp?: string,
  ): AgentWorkingTreeToolCallMessage {
    const { started, finished, streaming_field, tool_body } = upstreamMessage.body;
    const displayName = upstreamMessage.body.display_name ?? existing.displayName;

    if (!started && !finished) {
      return {
        ...existing,
        displayName,
        toolInput: null,
        toolStatus: 'streaming',
      };
    }

    if (finished) {
      return {
        ...existing,
        displayName,
        toolInput: tool_body,
        toolStatus: 'calling',
        // Stamp the start time once, when arguments finish streaming and the
        // tool begins executing. Do not overwrite on later stream frames.
        ...(existing.startAt == null && timestamp != null ? { startAt: timestamp } : {}),
      };
    }

    if (streaming_field === '') {
      return {
        ...existing,
        displayName,
        toolInput: tool_body,
        toolStatus: 'streaming',
      };
    }

    const currentInput = (existing.toolInput ?? {}) as Record<string, unknown>;
    const nextInput = this.mergeStreamingFieldValue(
      currentInput,
      streaming_field,
      tool_body as Record<string, unknown>,
    );

    return {
      ...existing,
      displayName,
      toolInput: nextInput as AgentWorkingTreeToolCallMessage['toolInput'],
      toolStatus: 'streaming',
    };
  }

  private mergeStreamingFieldValue(
    previousValue: Record<string, unknown>,
    streamingField: string,
    toolBody: Record<string, unknown>,
  ): Record<string, unknown> {
    // Some providers repeat stable sibling fields (for example `file_path`)
    // while streaming a large field such as `content`. Preserve those fields
    // immediately so the UI can identify the active file before the full tool
    // input finishes streaming.
    const nextValue: Record<string, unknown> = {
      ...previousValue,
      ...toolBody,
    };

    if (streamingField in toolBody) {
      const delta = toolBody[streamingField];
      const prev = previousValue[streamingField];

      if (typeof prev === 'string' && typeof delta === 'string') {
        nextValue[streamingField] = `${prev}${delta}`;
      } else {
        nextValue[streamingField] = delta;
      }
    }

    return nextValue;
  }

  findTreePath(rootTree: AgentWorkingTreeData, parentToolUseId: string | null): TreePath | null {
    if (!parentToolUseId) return [];

    const findPath = (tree: AgentWorkingTreeData, path: TreePath): TreePath | null => {
      for (let i = 0; i < tree.messages.length; i++) {
        const msg = tree.messages[i];
        if (msg.type === 'toolCall') {
          if (msg.id === parentToolUseId) {
            return [...path, i];
          }
          if (msg.childTree) {
            const found = findPath(msg.childTree, [...path, i]);
            if (found) return found;
          }
        }
      }
      return null;
    };

    return findPath(rootTree, []);
  }

  private updateTreeAtPath(
    rootTree: AgentWorkingTreeData,
    path: TreePath,
    updater: (tree: AgentWorkingTreeData) => AgentWorkingTreeData,
  ): AgentWorkingTreeData {
    if (path.length === 0) {
      return updater(rootTree);
    }

    const [firstIndex, ...restPath] = path;
    const msg = rootTree.messages[firstIndex];

    if (msg?.type !== 'toolCall') {
      return rootTree;
    }

    const childTree = msg.childTree ?? this.getNewWorkingTree(msg.id);
    const updatedChildTree = this.updateTreeAtPath(childTree, restPath, updater);

    const newMessages = [...rootTree.messages];
    newMessages[firstIndex] = {
      ...msg,
      childTree: updatedChildTree,
    };

    return {
      ...rootTree,
      messages: newMessages,
    };
  }

  private reduceTodosFromToolInput(
    state: ChatTurnData,
    parentToolUseId: string | null,
    toolInput: unknown,
  ): ChatTurnData {
    if (!toolInput || typeof toolInput !== 'object') return state;

    const input = toolInput as { todos?: unknown[] };
    if (!Array.isArray(input.todos)) return state;

    const path = this.findTreePath(state.agentWorkingTree, parentToolUseId);
    if (!path) return state;

    const todos = input.todos.map((item): TodoItem => {
      const todo = item as { id?: string; content?: string; status?: string };
      return {
        content: todo.content || '',
        status: this.normalizeTodoStatus(todo.status),
      };
    });

    const newTree = this.updateTreeAtPath(state.agentWorkingTree, path, tree => ({
      ...tree,
      todos,
    }));

    return {
      ...state,
      agentWorkingTree: newTree,
    };
  }

  private normalizeTodoStatus(status: string | undefined): TodoItem['status'] {
    if (status === 'pending' || status === 'in_progress' || status === 'completed') {
      return status;
    }
    return 'pending';
  }

  private reduceUserControl(
    previousState: ChatTurnData,
    event: Extract<AgentStreamEvent, { type: 'user-control' }>,
  ): ChatTurnData {
    const { message, messageId, checkpointId, userMessageTimestamp } = event;
    const thinkLevelFields = isPresetThinkLevel(message)
      ? {
          thinkLevel: message.thinkLevel,
          presetId: message.presetId,
          multiModelEnabled: message.multiModelEnabled,
        }
      : { thinkLevel: message.thinkLevel };

    const codeReviewMessage =
      message.action === 'submit_code_review'
        ? (message as UserControlBody<'submit_code_review'>)
        : null;
    const displayUserMessage: UserMessageBody | null =
      codeReviewMessage?.input.content.trim()
        ? {
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: codeReviewMessage.input.content }],
              },
            ],
            mode: message.mode,
            agentModel: message.agentModel,
            planModel: message.planModel,
            reviewModel: message.reviewModel,
            ...thinkLevelFields,
          }
        : null;

    return {
      ...previousState,
      userMessage: displayUserMessage,
      userMessageType: 'control',
      controlAction: message.action,
      userMessageId: messageId ?? previousState.userMessageId,
      userMessageTimestamp,
      wip: true,
      userCheckpointId: checkpointId ?? previousState.userCheckpointId,
      agentModel: message.agentModel,
      planModel: message.planModel,
      reviewModel: message.reviewModel,
      agentMode: message.mode,
      ...thinkLevelFields,
    };
  }

  applyUserControlToTurn(
    previousState: ChatTurnData,
    event: Extract<AgentStreamEvent, { type: 'user-control' }>,
  ): ChatTurnData {
    const { message, checkpointId, messageId } = event;
    const { toolUseId, action } = message;

    const isMcpAuthSkipped =
      action === 'submit_mcp_auth' &&
      typeof message.input === 'object' &&
      message.input !== null &&
      'status' in message.input &&
      message.input.status === 'skipped';
    const userPendingStatus = action === 'skip_clarify' || isMcpAuthSkipped ? 'skip' : 'done';
    const userResponse = message.input;

    const updatedTree = this.updateToolCallUserStatus(
      previousState.agentWorkingTree,
      toolUseId,
      userPendingStatus,
      userResponse,
    );

    let controlCheckpoints = previousState.controlCheckpoints;
    if (checkpointId && messageId) {
      controlCheckpoints = {
        ...controlCheckpoints,
        [toolUseId]: {
          checkpointId,
          messageId,
        },
      };
    }

    const thinkLevelFields = isPresetThinkLevel(message)
      ? {
          thinkLevel: message.thinkLevel,
          presetId: message.presetId,
          multiModelEnabled: message.multiModelEnabled,
        }
      : { thinkLevel: message.thinkLevel };

    return {
      ...previousState,
      agentWorkingTree: updatedTree,
      ...thinkLevelFields,
      agentModel: message.agentModel,
      planModel: message.planModel,
      reviewModel: message.reviewModel,
      agentMode: message.mode,
      controlCheckpoints,
    };
  }

  private updateToolCallUserStatus(
    tree: AgentWorkingTreeData,
    toolUseId: string,
    userPendingStatus: 'pending' | 'done' | 'skip',
    userResponse: unknown,
  ): AgentWorkingTreeData {
    const newMessages = tree.messages.map(msg => {
      if (msg.type === 'toolCall') {
        if (msg.id === toolUseId) {
          const updated: AgentWorkingTreeToolCallMessage = {
            ...msg,
            userPendingStatus,
          };
          if (userResponse !== undefined) {
            updated.userResponse = userResponse as typeof updated.userResponse;
          }
          return updated;
        }
        // Recursively search in childTree
        if (msg.childTree) {
          const updatedChildTree = this.updateToolCallUserStatus(
            msg.childTree,
            toolUseId,
            userPendingStatus,
            userResponse,
          );
          if (updatedChildTree !== msg.childTree) {
            return {
              ...msg,
              childTree: updatedChildTree,
            };
          }
        }
      }
      return msg;
    });

    if (newMessages.every((m, i) => m === tree.messages[i])) {
      return tree;
    }

    return {
      ...tree,
      messages: newMessages,
    };
  }

  private treeContainsToolCall(tree: AgentWorkingTreeData, toolCallId: string): boolean {
    return tree.messages.some(message => {
      if (message.type !== 'toolCall') return false;
      if (message.id === toolCallId) return true;
      return message.childTree
        ? this.treeContainsToolCall(message.childTree, toolCallId)
        : false;
    });
  }

  /**
   * 将交互式工具的 pending 状态标记为 skip
   * 在新一轮消息开始前调用，用于标记上一轮遗留的 pending 状态
   */
  markPendingInteractiveToolsAsSkip(state: ChatTurnData): ChatTurnData {
    return {
      ...state,
      agentWorkingTree: this.markPendingInteractiveToolsAsSkipInTree(state.agentWorkingTree),
    };
  }

  private markPendingInteractiveToolsAsSkipInTree(
    tree: AgentWorkingTreeData,
  ): AgentWorkingTreeData {
    return this.updateUserPendingStatusInTree(tree, 'pending', 'skip');
  }

  /**
   * Recursively update userPendingStatus in tree.
   * @param fromStatus - The status to match. 'all' matches all statuses; undefined matches only undefined status.
   * @param toStatus - The status to set.
   */
  private updateUserPendingStatusInTree(
    tree: AgentWorkingTreeData,
    fromStatus: UserPendingStatus | 'all' | undefined,
    toStatus: UserPendingStatus,
  ): AgentWorkingTreeData {
    const newMessages = tree.messages.map(msg => {
      if (msg.type === 'toolCall' && this.isInteractiveTool(msg.toolName)) {
        const needsStatusUpdate =
          fromStatus === 'all' ? true : msg.userPendingStatus === fromStatus;
        const updatedChildTree = msg.childTree
          ? this.updateUserPendingStatusInTree(msg.childTree, fromStatus, toStatus)
          : undefined;
        const childTreeChanged = updatedChildTree !== msg.childTree;

        if (needsStatusUpdate || childTreeChanged) {
          return {
            ...msg,
            userPendingStatus: needsStatusUpdate ? toStatus : msg.userPendingStatus,
            childTree: updatedChildTree,
          } as AgentWorkingTreeToolCallMessage;
        }
      }
      return msg;
    });

    if (newMessages.every((m, i) => m === tree.messages[i])) {
      return tree;
    }

    return {
      ...tree,
      messages: newMessages,
    };
  }

  private isInteractiveTool(toolName: ToolUseName): boolean {
    // 单一数据源：交互工具判定统一走 `isInteractiveToolName`，
    // 避免折叠逻辑 / deferred-trace / 状态机各维护一份不一致的白名单。
    return isInteractiveToolName(toolName);
  }

  /**
   * 处理未完成的节点
   */
  private clearWorkingInfoMessages(
    tree: AgentWorkingTreeData,
    options?: { preserveCompactCancellation?: boolean },
  ): AgentWorkingTreeData {
    let changed = false;
    const nextMessages = tree.messages.flatMap(msg => {
      if (msg.type !== 'workingInfo') return msg;
      if (options?.preserveCompactCancellation === true) {
        if (this.isCompactCancellationWorkingInfo(msg)) return msg;
        if (msg.info.type === 'compact_start') {
          // Compaction was still running when the turn stopped. The channel may
          // close before the agent's cancellation event arrives, so synthesize
          // the terminal cancellation locally instead of dropping the message.
          changed = true;
          const cancelled: AgentWorkingTreeWorkingInfoMessage = {
            ...msg,
            info: { type: 'compact_end', text: 'Compression cancelled.' },
            startTimestamp: undefined,
          };
          return cancelled;
        }
      }
      changed = true;
      return [];
    });
    if (!changed) {
      return tree;
    }
    return {
      ...tree,
      messages: nextMessages,
    };
  }

  private isCompactCancellationWorkingInfo(message: AgentWorkingTreeWorkingInfoMessage): boolean {
    return message.info.type === 'compact_end' && message.info.text === 'Compression cancelled.';
  }

  private markIncompeleteNode(tree: AgentWorkingTreeData): AgentWorkingTreeData {
    const newMessages = tree.messages
      .filter(msg => {
        // Tool calls that never left the streaming (argument-streaming) phase
        // never executed; drop them to keep the prior turn boundary clean.
        if (msg.type === 'toolCall' && msg.toolStatus === 'streaming') {
          return false;
        }
        return true;
      })
      .map(msg => {
        // Streaming text/thinking view nodes must be kept in-place so that the
        // original interleaved order with surrounding tool calls is preserved
        // when the user aborts mid-turn. We just collapse the streaming status
        // to `finished` since no further chunks will arrive.
        if (msg.type === 'view' && msg.status === 'streaming') {
          return { ...msg, status: 'finished' } as AgentWorkingTreeViewMessage;
        }
        if (msg.type === 'toolCall') {
          const needsStatusUpdate = msg.toolStatus === 'calling';
          const updatedChildTree = msg.childTree
            ? this.markIncompeleteNode(msg.childTree)
            : undefined;
          const childTreeChanged = updatedChildTree !== msg.childTree;

          if (needsStatusUpdate || childTreeChanged) {
            return {
              ...msg,
              toolStatus: needsStatusUpdate ? 'error' : msg.toolStatus,
              childTree: updatedChildTree,
            } as AgentWorkingTreeToolCallMessage;
          }
        }
        return msg;
      });

    if (
      newMessages.length === tree.messages.length &&
      newMessages.every((m, i) => m === tree.messages[i])
    ) {
      return tree;
    }

    return {
      ...tree,
      messages: newMessages,
    };
  }
}
