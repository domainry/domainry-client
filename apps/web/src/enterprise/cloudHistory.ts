import type { ConversationSession, WorkspaceEvent } from '@praxis/protocol';
import { ChatTurnStateMachine } from '../../../../enterprise-deck/packages/shared/dist/functions/index.js';
import type { Session } from './history.js';

const machine = new ChatTurnStateMachine();
const active = new Set(['queued', 'running', 'awaiting_input']);

export function cloudSummary(workspaceId: string, row: ConversationSession): Session {
  const run = row.lastRun;
  if (row.workspaceId !== workspaceId || !row.sessionId ||
      (run && (run.workspaceId !== workspaceId || run.sessionId !== row.sessionId))) {
    throw Error('云端会话不属于当前工作区');
  }
  const running = run && active.has(run.status);
  return {
    id: row.sessionId, name: row.title, seq: 0, turns: [],
    status: running ? 'running' : 'completed', runKey: running ? run.runId : undefined,
    createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt),
  };
}

type Block = {
  type: string;
  text?: string;
  id?: string;
  _meta?: { 'goose.acp.kind'?: string };
  toolResult?: { status?: string; value?: { isError?: boolean; structuredContent?: { reason?: string } } };
};

function toolFor(kind?: string) {
  switch (kind) {
    case 'execute': return { name: 'bash', label: '运行命令', input: { command: '' } } as const;
    case 'edit': return { name: 'apply_patch', label: '文件变更', input: { input: '' } } as const;
    case 'search': return { name: 'web_search', label: '网络搜索', input: { search_term: '' } } as const;
    case 'permissions': return { name: 'mcp_Codex_permissions', label: '申请额外权限', input: {} } as const;
    case 'other': return { name: 'mcp_Codex_tool', label: 'MCP 工具', input: {} } as const;
    default: return undefined;
  }
}

// The workspace log interleaves sessions. Only project user-visible messages
// for this run, never tool arguments, internal reasoning or authorization data.
export function cloudTurns(workspaceId: string, id: string, events: readonly WorkspaceEvent[]) {
  const turns: Session['turns'] = [];
  const seen = new Set<string>();
  const tools = new Map<string, NonNullable<ReturnType<typeof toolFor>>>();
  let run: string | undefined;
  let chunks: string[] = [];
  let first: WorkspaceEvent | undefined;
  function flush() {
    if (!first || !run) return;
    turns[turns.length - 1] = machine.reduce(turns.at(-1)!, {
      type: 'agent-stream',
      message: {
        type: 'complete_text', group_id: run, timestamp: new Date(first.occurredAt).toISOString(),
        body: { id: first.eventId, parent_tool_use_id: null, text: chunks.join('') },
      },
    });
    first = undefined;
    chunks = [];
  }
  for (const event of events) {
    if (event.workspaceId !== workspaceId || event.sessionId !== id)
      throw Error('云端消息不属于当前会话');
    const { data, sequence, occurredAt } = event;
    if (data.event === 'run_status_changed') {
      const last = turns.at(-1);
      if (!last || run !== data.payload.runId || active.has(data.payload.current)) continue;
      if (data.payload.current === 'failed') {
        first ??= event;
        chunks.push((chunks.length ? '\n\n' : '') + (data.payload.error?.code === 'native_codex_failed'
          ? 'Codex 未完成任务，请检查云端登录和工作区权限。' : '云端任务执行失败。'));
      }
      flush();
      turns[turns.length - 1] = machine.reduce(turns.at(-1)!, {
        type: 'agent-status', code: data.payload.current === 'completed' ? 'success' : 'stop',
        msgId: sequence, assistantTimestamp: occurredAt, statusCheckpointId: null,
      });
      run = undefined;
      continue;
    }
    if (data.event !== 'agent_session_update') continue;
    const { runId, update } = data.payload;
    const body = update.body as { id?: string; role?: string; metadata?: { userVisible?: boolean }; content?: Block[] };
    if (!body || body.metadata?.userVisible === false || !Array.isArray(body.content)) continue;
    if (seen.has(event.eventId)) continue;
    seen.add(event.eventId);
    const block = body.content[0];
    if (run === runId && body.role === 'assistant' && body.content.length === 1 &&
        update.mediaType === 'application/vnd.praxis.goose.message+json' &&
        typeof block?.id === 'string' && /^[0-9a-f-]{36}$/i.test(block.id) &&
        (block.type === 'toolRequest' || block.type === 'toolResponse')) {
      const tool = block.type === 'toolRequest' ? toolFor(block._meta?.['goose.acp.kind']) : tools.get(block.id);
      if (!tool || (block.type === 'toolRequest' && tools.has(block.id))) continue;
      flush();
      const base = { group_id: run, timestamp: new Date(occurredAt).toISOString() };
      const common = { id: block.id, name: tool.name, parent_tool_use_id: null };
      const failed = block.toolResult?.status !== 'success' || block.toolResult.value?.isError !== false;
      const denied = failed && block.toolResult?.value?.structuredContent?.reason === 'workspace_permission_denied';
      const starting = block.type === 'toolRequest';
      if (starting) tools.set(block.id, tool);
      else tools.delete(block.id);
      turns[turns.length - 1] = machine.reduce(turns.at(-1)!, {
        type: 'agent-stream',
        message: starting ? {
          ...base, type: 'tool_use',
          body: { ...common, started: true, finished: true, streaming_field: '',
            display_name: tool.label, tool_body: { ...tool.input, redacted: true } },
        } : {
          ...base, type: 'tool_result',
          body: { ...common, is_error: failed, tool_body: { content: denied ? '云端工作区已拒绝额外权限' : failed ? '执行未成功' : '执行完成' } },
        },
      });
      continue;
    }
    const text = body.content.filter(b => b?.type === 'text' && typeof b.text === 'string')
      .map(b => b.text).join('\n');
    if (!text) continue;
    if (body.role === 'user') {
      flush();
      if (run === runId && turns.length) {
        const turn = turns.at(-1)!;
        turns[turns.length - 1] = machine.reduce(turn, {
          type: 'steer-message', msgId: sequence, targetTurnUserMessageId: turn.userMessageId!,
          userMessageTimestamp: occurredAt,
          message: { thinkLevel: 0, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
        });
        continue;
      }
      tools.clear();
      run = runId;
      turns.push(machine.reduce(machine.getInitialState(String(sequence)), {
        type: 'user-message', msgId: sequence, userMessageTimestamp: occurredAt,
        message: { thinkLevel: 0, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
      }));
    } else if (run === runId && body.role === 'assistant' && turns.length) {
      first ??= event;
      chunks.push(text);
    }
  }
  flush();
  return turns;
}
