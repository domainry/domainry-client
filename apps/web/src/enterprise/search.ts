import type { Session } from './history.js';
import type { LocalProject } from './projects.js';

type Options = {
  limit?: number;
  conversationType?: 'all' | 'task' | 'thread';
  scope?:
    | { type: 'projects'; excludedProjectIds?: number[] }
    | { type: 'workspace'; projectId: number; workspaceId: string };
};

type Turn = Session['turns'][number];

function prompt(message: Turn['userMessage']) {
  return (
    message?.content
      .map((block) =>
        block.content
          .map((item) => {
            if (item.type === 'text') return item.text;
            if (item.type === 'command') return '/' + item.command;
            if (item.type === 'mention' && (!item.subtype || item.subtype === 'fs')) return '@' + item.path;
            return '';
          })
          .join(''),
      )
      .join('\n') ?? ''
  );
}

// Only index the visible conversation. Tool arguments, command expansions,
// image payloads and file checkpoints may contain private project data.
function reply(turn: Turn) {
  return turn.agentWorkingTree.messages
    .flatMap((item) =>
      item.type === 'view' && item.textType === 'text' && !item.parentToolUseId ? [item.text] : [],
    )
    .join('\n');
}

function preview(text: string, pattern: RegExp) {
  const match = pattern.exec(text);
  if (!match) return;
  const start = Math.max(0, match.index - 32);
  const end = match.index + match[0].length;
  const prefix = start ? '…' : '';
  const offset = prefix.length + match.index - start;
  return {
    matchedText: prefix + text.slice(start, end + 100) + (text.length > end + 100 ? '…' : ''),
    matchRanges: [{ start: offset, end: offset + match[0].length }],
  };
}

export function searchMessages(
  sessions: Iterable<Session>,
  projectFor: (id: string) => LocalProject | undefined,
  query: string,
  { limit = 100, conversationType, scope }: Options = {},
) {
  const q = query.trim();
  if (!q || conversationType === 'thread' || !Number.isFinite(limit) || limit < 1) return [];
  const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
  const results = [];
  const cap = Math.min(100, Math.floor(limit));
  const ordered = [...sessions]
    .filter((s) => !s.archived && s.turns.length)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  for (const s of ordered) {
    const project = projectFor(s.id);
    if (!project) continue;
    if (
      scope &&
      !(scope.type === 'workspace'
        ? scope.projectId === project.id && scope.workspaceId === project.workspaceId
        : scope.type === 'projects' && !scope.excludedProjectIds?.includes(project.id))
    )
      continue;
    const base = {
      sessionId: s.id,
      sessionName: s.name,
      projectId: project.id,
      workspaceId: project.workspaceId,
      resultSurface: 'project',
      showInMainFeed: true,
      occurrenceIndex: 0,
      isManager: false,
      isThread: false,
      gatewayChannelId: null,
      channelChatId: null,
      channelType: null,
      channelTarget: null,
      parentMsgId: null,
      parentMsgKind: null,
      parentAssistantMsgId: null,
      managerSessionId: null,
      taskSessionId: null,
      managerAnchorMsgId: null,
      managerAnchorSurface: null,
    } as const;
    const before = results.length;
    for (let i = s.turns.length - 1; i >= 0; i--) {
      const turn = s.turns[i]!;
      const entries = [
        { role: 'assistant' as const, id: turn.statusMessageId, timestamp: turn.assistantTimestamp,
          text: reply(turn), anchor: turn.statusMessageId },
        ...turn.agentWorkingTree.messages.flatMap(item => item.type === 'userSteer'
          ? [{ role: 'user' as const, id: item.msgId, timestamp: item.timestamp,
              text: prompt(item.message), anchor: turn.userMessageId }] : []).reverse(),
        { role: 'user' as const, id: turn.userMessageId, timestamp: turn.userMessageTimestamp,
          text: prompt(turn.userMessage), anchor: turn.userMessageId },
      ];
      for (const { role, id, timestamp, text, anchor } of entries) {
        if (id == null || anchor == null || !Number.isSafeInteger(Number(id)) ||
            !Number.isSafeInteger(Number(anchor))) continue;
        const hit = preview(text, pattern);
        if (!hit) continue;
        results.push({
          ...base,
          ...hit,
          role,
          resultId: s.id + ':' + role + ':' + id,
          timestamp: timestamp ?? s.updatedAt.getTime(),
          msgId: Number(id),
          feedAnchorMsgId: Number(anchor),
        });
        if (results.length >= cap) return results;
      }
    }
    // A renamed task can match without any of its messages matching.
    if (results.length === before) {
      const hit = preview(s.name, pattern);
      const id = s.turns[0]!.userMessageId;
      if (hit && id != null && Number.isSafeInteger(Number(id))) {
        results.push({
          ...base,
          ...hit,
          role: 'user' as const,
          resultId: s.id + ':title',
          timestamp: s.updatedAt.getTime(),
          msgId: Number(id),
          feedAnchorMsgId: Number(id),
        });
        if (results.length >= cap) return results;
      }
    }
  }
  return results;
}
