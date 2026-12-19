import debug from 'debug';
import { nanoid } from 'nanoid';
import {
  AgentControlMessageBody,
  AgentMessageBody,
  AgentUpstreamMessage,
  UserControlBody,
} from '../types/index.js';
import { messageSerializer } from './MessageSerializer.js';
import { isPresetThinkLevel } from './thinkLevelGuards.js';

const log = debug('verdent:AgentMessageAdapter');

function getPersistedSubagentIndex(
  message: AgentMessageBody,
  contentId?: string,
): number | undefined {
  if (
    (message.type !== 'assistant' && message.type !== 'user') ||
    !message.subagent_stream_id
  ) {
    return undefined;
  }
  if (message.subagent_index !== undefined) return message.subagent_index;
  if (!contentId?.startsWith(`${message.subagent_stream_id}:`)) return undefined;

  const indexMatch = contentId.match(/:subagent-(\d+)$/);
  return indexMatch ? Number(indexMatch[1]) : 0;
}

class AgentMessageAdapter {
  constructor() {}

  controlBodyToTraceUserQuery(controlBody: UserControlBody): string {
    if (controlBody.action === 'submit_clarify') {
      const body = controlBody as UserControlBody<'submit_clarify'>;
      return body.input.result
        .flatMap(item =>
          item.answerList.map(answer =>
            answer.type === 'select'
              ? answer.text
              : messageSerializer.userMessageBlocksToText(answer.content),
          ),
        )
        .join('\n');
    }

    if (controlBody.action === 'skip_clarify') {
      return '';
    }

    if (controlBody.action === 'submit_plan' || controlBody.action === 'submit_code_review') {
      const body = controlBody as UserControlBody<'submit_plan'> | UserControlBody<'submit_code_review'>;
      return body.input.content ?? '';
    }

    if (
      controlBody.action === 'submit_user_confirmation'
      || controlBody.action === 'skip_user_confirmation'
    ) {
      const body =
        controlBody as UserControlBody<'submit_user_confirmation'>
          | UserControlBody<'skip_user_confirmation'>;
      return body.input.option_id ?? body.input.confirm_type ?? '';
    }

    if (controlBody.action === 'permission_response') {
      const body = controlBody as UserControlBody<'permission_response'>;
      return body.input.decision;
    }

    if (controlBody.action === 'submit_mcp_auth') {
      const body = controlBody as UserControlBody<'submit_mcp_auth'>;
      return body.input.status;
    }

    return '';
  }

