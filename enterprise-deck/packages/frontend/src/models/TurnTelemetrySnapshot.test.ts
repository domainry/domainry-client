import type { UserMessageBody } from '@verdent/shared';
import { describe, expect, it } from 'vitest';
import type { InputSendSource, PromptSource } from '@/components/Chatbox/logChatbox';

import { TurnTelemetrySnapshotStore } from './TurnTelemetrySnapshot';

// Minimal snapshot; these tests focus on per-turn telemetry attribution.
function makeSnapshot(
  startTimestamp: number,
  conversationId: string,
  conversationIdSource: 'runtime' | 'gateway' = 'runtime',
  mode: UserMessageBody['mode'] = 'normal',
) {
  return {
    startTimestamp,
    sessionId: 'session-1',
    message: {
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hi' }] }],
      thinkLevel: 0,
      mode,
    } as UserMessageBody,
    source: 'keyboard' as InputSendSource,
    from: 'home',
    page: 'chat',
    promptSource: 'user' as PromptSource,
    conversationId,
    conversationIdSource,
  };
}

describe('TurnTelemetrySnapshotStore.syncConversationId', () => {
  it('overwrites the previous turn id frozen at send time with the current run id', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(2000, 'R1'));
    store.syncConversationId(2000, 'R2');
    expect(store.get(2000)?.conversationId).toBe('R2');
  });

  it('fills an empty first-turn snapshot once the run id arrives', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, ''));
    store.syncConversationId(1000, 'R1');
    expect(store.get(1000)?.conversationId).toBe('R1');
  });

  it('preserves a Gateway conversation id when the runtime run id arrives', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'feishu:default:chat-1', 'gateway'));
    store.syncConversationId(1000, 'R1');
    expect(store.get(1000)?.conversationId).toBe('feishu:default:chat-1');
  });

  it('ignores an empty runtime id and keeps the frozen value', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(2000, 'R1'));
    store.syncConversationId(2000, '');
    expect(store.get(2000)?.conversationId).toBe('R1');
  });

  it('ignores an undefined startTimestamp and touches no snapshot', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(2000, 'R1'));
    store.syncConversationId(undefined, 'R2');
    expect(store.get(2000)?.conversationId).toBe('R1');
  });

  it('does not touch any snapshot when the startTimestamp does not exist', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1'));
    store.begin(makeSnapshot(2000, 'R1'));
    store.syncConversationId(9999, 'R2');
    expect(store.get(1000)?.conversationId).toBe('R1');
    expect(store.get(2000)?.conversationId).toBe('R1');
  });

  it('only updates the target turn when multiple snapshots coexist', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1'));
    store.begin(makeSnapshot(2000, 'R1'));
    store.syncConversationId(2000, 'R2');
    expect(store.get(1000)?.conversationId).toBe('R1');
    expect(store.get(2000)?.conversationId).toBe('R2');
  });
});

describe('TurnTelemetrySnapshotStore Plan Mode source', () => {
  it('marks a turn already in Plan Mode at send time as manual', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1', 'runtime', 'plan'));

    expect(store.get(1000)?.planModeSource).toBe('manual');
  });

  it('preserves an inherited auto source for a turn already in Plan Mode', () => {
    const store = new TurnTelemetrySnapshotStore();
    const snapshot = makeSnapshot(1000, 'R1', 'runtime', 'plan');
    snapshot.planModeSource = 'auto';
    store.begin(snapshot);

    expect(store.get(1000)?.planModeSource).toBe('auto');
  });

  it('marks activate_plan_mode after a normal send as auto', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1'));
    store.markAutoPlanMode(1000);

    expect(store.get(1000)?.planModeSource).toBe('auto');
  });

  it('does not overwrite manual attribution with a redundant agent activation', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1', 'runtime', 'plan'));
    store.markAutoPlanMode(1000);

    expect(store.get(1000)?.planModeSource).toBe('manual');
  });

  it('only marks the turn that received the agent activation', () => {
    const store = new TurnTelemetrySnapshotStore();
    store.begin(makeSnapshot(1000, 'R1'));
    store.begin(makeSnapshot(2000, 'R2'));
    store.markAutoPlanMode(2000);

    expect(store.get(1000)?.planModeSource).toBeUndefined();
    expect(store.get(2000)?.planModeSource).toBe('auto');
  });
});
