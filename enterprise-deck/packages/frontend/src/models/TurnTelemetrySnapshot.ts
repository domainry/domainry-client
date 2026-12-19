import type { UserMessageBody } from '@verdent/shared';

import type {
  InputSendSource,
  PlanModeSource,
  PromptSource,
} from '@/components/Chatbox/logChatbox';

/**
 * Per-turn telemetry values captured at send time. All send-lifecycle
 * telemetry (11 chatbox + 21 chatDuration family) for the same turn must read
 * from this snapshot instead of mutable session state (`lastTurn`,
 * `runTelemetryContext`). Context attribution stays stable; a runtime
 * conversation id is finalized once the current turn's `agent_created`
 * arrives.
 */
export interface TurnTelemetrySnapshot {
  /** User message timestamp; doubles as the snapshot key. */
  startTimestamp: number;
  sessionId: string;
  message: UserMessageBody;
  source: InputSendSource;
  from: string;
  page: string;
  promptSource: PromptSource;
  /**
   * Conversation id captured at send time. Runtime ids are finalized from the
   * current turn's `agent_created`; Gateway ids remain stable for attribution.
   */
  conversationId: string;
  /** Distinguishes replaceable runtime ids from stable Gateway identities. */
  conversationIdSource: 'runtime' | 'gateway';
  /** How Plan Mode was entered for this turn. */
  planModeSource?: PlanModeSource;
  /** Candidate models from the execution routing snapshot, when Auto is enabled. */
  autoRoutingCandidates?: string[];
  /** Dedup guard: the 11 inputbox_send event was already logged for this turn. */
  loggedInputSend?: boolean;
  /** Whether this turn received at least one steer input. */
  hasSteer?: boolean;
}

const MAX_SNAPSHOTS = 50;

/** Thin per-session store keyed by user message timestamp. */
export class TurnTelemetrySnapshotStore {
  private snapshots = new Map<number, TurnTelemetrySnapshot>();

  begin(snapshot: TurnTelemetrySnapshot): TurnTelemetrySnapshot {
    // Fall back to manual for legacy callers that only captured the message
    // mode; an explicit inherited source must survive into the next turn.
    if (snapshot.message.mode === 'plan' && snapshot.planModeSource === undefined) {
      snapshot.planModeSource = 'manual';
    }
    // Bound memory: drop the oldest entry before inserting so the store never
    // exceeds MAX_SNAPSHOTS (snapshots are normally cleared at terminal status).
    if (this.snapshots.size >= MAX_SNAPSHOTS) {
      const oldest = this.snapshots.keys().next().value;
      if (oldest !== undefined) this.snapshots.delete(oldest);
    }
    this.snapshots.set(snapshot.startTimestamp, snapshot);
    return snapshot;
  }

  get(startTimestamp: number | undefined): TurnTelemetrySnapshot | undefined {
    if (startTimestamp === undefined) return undefined;
    return this.snapshots.get(startTimestamp);
  }

  markInputSendLogged(startTimestamp: number): void {
    const snapshot = this.snapshots.get(startTimestamp);
    if (snapshot) snapshot.loggedInputSend = true;
  }

  markSteer(startTimestamp: number | undefined): void {
    if (startTimestamp === undefined) return;
    const snapshot = this.snapshots.get(startTimestamp);
    if (snapshot) snapshot.hasSteer = true;
  }

  hasSteer(startTimestamp: number | undefined): boolean {
    if (startTimestamp === undefined) return false;
    return this.snapshots.get(startTimestamp)?.hasSteer === true;
  }

  markAutoPlanMode(startTimestamp: number | undefined): void {
    if (startTimestamp === undefined) return;
    const snapshot = this.snapshots.get(startTimestamp);
    // activate_plan_mode is emitted by the agent after a normal-mode send.
    // Preserve `manual` when the turn already started in Plan Mode.
    if (snapshot && snapshot.planModeSource === undefined) {
      snapshot.planModeSource = 'auto';
    }
  }

  /**
   * Finalize this turn's conversation id with the runtime run id carried by
   * `agent_created`. Unlike the previous one-shot empty → non-empty fill, a
   * non-empty runtime id may overwrite a runtime id frozen at send time (which
   * was the previous turn's id), so final telemetry matches the current turn's
   * conv_id. Gateway conversation identities are preserved for attribution.
   */
  syncConversationId(startTimestamp: number | undefined, conversationId: string): void {
    if (startTimestamp === undefined || !conversationId) return;
    const snapshot = this.snapshots.get(startTimestamp);
    if (snapshot?.conversationIdSource === 'runtime') {
      snapshot.conversationId = conversationId;
    }
  }

  /** Preserve the model actually selected by Auto routing for terminal telemetry. */
  lateFillResolvedModel(startTimestamp: number | undefined, resolvedModel: string): void {
    if (startTimestamp === undefined || !resolvedModel) return;
    const snapshot = this.snapshots.get(startTimestamp);
    if (snapshot && !snapshot.message.resolvedModel) {
      snapshot.message = { ...snapshot.message, resolvedModel };
    }
  }

  lateFillAutoRoutingCandidates(
    startTimestamp: number | undefined,
    candidates: string[] | undefined,
  ): void {
    if (startTimestamp === undefined || !candidates) return;
    const snapshot = this.snapshots.get(startTimestamp);
    if (snapshot && snapshot.autoRoutingCandidates === undefined) {
      snapshot.autoRoutingCandidates = [...candidates];
    }
  }

  hasLoggedInputSendForSource(source: InputSendSource): boolean {
    for (const snapshot of this.snapshots.values()) {
      if (snapshot.source === source && snapshot.loggedInputSend) return true;
    }
    return false;
  }

  clear(startTimestamp: number): void {
    this.snapshots.delete(startTimestamp);
  }
}
