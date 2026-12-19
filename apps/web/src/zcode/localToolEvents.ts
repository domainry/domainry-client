export type LocalToolEvent = { id: string; name: string } & (
  | { type: 'start'; input: Record<string, unknown> }
  | { type: 'result'; content: string; failed: boolean }
);
export type LocalTextEvent = { id: string; text: string; complete: boolean };

// Flush at the polling boundary, before tool cards, or when a different message starts.
export function consumeBatch(
  lines: string[],
  tools: Map<string, string>,
  publish: (text: string) => void,
  emitTool?: (event: LocalToolEvent) => void,
  emitText?: (event: LocalTextEvent) => void,
) {
  let pending: LocalTextEvent | undefined;
  const flush = () => {
    if (pending) emitText?.(pending);
    pending = undefined;
  };
  const collect = (event: LocalTextEvent) => {
    if (pending && pending.id !== event.id) flush();
    if (event.complete) {
      // The CLI sends the authoritative full text in item.completed.
      pending = undefined;
      emitText?.(event);
    } else if (pending) pending.text += event.text;
    else pending = event;
  };
  const tool = (event: LocalToolEvent) => {
    flush();
    emitTool?.(event);
  };
  for (const line of lines) {
    const text = output(line, tools, emitTool && tool, emitText && collect);
    if (text) {
      flush();
      publish(text);
    }
  }
  flush();
}

export function output(
  line: string,
  tools: Map<string, string>,
  emitTool?: (e: LocalToolEvent) => void,
  emitText?: (e: LocalTextEvent) => void,
): string {
  try {
    const event = JSON.parse(line);
    if (event.type === 'result') return event.result || '';
    const item = event.item;
    if (
      emitText && item?.type === 'agent_message' && typeof item.id === 'string' && item.id &&
      typeof item.text === 'string' && (event.type === 'item.delta' || event.type === 'item.completed')
    ) {
      emitText({ id: item.id, text: item.text, complete: event.type === 'item.completed' });
      return '';
    }
    if (emitTool && item?.id && ['item.started', 'item.updated', 'item.completed'].includes(event.type)) {
      const { id, status } = item;
      let name: string;
      let input: Record<string, unknown>;
      let content: string;
      let failed = status === 'failed' || status === 'declined' || !!item.error;
      switch (item.type) {
        case 'command_execution':
          name = 'bash';
          input = { command: item.command };
          content = item.aggregated_output ?? '';
          failed ||= item.exit_code != null && item.exit_code !== 0;
          break;
        case 'file_change':
          name = 'apply_patch';
          content = (item.changes ?? [])
            .map((v: { kind: string; path: string; diff?: string }) => {
              const op = ['add', 'create'].includes(v.kind)
                ? 'Add'
                : ['delete', 'remove'].includes(v.kind)
                  ? 'Delete'
                  : 'Update';
              return '*** ' + op + ' File: ' + v.path + '\n' + (v.diff ?? '');
            })
            .join('\n');
          input = { input: content };
          break;
        case 'mcp_tool_call':
          failed ||= item.result?.isError === true;
          name = 'mcp_' + item.server + '_' + item.tool;
          input = item.arguments ?? {};
          content = item.error?.message ?? JSON.stringify(item.result ?? '');
          break;
        case 'web_search':
          name = 'web_search';
          input = { search_term: item.query, objective: JSON.stringify(item.action ?? {}) };
          content = item.query ?? '';
          break;
        default:
          return event.type === 'item.completed' && item.type === 'agent_message' ? item.text : '';
      }
      if (!tools.has(id)) {
        tools.set(id, name);
        emitTool({ id, name, type: 'start', input });
      }
      if (event.type === 'item.completed') emitTool({ id, name, type: 'result', content, failed });
      return '';
    }
    if (emitTool && Array.isArray(event.message?.content)) {
      for (const block of event.message.content) {
        if (block.type === 'tool_use' && event.type === 'assistant') {
          const name = block.name === 'Read' ? 'read_file' : block.name === 'Bash' ? 'bash' : block.name;
          tools.set(block.id, name);
          emitTool({ type: 'start', id: block.id, name, input: block.input });
        } else if (block.type === 'tool_result' && event.type === 'user') {
          const id = block.tool_use_id;
          const content =
            typeof block.content === 'string'
              ? block.content
              : (block.content ?? []).map((v: { text?: string }) => v.text).join('\n');
          emitTool({ type: 'result', id, name: tools.get(id) ?? 'tool', content, failed: !!block.is_error });
        }
      }
    }
    if (event.type !== 'item.completed') return '';
    if (event.item?.type === 'agent_message') return event.item.text;
    if (event.item?.type === 'command_execution') return event.item.aggregated_output || '';
    return '';
  } catch {
    return '';
  }
}

// A background summary has no chat transcript. Only the final assistant text is a valid title.
export function finalAnswer(events: string[]): string {
  for (let i = events.length - 1; i >= 0; i--) {
    let event;
    try {
      event = JSON.parse(events[i]!);
    } catch {
      continue;
    }
    const text =
      event?.type === 'result' && !event.is_error
        ? event.result
        : event?.type === 'item.completed' && event.item?.type === 'agent_message'
          ? event.item.text
          : undefined;
    if (typeof text === 'string' && text.trim()) return text.trim();
  }
  return '';
}

export function commitTitle(events: string[]): string {
  const text = finalAnswer(events);
  if (text) {
    return text.split(/\r?\n/)[0]!.trim();
  }
  throw Error('客户端未返回提交说明');
}
