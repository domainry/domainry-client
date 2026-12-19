import { describe, expect, it } from 'vitest';
import { ChatTurnStateMachine } from '../ChatTurnStateMachine.js';

describe('ChatTurnStateMachine tool use streaming', () => {
  it('updates a streamed text message when the final snapshot uses the same id', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const streamed = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'stream_text',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'msg_1-text-0',
          parent_tool_use_id: null,
          text: 'done',
          phase: 'final',
        },
      },
    });

    const completed = sm.reduce(streamed, {
      type: 'agent-stream',
      message: {
        type: 'complete_text',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'msg_1-text-0',
          parent_tool_use_id: null,
          text: 'done',
          phase: 'final',
        },
      },
    });

    expect(completed.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'msg_1-text-0',
        type: 'view',
        textType: 'text',
        text: 'done',
        phase: 'final',
        status: 'finished',
      }),
    ]);
  });

  it('removes the active streamed text message when a silent-retry stream_reset arrives', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const streamed = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'stream_text',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'msg-1',
          parent_tool_use_id: null,
          text: '<system-notification>bad</system-notification> partial',
        },
      },
    });

    const reset = sm.reduce(streamed, {
      type: 'agent-stream',
      message: {
        type: 'stream_reset',
        group_id: 'session-1',
        timestamp: 'retry',
        body: {
          id: 'msg-1',
          parent_tool_use_id: null,
          reason: 'silent_retry',
        },
      },
    });

    const completed = sm.reduce(reset, {
      type: 'agent-stream',
      message: {
        type: 'complete_text',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'msg-2',
          parent_tool_use_id: null,
          text: 'final',
        },
      },
    });

    expect(reset.agentWorkingTree.messages).toEqual([]);
    expect(completed.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'msg-2',
        type: 'view',
        textType: 'text',
        text: 'final',
        status: 'finished',
      }),
    ]);
  });

  it('removes finished thinking, completed text, and tool preview from a silent-retry attempt', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const withThinking = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_view',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'think-1',
          name: 'thinking',
          started: true,
          finished: true,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: { content: 'discarded thought' },
        },
      },
    });
    const withText = sm.reduce(withThinking, {
      type: 'agent-stream',
      message: {
        type: 'complete_text',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'msg-1',
          parent_tool_use_id: null,
          text: 'discarded text',
        },
      },
    });
    const withToolPreview = sm.reduce(withText, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'tool_preview_1',
          name: 'bash',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });

    const afterThinkingReset = sm.reduce(withToolPreview, {
      type: 'agent-stream',
      message: {
        type: 'stream_reset',
        group_id: 'session-1',
        timestamp: 'retry',
        body: { id: 'think-1', parent_tool_use_id: null, reason: 'silent_retry' },
      },
    });
    const afterTextReset = sm.reduce(afterThinkingReset, {
      type: 'agent-stream',
      message: {
        type: 'stream_reset',
        group_id: 'session-1',
        timestamp: 'retry',
        body: { id: 'msg-1', parent_tool_use_id: null, reason: 'silent_retry' },
      },
    });
    const afterToolReset = sm.reduce(afterTextReset, {
      type: 'agent-stream',
      message: {
        type: 'stream_reset',
        group_id: 'session-1',
        timestamp: 'retry',
        body: { id: 'tool_preview_1', parent_tool_use_id: null, reason: 'silent_retry' },
      },
    });

    expect(afterToolReset.agentWorkingTree.messages).toEqual([]);
  });

  it('removes a nested subagent stream when stream_reset includes parent tool id', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const withParentTool = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'parent_tool_1',
          name: 'spawn_subagent',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });
    const withNestedText = sm.reduce(withParentTool, {
      type: 'agent-stream',
      message: {
        type: 'stream_text',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'msg-1',
          parent_tool_use_id: 'parent_tool_1',
          text: 'nested partial',
        },
      },
    });
    const reset = sm.reduce(withNestedText, {
      type: 'agent-stream',
      message: {
        type: 'stream_reset',
        group_id: 'session-1',
        timestamp: 'retry',
        body: {
          id: 'msg-1',
          parent_tool_use_id: 'parent_tool_1',
          reason: 'silent_retry',
        },
      },
    });

    expect(reset.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'parent_tool_1',
        type: 'toolCall',
        childTree: expect.objectContaining({ messages: [] }),
      }),
    ]);
  });

  it('preserves the subagent index on nested streamed messages', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const withParentTool = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'parent_tool_1',
          name: 'spawn_subagent',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });
    const withNestedText = sm.reduce(withParentTool, {
      type: 'agent-stream',
      message: {
        type: 'stream_text',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'msg-1',
          parent_tool_use_id: 'parent_tool_1',
          subagent_index: 1,
          text: 'second agent',
        },
      },
    });

    expect(withNestedText.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'parent_tool_1',
        type: 'toolCall',
        childTree: expect.objectContaining({
          messages: [
            expect.objectContaining({
              id: 'msg-1',
              type: 'view',
              subagentIndex: 1,
              text: 'second agent',
            }),
          ],
        }),
      }),
    ]);
  });

  it('keeps streaming text node in place when the user stops mid-turn so text/tool order is preserved', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    // text A (will finish before tool)
    const afterTextA = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'complete_text',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'msg_1-text-0',
          parent_tool_use_id: null,
          text: 'A',
        },
      },
    });

    // tool call in calling state (started, not finished)
    const afterTool = sm.reduce(afterTextA, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: true,
          finished: true,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: { command: 'pwd' },
        },
      },
    });

    // text B still streaming after the tool
    const afterTextB = sm.reduce(afterTool, {
      type: 'agent-stream',
      message: {
        type: 'stream_text',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'msg_1-text-1',
          parent_tool_use_id: null,
          text: 'B',
        },
      },
    });

    // user stops the turn
    const stopped = sm.reduce(afterTextB, {
      type: 'agent-status',
      code: 'stop',
    });

    expect(stopped.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'msg_1-text-0',
        type: 'view',
        text: 'A',
        status: 'finished',
      }),
      expect.objectContaining({
        id: 'toolu_1',
        type: 'toolCall',
      }),
      expect.objectContaining({
        id: 'msg_1-text-1',
        type: 'view',
        text: 'B',
        status: 'finished',
      }),
    ]);
  });

  it('applies full tool input snapshots while a tool use is still streaming', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const started = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });

    const updated = sm.reduce(started, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: { command: 'pwd' },
        },
      },
    });

    expect(updated.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'toolu_1',
        type: 'toolCall',
        toolInput: { command: 'pwd' },
        toolStatus: 'streaming',
      }),
    ]);
  });

  it('appends streamed command deltas without losing the first token', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const started = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: false,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });

    const first = sm.reduce(started, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'command',
          tool_body: { command: 'c' },
        },
      },
    });

    const second = sm.reduce(first, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'toolu_1',
          name: 'bash',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'command',
          tool_body: { command: 'at -project-11/tailwind.config.js' },
        },
      },
    });

    expect(second.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'toolu_1',
        type: 'toolCall',
        toolInput: { command: 'cat -project-11/tailwind.config.js' },
        toolStatus: 'streaming',
      }),
    ]);
  });

  it('appends streamed file write path and content deltas independently', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const started = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_write',
          name: 'file_write',
          started: false,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });

    const pathStart = sm.reduce(started, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_write',
          name: 'file_write',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'file_path',
          tool_body: { file_path: '-project-11/tailwind.co' },
        },
      },
    });

    const pathComplete = sm.reduce(pathStart, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'toolu_write',
          name: 'file_write',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'file_path',
          tool_body: { file_path: 'nfig.js' },
        },
      },
    });

    const contentStart = sm.reduce(pathComplete, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'toolu_write',
          name: 'file_write',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'content',
          tool_body: { content: 'module' },
        },
      },
    });

    const contentComplete = sm.reduce(contentStart, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'toolu_write',
          name: 'file_write',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'content',
          tool_body: { content: '.exports = {};' },
        },
      },
    });

    expect(contentComplete.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'toolu_write',
        type: 'toolCall',
        toolInput: {
          file_path: '-project-11/tailwind.config.js',
          content: 'module.exports = {};',
        },
        toolStatus: 'streaming',
      }),
    ]);
  });

  it('keeps stable file metadata that arrives beside a streamed content delta', () => {
    const sm = new ChatTurnStateMachine();
    const base = sm.getInitialState('1');

    const started = sm.reduce(base, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'now',
        body: {
          id: 'toolu_write_with_path',
          name: 'file_write',
          started: false,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: '',
          tool_body: {},
        },
      },
    });

    const content = sm.reduce(started, {
      type: 'agent-stream',
      message: {
        type: 'tool_use',
        group_id: 'session-1',
        timestamp: 'later',
        body: {
          id: 'toolu_write_with_path',
          name: 'file_write',
          started: true,
          finished: false,
          parent_tool_use_id: null,
          streaming_field: 'content',
          tool_body: {
            file_path: '/workspace/world-cup/index.html',
            content: '<main>',
          },
        },
      },
    });

    expect(content.agentWorkingTree.messages).toEqual([
      expect.objectContaining({
        id: 'toolu_write_with_path',
        toolInput: {
          file_path: '/workspace/world-cup/index.html',
          content: '<main>',
        },
        toolStatus: 'streaming',
      }),
    ]);
  });
});
