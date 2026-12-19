/**
 * L2 Component Test: ChatTurnStateMachine — spawn_subagent event lifecycle
 *
 * Validates the data layer that feeds AgentTool.tsx rendering:
 *   1. tool_use streaming → calling state transition
 *   2. tool_result → success/error status
 *   3. Nested child messages create childTree
 *   4. Multiple parallel spawn_subagent tool calls
 */

import type {
  AgentStreamEvent,
  AgentUpstreamMessage,
  AgentWorkingTreeToolCallMessage,
  ChatTurnData,
} from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';
import { beforeEach, describe, expect, it } from 'vitest';

// ─── Helper: build typed upstream messages ───────────────────────────

function makeToolUse(
  id: string,
  opts: {
    started: boolean;
    finished: boolean;
    toolBody?: Record<string, unknown>;
    parentId?: string | null;
    displayName?: string;
    streamingField?: string;
    subagentStreamId?: string;
  },
): AgentUpstreamMessage<'tool_use'> {
  return {
    type: 'tool_use',
    group_id: 'g1',
    timestamp: new Date().toISOString(),
    body: {
      id,
      name: 'spawn_subagent',
      started: opts.started,
      finished: opts.finished,
      parent_tool_use_id: opts.parentId ?? null,
      streaming_field: opts.streamingField ?? '',
      tool_body: (opts.toolBody ?? { subagent_type: 'explore', task: 'find files' }) as never,
      display_name: opts.displayName,
      subagent_stream_id: opts.subagentStreamId,
    },
  };
}

function makeToolResult(
  id: string,
  content: string,
  opts?: {
    isError?: boolean;
    parentId?: string | null;
    subagentStreamId?: string;
  },
): AgentUpstreamMessage<'tool_result'> {
  return {
    type: 'tool_result',
    group_id: 'g1',
    timestamp: new Date().toISOString(),
    body: {
      id,
      name: 'spawn_subagent',
      is_error: opts?.isError ?? false,
      parent_tool_use_id: opts?.parentId ?? null,
      tool_body: { content },
      subagent_stream_id: opts?.subagentStreamId,
    },
  };
}

function makeStreamText(
  id: string,
  text: string,
  parentId: string | null,
  subagentStreamId?: string,
): AgentUpstreamMessage<'stream_text'> {
  return {
    type: 'stream_text',
    group_id: 'g1',
    timestamp: new Date().toISOString(),
    body: {
      id,
      parent_tool_use_id: parentId,
      subagent_stream_id: subagentStreamId,
      text,
    },
  };
}

function makeCompleteText(
  id: string,
  text: string,
  parentId: string | null,
  subagentStreamId: string,
  subagentIndex: number,
): AgentUpstreamMessage<'complete_text'> {
  return {
    type: 'complete_text',
    group_id: 'g1',
    timestamp: new Date().toISOString(),
    body: {
      id,
      parent_tool_use_id: parentId,
      subagent_stream_id: subagentStreamId,
      subagent_index: subagentIndex,
      text,
    },
  };
}

function makeStreamReset(
  id: string,
  parentId: string | null,
  subagentStreamId?: string,
): AgentUpstreamMessage<'stream_reset'> {
  return {
    type: 'stream_reset',
    group_id: 'g1',
    timestamp: new Date().toISOString(),
    body: {
      id,
      parent_tool_use_id: parentId,
      subagent_stream_id: subagentStreamId,
      reason: 'silent_retry',
    },
  };
}

function wrap(msg: AgentUpstreamMessage): AgentStreamEvent {
  return { type: 'agent-stream', message: msg };
}

function findToolCall(
  state: ChatTurnData,
  toolId: string,
): AgentWorkingTreeToolCallMessage | undefined {
  const tree = state.agentWorkingTree;
  for (const msg of tree.messages) {
    if (msg.type === 'toolCall' && msg.id === toolId) return msg;
    if (msg.type === 'toolCall' && msg.childTree) {
      for (const child of msg.childTree.messages) {
        if (child.type === 'toolCall' && child.id === toolId) return child;
      }
    }
  }
  return undefined;
}

// ─── Tests ───────────────────────────────────────────────────────────