  upstreamToPersisted(
    message: AgentUpstreamMessage,
    streamStartTimestamp: string | undefined,
  ): AgentMessageBody | null {
    if (message.type === 'agent_created') {
      return {
        type: 'system',
        subtype: 'init',
        timestamp: message.timestamp,
        session_id: message.session_id!,
      };
    }
    if (message.type === 'agent_pending') {
      return null;
    }
    if (message.type === 'complete_text') {
      return {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [
            {
              type: 'text',
              text: message.body.text,
              ...(message.body.phase ? { phase: message.body.phase } : {}),
              ...(message.body.id ? { id: message.body.id } : {}),
            },
          ],
          usage: message.body.usage,
        },
        parent_tool_use_id: message.body.parent_tool_use_id,
        subagent_stream_id: message.body.subagent_stream_id,
        subagent_index: message.body.subagent_index,
        timestamp: message.timestamp,
      };
    }
    if (message.type === 'tool_use' && message.body.finished) {
      return {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [
            {
              type: 'tool_use',
              id: message.body.id,
              name: message.body.name,
              input: message.body.tool_body,
              display_name: message.body.display_name,
            },
          ],
        },
        parent_tool_use_id: message.body.parent_tool_use_id,
        subagent_stream_id: message.body.subagent_stream_id,
        subagent_index: message.body.subagent_index,
        timestamp: message.timestamp,
      };
    }
    if (message.type === 'tool_result') {
      return {
        type: 'user',
        message: {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: message.body.id,
              content: message.body.tool_body.content,
              is_error: message.body.is_error,
              tool_name: message.body.name,
            },
          ],
        },
        parent_tool_use_id: message.body.parent_tool_use_id,
        subagent_stream_id: message.body.subagent_stream_id,
        subagent_index: message.body.subagent_index,
        timestamp: message.timestamp,
      };
    }
    if (message.type === 'tool_view' && message.body.name === 'thinking' && message.body.finished) {
      return {
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [
            {
              type: 'thinking',
              text: message.body.tool_body.content,
              startTimestamp: streamStartTimestamp,
            },
          ],
        },
        parent_tool_use_id: message.body.parent_tool_use_id,
        subagent_stream_id: message.body.subagent_stream_id,
        subagent_index: message.body.subagent_index,
        timestamp: message.timestamp,
      };
    }
    if (message.type === 'next_action') {
      return {
        type: 'next_action',
        body: message.body,
        timestamp: message.timestamp,
      };
    }
    return null;
  }

  persistedToUptream(message: AgentMessageBody, groupId: string, msgId?: number): AgentUpstreamMessage[] {
    const baseFields = {
      group_id: groupId,
      timestamp: message.timestamp || '',
    };
    if (message.type === 'system' && message.subtype === 'init') {
      return [
        {
          ...baseFields,
          type: 'agent_created',
          session_id: message.session_id,
          body: null,
        } as AgentUpstreamMessage,
      ];
    }

    if ((message.type === 'assistant' || message.type === 'user') && message.message?.content) {
      const contents = message.message.content;
      if (typeof contents === 'string') {
        return [
          {
            ...baseFields,
            type: 'complete_text',
            body: {
              id: msgId != null ? `agent-${msgId}` : `text_${nanoid()}`,
              parent_tool_use_id: message.parent_tool_use_id,
              subagent_stream_id: message.subagent_stream_id,
              subagent_index: getPersistedSubagentIndex(message),
              text: contents,
              usage: message.type === 'assistant' ? message.message.usage : undefined,
              ...(msgId != null ? { dbMsgId: msgId } : {}),
            },
          },
        ];
      }

      const results: AgentUpstreamMessage[] = [];
      let textIndex = 0;
      let thinkingIndex = 0;
      for (const content of contents) {
        if (content.type === 'text') {
          // Prefer the upstream content-block id captured at write time so the
          // streaming view and the rebuilt-from-db view share a single id.
          // Fall back to a stable `agent-${msgId}` form for legacy rows that
          // were persisted before the id field existed; finally fall back to
          // a fresh nanoid for the rare `msgId == null` callsite.
          const stableId =
            content.id ??
            (msgId != null ? `agent-${msgId}-${textIndex}` : `text_${nanoid()}`);
          textIndex++;
          results.push({
            ...baseFields,
            type: 'complete_text',
            body: {
              id: stableId,
              parent_tool_use_id: message.parent_tool_use_id,
              subagent_stream_id: message.subagent_stream_id,
              subagent_index: getPersistedSubagentIndex(message, stableId),
              text: content.text,
              phase: content.phase,
              usage: message.type === 'assistant' ? message.message.usage : undefined,
              ...(msgId != null ? { dbMsgId: msgId } : {}),
            },
          });
        } else if (content.type === 'tool_use') {
          results.push({
            ...baseFields,
            type: 'tool_use',
            body: {
              id: content.id,
              name: content.name,
              started: true,
              finished: true,
              parent_tool_use_id: message.parent_tool_use_id,
              subagent_stream_id: message.subagent_stream_id,
              subagent_index: getPersistedSubagentIndex(message),
              streaming_field: '',
              tool_body: content.input,
              display_name: content.display_name,
            },
          });
        } else if (content.type === 'tool_result') {
          results.push({
            ...baseFields,
            type: 'tool_result',
            body: {
              id: content.tool_use_id,
              is_error: content.is_error || false,
              name: content.tool_name,
              parent_tool_use_id: message.parent_tool_use_id,
              subagent_stream_id: message.subagent_stream_id,
              subagent_index: getPersistedSubagentIndex(message),
              tool_body: {
                content: content.content || '',
              },
            },
          });
        } else if (content.type === 'thinking') {
          const thinkingId =
            msgId != null ? `thinking-${msgId}-${thinkingIndex}` : `thinking_${nanoid()}`;
          thinkingIndex++;
          if (content.startTimestamp) {
            results.push({
              ...baseFields,
              timestamp: content.startTimestamp,
              type: 'tool_view',
              body: {
                id: thinkingId,
                name: 'thinking',
                started: true,
                finished: false,
                parent_tool_use_id: message.parent_tool_use_id,
                subagent_stream_id: message.subagent_stream_id,
                subagent_index: getPersistedSubagentIndex(message),
                streaming_field: 'content',
                tool_body: {
                  content: content.text,
                },
              },
            });
          }
          results.push({
            ...baseFields,
            type: 'tool_view',
            body: {
              id: thinkingId,
              name: 'thinking',
              started: true,
              finished: true,
              parent_tool_use_id: message.parent_tool_use_id,
              subagent_stream_id: message.subagent_stream_id,
              subagent_index: getPersistedSubagentIndex(message),
              streaming_field: '',
              tool_body: {
                content: content.text,
              },
            },
          });
        }
      }
      return results;
    }

    if (message.type === 'next_action') {
      return [
        {
          ...baseFields,
          type: 'next_action',
          body: message.body,
        } as AgentUpstreamMessage,
      ];
    }

    return [];
  }

  controlBodyToDownstream(controlBody: UserControlBody): AgentControlMessageBody {
    const { action, mode, agentModel, planModel, reviewModel } = controlBody;
    log(
      'controlBodyToDownstream called action=%s toolUseId=%s mode=%s',
      action,
      controlBody.toolUseId,
      mode ?? 'normal',
    );

    const thinkLevelFields = isPresetThinkLevel(controlBody)
      ? {
          thinkLevel: controlBody.thinkLevel,
          presetId: controlBody.presetId,
          multiModelEnabled: controlBody.multiModelEnabled,
        }
      : { thinkLevel: controlBody.thinkLevel };

    const basePrompt: AgentControlMessageBody['prompt'] = {
      ...thinkLevelFields,
      mode,
      agentModel,
      planModel,
      reviewModel,
      ...(controlBody.initiatedByManager !== undefined
        ? { initiatedByManager: controlBody.initiatedByManager }
        : {}),
    };
    if (controlBody.action === 'submit_clarify') {
      const body = controlBody as UserControlBody<'submit_clarify'>;
      const customResult = body.input.result.filter(item => item.custom)[0];
      const normalResults = body.input.result.filter(item => !item.custom);

      return {
        action,
        prompt: {
          ...basePrompt,
          clarify_input: {
            result: normalResults.map(item => ({
              question: item.question,
              answer_list: item.answerList.map(answer => ({
                text:
                  answer.type === 'select'
                    ? answer.text
                    : messageSerializer.userMessageBlocksToText(answer.content),
              })),
            })),
            other: customResult
              ? {
                  text: messageSerializer.userMessageBlocksToText(
                    customResult.answerList[0]?.type === 'custom'
                      ? customResult.answerList[0].content
                      : [],
                  ),
                }
              : undefined,
          },
        },
      };
    }

    if (action === 'submit_plan' || action === 'submit_code_review') {
      const body = controlBody as UserControlBody<'submit_plan'>;
      return {
        action,
        prompt: {
          ...basePrompt,
          rawText: body.input.content,
        },
      };
    }

    if (action === 'submit_user_confirmation' || action === 'skip_user_confirmation') {
      const body = controlBody as UserControlBody<'submit_user_confirmation'>;
      return {
        action,
        prompt: {
          ...basePrompt,
          confirm_type: body.input.confirm_type,
          option_id: body.input.option_id,
        },
      };
    }

    if (action === 'permission_response') {
      const body = controlBody as UserControlBody<'permission_response'>;
      return {
        action,
        prompt: {
          ...basePrompt,
          rawText: body.input.decision,
          suggestedRule: body.input.suggestedRule,
          toolName: body.input.toolName,
          interruptId: body.input.interruptId,
        },
      };
    }

    if (controlBody.action === 'submit_mcp_auth') {
      const body = controlBody as UserControlBody<'submit_mcp_auth'>;
      log(
        'controlBodyToDownstream matched submit_mcp_auth server=%s status=%s',
        body.input.server_name,
        body.input.status,
      );
      return {
        action,
        prompt: {
          ...basePrompt,
          mcp_auth_input: {
            server_name: body.input.server_name,
            status: body.input.status,
          },
        },
      };
    }

    const result = {
      action,
      prompt: basePrompt,
    };
    log(
      'controlBodyToDownstream fallback action=%s hasMcpAuth=%s',
      action,
      'mcp_auth_input' in result.prompt,
    );
    return result;
  }
}

export const agentMessageAdapter = new AgentMessageAdapter();