describe('ChatTurnStateMachine — spawn_subagent lifecycle', () => {
  let sm: ChatTurnStateMachine;
  let state: ChatTurnData;

  beforeEach(() => {
    sm = new ChatTurnStateMachine();
    state = sm.getInitialState('turn-1');
  });

  // ── Scenario A: streaming → calling → success ──

  describe('tool_use streaming → calling → success', () => {
    it('transitions through streaming → calling → success states', () => {
      // Phase 1: tool_use not started (streaming, toolInput null)
      state = sm.reduce(state, wrap(makeToolUse('tc1', { started: false, finished: false })));
      let tool = findToolCall(state, 'tc1');
      expect(tool).toBeDefined();
      expect(tool!.toolName).toBe('spawn_subagent');
      expect(tool!.toolStatus).toBe('streaming');
      expect(tool!.toolInput).toBeNull();

      // Phase 2: tool_use started + finished (calling, toolInput populated)
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc1', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'find main.ts' },
          }),
        ),
      );
      tool = findToolCall(state, 'tc1');
      expect(tool!.toolStatus).toBe('calling');
      expect(tool!.toolInput).toEqual({
        subagent_type: 'explore',
        task: 'find main.ts',
      });

      // Phase 3: tool_result → success
      state = sm.reduce(
        state,
        wrap(makeToolResult('tc1', 'Found main.ts at packages/cli/src/main.ts')),
      );
      tool = findToolCall(state, 'tc1');
      expect(tool!.toolStatus).toBe('success');
      expect(tool!.toolResult).toBe('Found main.ts at packages/cli/src/main.ts');
    });
  });

  // ── Scenario B: error result ──

  describe('tool_result with error', () => {
    it('sets toolStatus to error when is_error is true', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-err', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'general', task: 'do something' },
          }),
        ),
      );
      state = sm.reduce(
        state,
        wrap(
          makeToolResult('tc-err', 'Subagent spawn depth exceeded (max 0).', {
            isError: true,
          }),
        ),
      );

      const tool = findToolCall(state, 'tc-err');
      expect(tool!.toolStatus).toBe('error');
      expect(tool!.toolResult).toContain('depth exceeded');
    });
  });

  // ── Scenario C: childTree from nested messages ──

  describe('nested child messages create childTree', () => {
    it('builds childTree when sub-agent emits messages under parent_tool_use_id', () => {
      // Root tool_use for spawn_subagent
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-parent', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'search' },
            displayName: 'Explorer',
          }),
        ),
      );

      // Sub-agent streams text under parent tool
      state = sm.reduce(
        state,
        wrap(makeStreamText('sub-text-1', 'Searching for files...', 'tc-parent')),
      );

      const parent = findToolCall(state, 'tc-parent');
      expect(parent!.childTree).toBeDefined();
      expect(parent!.childTree!.messages.length).toBe(1);
      expect(parent!.childTree!.messages[0].type).toBe('view');

      const viewMsg = parent!.childTree!.messages[0] as {
        type: 'view';
        text: string;
        status: string;
      };
      expect(viewMsg.text).toBe('Searching for files...');
      expect(viewMsg.status).toBe('streaming');
    });
  });

  // ── Scenario D: display_name propagation ──

  describe('display_name propagation', () => {
    it('uses display_name from tool_use message', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-named', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'explore' },
            displayName: 'Fast Explorer',
          }),
        ),
      );

      const tool = findToolCall(state, 'tc-named');
      expect(tool!.displayName).toBe('Fast Explorer');
    });
  });

  // ── Scenario E: parallel spawn_subagent calls ──

  describe('parallel spawn_subagent tool calls', () => {
    it('handles multiple spawn_subagent tool calls in one tree', () => {
      // Two parallel tool_use calls
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-a', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'search tests' },
          }),
        ),
      );
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-b', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'search configs' },
          }),
        ),
      );

      expect(state.agentWorkingTree.messages.length).toBe(2);

      const toolA = findToolCall(state, 'tc-a');
      const toolB = findToolCall(state, 'tc-b');
      expect(toolA!.toolStatus).toBe('calling');
      expect(toolB!.toolStatus).toBe('calling');

      // Both finish successfully
      state = sm.reduce(state, wrap(makeToolResult('tc-a', 'Found 5 test files')));
      state = sm.reduce(state, wrap(makeToolResult('tc-b', 'Found 3 config files')));

      expect(findToolCall(state, 'tc-a')!.toolStatus).toBe('success');
      expect(findToolCall(state, 'tc-b')!.toolStatus).toBe('success');
      expect(findToolCall(state, 'tc-a')!.toolResult).toBe('Found 5 test files');
      expect(findToolCall(state, 'tc-b')!.toolResult).toBe('Found 3 config files');
    });
  });

  describe('batched subagent streams under one tool call', () => {
    it('does not merge messages with the same local id from different child streams', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-batch', {
            started: true,
            finished: true,
            toolBody: {
              requests: [
                { subagent_type: 'general', task: 'research React' },
                { subagent_type: 'general', task: 'research databases' },
              ],
            },
          }),
        ),
      );

      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'Work', 'tc-batch', 'sub-d1-run-a')),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'Database', 'tc-batch', 'sub-d1-run-b')),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'space', 'tc-batch', 'sub-d1-run-a')),
      );

      const parent = findToolCall(state, 'tc-batch');
      const childViews = parent!.childTree!.messages.filter(
        message => message.type === 'view',
      );
      expect(childViews).toHaveLength(2);
      expect(childViews).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'msg-1',
            subagentStreamId: 'sub-d1-run-a',
            text: 'Workspace',
          }),
          expect.objectContaining({
            id: 'msg-1',
            subagentStreamId: 'sub-d1-run-b',
            text: 'Database',
          }),
        ]),
      );
    });

    it('routes same-id tool callbacks to the matching child stream', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-batch', {
            started: true,
            finished: true,
            toolBody: {
              requests: [
                { subagent_type: 'general', task: 'research React' },
                { subagent_type: 'general', task: 'research databases' },
              ],
            },
          }),
        ),
      );

      for (const subagentStreamId of ['sub-d1-run-a', 'sub-d1-run-b']) {
        state = sm.reduce(
          state,
          wrap(
            makeToolUse('inner-tool', {
              started: true,
              finished: true,
              parentId: 'tc-batch',
              subagentStreamId,
              toolBody: { command: `run ${subagentStreamId}` },
            }),
          ),
        );
      }

      state = sm.reduce(
        state,
        wrap(
          makeToolResult('inner-tool', 'A complete', {
            parentId: 'tc-batch',
            subagentStreamId: 'sub-d1-run-a',
          }),
        ),
      );

      const parent = findToolCall(state, 'tc-batch');
      const childTools = parent!.childTree!.messages.filter(
        message => message.type === 'toolCall' && message.id === 'inner-tool',
      ) as AgentWorkingTreeToolCallMessage[];

      expect(childTools).toHaveLength(2);
      expect(childTools).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            subagentStreamId: 'sub-d1-run-a',
            toolStatus: 'success',
            toolResult: 'A complete',
          }),
          expect.objectContaining({
            subagentStreamId: 'sub-d1-run-b',
            toolStatus: 'calling',
          }),
        ]),
      );
      expect(
        childTools.find(tool => tool.subagentStreamId === 'sub-d1-run-b')!.toolResult,
      ).toBeUndefined();
    });

    it('resets only the matching child stream when local ids collide', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-batch', {
            started: true,
            finished: true,
            toolBody: { requests: [] },
          }),
        ),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'A attempt', 'tc-batch', 'sub-d1-run-a')),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'B attempt', 'tc-batch', 'sub-d1-run-b')),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamReset('msg-1', 'tc-batch', 'sub-d1-run-a')),
      );

      const parent = findToolCall(state, 'tc-batch');
      const childViews = parent!.childTree!.messages.filter(
        message => message.type === 'view',
      );
      expect(childViews).toEqual([
        expect.objectContaining({
          subagentStreamId: 'sub-d1-run-b',
          text: 'B attempt',
        }),
      ]);
    });
  });

  // ── Scenario F: nested subagent tool_use inside childTree ──

  describe('nested subagent tool calls inside childTree', () => {
    it('handles a sub-agent spawning its own sub-agent (depth=2)', () => {
      // Root spawns general
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-general', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'general', task: 'refactor' },
            displayName: 'General',
          }),
        ),
      );

      // General spawns explore (nested inside tc-general)
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-explore', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'find files' },
            parentId: 'tc-general',
            displayName: 'Explorer',
          }),
        ),
      );

      const general = findToolCall(state, 'tc-general');
      expect(general!.childTree).toBeDefined();

      const nestedTools = general!.childTree!.messages.filter(
        m => m.type === 'toolCall',
      ) as AgentWorkingTreeToolCallMessage[];
      expect(nestedTools.length).toBe(1);
      expect(nestedTools[0].toolName).toBe('spawn_subagent');
      expect(nestedTools[0].id).toBe('tc-explore');
      expect(nestedTools[0].displayName).toBe('Explorer');

      // Explore returns result
      state = sm.reduce(
        state,
        wrap(makeToolResult('tc-explore', 'Found utils.ts', { parentId: 'tc-general' })),
      );

      const updatedGeneral = findToolCall(state, 'tc-general');
      const resolvedExplore = updatedGeneral!.childTree!.messages.find(
        m => m.type === 'toolCall' && m.id === 'tc-explore',
      ) as AgentWorkingTreeToolCallMessage;
      expect(resolvedExplore.toolStatus).toBe('success');
      expect(resolvedExplore.toolResult).toBe('Found utils.ts');
    });
  });

  // ── Scenario G: incomplete node marking on agent end ──

  describe('incomplete tool calls marked as error on agent_end', () => {
    it('marks calling status as error when agent finishes with status event', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-orphan', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'stale' },
          }),
        ),
      );

      expect(findToolCall(state, 'tc-orphan')!.toolStatus).toBe('calling');

      state = sm.reduce(state, {
        type: 'agent-status',
        code: 'UNKNOWN_ERROR',
        detail: 'timeout',
      });

      const orphan = findToolCall(state, 'tc-orphan');
      expect(orphan!.toolStatus).toBe('error');
    });
  });

  describe('persisted batched subagent replay', () => {
    it('restores missing child indexes from another message in the same stream', () => {
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-batch', {
            started: true,
            finished: true,
            toolBody: { requests: [] },
          }),
        ),
      );
      state = sm.reduce(
        state,
        wrap(makeStreamText('msg-1', 'working', 'tc-batch', 'sub-d1-run-b')),
      );
      state = sm.reduce(
        state,
        wrap(makeCompleteText('msg-1', 'working', 'tc-batch', 'sub-d1-run-b', 1)),
      );
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('child-tool', {
            started: true,
            finished: true,
            parentId: 'tc-batch',
            subagentStreamId: 'sub-d1-run-b',
          }),
        ),
      );

      const messages = findToolCall(state, 'tc-batch')!.childTree!.messages;
      expect(messages).toEqual([
        expect.objectContaining({ id: 'msg-1', subagentIndex: 1 }),
        expect.objectContaining({ id: 'child-tool', subagentIndex: 1 }),
      ]);
    });
  });

  // ── Scenario H: orphan tool_result (no preceding tool_use) ──

  describe('tool_result without preceding tool_use is silently ignored', () => {
    it('does not create a new tool call entry for an orphan tool_result', () => {
      const beforeLen = state.agentWorkingTree.messages.length;

      state = sm.reduce(state, wrap(makeToolResult('ghost-id', 'I have no parent tool_use')));

      // State should remain unchanged — orphan result is dropped
      expect(state.agentWorkingTree.messages.length).toBe(beforeLen);
      expect(findToolCall(state, 'ghost-id')).toBeUndefined();
    });
  });

  // ── Scenario I: duplicate tool_use messages (idempotency) ──

  describe('duplicate tool_use messages are idempotent', () => {
    it('updates existing entry instead of creating a duplicate', () => {
      // First tool_use: streaming
      state = sm.reduce(state, wrap(makeToolUse('tc-dup', { started: false, finished: false })));
      expect(state.agentWorkingTree.messages.length).toBe(1);
      expect(findToolCall(state, 'tc-dup')!.toolStatus).toBe('streaming');

      // Same ID again: now finished — should update, not create second entry
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-dup', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'updated task' },
          }),
        ),
      );

      expect(state.agentWorkingTree.messages.length).toBe(1);
      const tool = findToolCall(state, 'tc-dup');
      expect(tool!.toolStatus).toBe('calling');
      expect(tool!.toolInput).toEqual({ subagent_type: 'explore', task: 'updated task' });
    });
  });

  // ── Scenario J: parent_tool_use_id pointing to non-existent parent ──

  describe('non-existent parent_tool_use_id is silently ignored', () => {
    it('does not crash or modify state when parentId does not exist', () => {
      const stateBefore = state;

      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-orphan-child', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'find' },
            parentId: 'nonexistent-parent',
          }),
        ),
      );

      // State unchanged — message dropped because parent not found
      expect(state.agentWorkingTree.messages.length).toBe(
        stateBefore.agentWorkingTree.messages.length,
      );
    });

    it('stream_text with non-existent parentId is silently ignored', () => {
      const stateBefore = state;

      state = sm.reduce(state, wrap(makeStreamText('text-1', 'orphan text', 'nonexistent-parent')));

      expect(state.agentWorkingTree.messages.length).toBe(
        stateBefore.agentWorkingTree.messages.length,
      );
    });
  });

  // ── Scenario K: streaming tool_use is removed on agent_end ──

  describe('streaming tool calls are removed on agent_end', () => {
    it('streaming (not yet started) tool_use nodes are pruned, not marked as error', () => {
      state = sm.reduce(
        state,
        wrap(makeToolUse('tc-streaming', { started: false, finished: false })),
      );
      expect(findToolCall(state, 'tc-streaming')!.toolStatus).toBe('streaming');

      // Also add a calling tool to verify differentiated behavior
      state = sm.reduce(
        state,
        wrap(
          makeToolUse('tc-calling', {
            started: true,
            finished: true,
            toolBody: { subagent_type: 'explore', task: 'task' },
          }),
        ),
      );
      expect(state.agentWorkingTree.messages.length).toBe(2);

      state = sm.reduce(state, {
        type: 'agent-status',
        code: 'UNKNOWN_ERROR',
        detail: 'crash',
      });

      // Streaming tool is removed, calling tool becomes error
      expect(findToolCall(state, 'tc-streaming')).toBeUndefined();
      expect(findToolCall(state, 'tc-calling')!.toolStatus).toBe('error');
      expect(state.agentWorkingTree.messages.length).toBe(1);
    });
  });
});
