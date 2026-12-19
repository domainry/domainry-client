import { makeAutoObservable, observable } from 'mobx';

import {
  AgentStreamEvent,
  ChatTurnData,
  UserMessageBody,
  UserMessageContent,
} from '@verdent/shared';
import { ChatTurnStateMachine } from '@verdent/shared/functions';

/**
 * Lifetime after which an un-resolved pending send is auto-failed, in ms.
 *
 * Acts as a last-resort guard against leaks when the signature-based echo
 * matcher cannot find a corresponding incoming user-message (e.g. the server
 * heavily rewrites the content). Normal sends resolve in < 1s; 60s is
 * comfortably beyond any realistic round-trip.
 */
export const PENDING_TTL_MS = 60_000;

/**
 * Tolerance (in ms) when matching pending entries against incoming echoes
 * by `userMessageTimestamp`. Some runtimes (e.g. py-agent) may round or
 * bump the timestamp slightly; 5s keeps correct pairings while rejecting
 * obviously unrelated messages.
 */
export const ECHO_TIMESTAMP_TOLERANCE_MS = 5_000;

export interface OutboxEnqueueInput {
  message: UserMessageBody;
  timestamp: number;
}

export interface OutboxPendingSend {
  nonce: string;
  message: UserMessageBody;
  timestamp: number;
  /** Cached content signature (computed once to avoid re-walking on every match). */
  signature: string;
}

type UserMessageEvent = Extract<AgentStreamEvent, { type: 'user-message' }>;

type TimerHandle = ReturnType<typeof setTimeout>;

/**
 * Generate a short unique nonce. Uses `crypto.randomUUID` when available,
 * falling back to a timestamp + random tail (sufficient for FIFO matching
 * and React keys; never sent to the server).
 */
function generateNonce(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Build a content signature for echo matching. Intentionally lossy:
 * only stable, user-visible fragments are hashed so that server-side
 * trimming / metadata injection does not break the pairing.
 *
 * Covered:
 * - Text fragments (trimmed, whitespace-collapsed, joined with `\u0001`)
 * - Command name only (content is excluded: slash-command expansion rewrites
 *   `content` from empty to the expanded text before the IPC send, so the
 *   outbox entry and the server echo would have different signatures)
 * - Mention paths / names (kept coarse; subtype ignored for robustness)
 * - Image size only (path is excluded: the optimistic entry uses a blob URL
 *   while the server echo carries the real on-disk path)
 */
export function signContent(body: UserMessageBody): string {
  const parts: string[] = [];
  for (const block of body.content ?? []) {
    if (block.type !== 'paragraph') continue;
    for (const c of block.content as UserMessageContent[]) {
      if (c.type === 'text') {
        const t = c.text.replace(/\s+/g, ' ').trim();
        if (t) parts.push(`t:${t}`);
      } else if (c.type === 'command') {
        parts.push(`c:${c.command}`);
      } else if (c.type === 'mention') {
        const nameOrPath = 'path' in c && c.path ? c.path : 'name' in c && c.name ? c.name : '';
        parts.push(`m:${nameOrPath}`);
      } else if (c.type === 'img') {
        parts.push(`i:${c.size}`);
      }
    }
  }
  return parts.join('\u0001');
}

/**
 * MessageOutbox — in-flight "send pending" store.
 *
 * Usage:
 *   const outbox = new MessageOutbox();
 *   const nonce = outbox.enqueue({ message, timestamp });
 *   // ... send to server ...
 *   outbox.resolveByEcho(userMessageEvent); // remove when server echoes
 *   outbox.fail(nonce);                     // remove on error
 *
 * The outbox owns only its own `pending` list; it never mutates the caller's
 * state. Callers combine it with real turns via a MobX `computed` getter.
 *
 * Matching strategy for `resolveByEcho`:
 *   1. FIFO across pending list.
 *   2. Signature match (ignoring metadata/whitespace) within timestamp window.
 *   3. Fallback: if no signature match found, pop the oldest entry whose
 *      timestamp is not newer than the echo (avoids permanent leaks when
 *      the server rewrites content beyond signature recognition).
 */
export class MessageOutbox {
  /** Raw observable list. Consumers read via the {@link pending} getter. */
  pendingList: OutboxPendingSend[] = [];
  private readonly timers = new Map<string, TimerHandle>();
  private readonly machine = new ChatTurnStateMachine();

  constructor() {
    makeAutoObservable<this, 'timers' | 'machine'>(this, {
      pendingList: observable.ref,
      timers: false,
      machine: false,
    });
  }

  get pending(): readonly OutboxPendingSend[] {
    return this.pendingList;
  }

  get hasPending(): boolean {
    return this.pendingList.length > 0;
  }

  /**
   * Add a pending send. Returns a nonce used to correlate failure / resolve.
   * The same nonce is embedded in the projected ChatTurnData's `userMessageId`
   * (prefixed with `pending:`) for stable React keys.
   */
  enqueue(input: OutboxEnqueueInput): string {
    const nonce = generateNonce();
    const entry: OutboxPendingSend = {
      nonce,
      message: input.message,
      timestamp: input.timestamp,
      signature: signContent(input.message),
    };
    this.pendingList = [...this.pendingList, entry];

    const handle = setTimeout(() => {
      this.timers.delete(nonce);
      this.fail(nonce);
    }, PENDING_TTL_MS);
    this.timers.set(nonce, handle);

    return nonce;
  }

  /**
   * Try to resolve the earliest pending send that corresponds to the given
   * incoming user-message echo. Returns true when a pending entry was removed.
   */
  resolveByEcho(event: UserMessageEvent): boolean {
    if (this.pendingList.length === 0) return false;

    const echoSignature = signContent(event.message);
    const echoTs = event.userMessageTimestamp;

    // 1) Prefer a signature-exact match within the timestamp window.
    let matchIndex = this.pendingList.findIndex(p => {
      if (p.signature !== echoSignature) return false;
      if (echoTs === undefined) return true;
      return Math.abs(p.timestamp - echoTs) <= ECHO_TIMESTAMP_TOLERANCE_MS;
    });

    // 2) Fallback: oldest entry whose timestamp is <= echo + tolerance.
    //    Prevents a permanent leak when the server rewrites content.
    if (matchIndex === -1) {
      matchIndex = this.pendingList.findIndex(p => {
        if (echoTs === undefined) return true;
        return p.timestamp <= echoTs + ECHO_TIMESTAMP_TOLERANCE_MS;
      });
    }

    if (matchIndex === -1) return false;

    const [removed] = this.pendingList.splice(matchIndex, 1);
    this.pendingList = [...this.pendingList];
    this.clearTimer(removed.nonce);
    return true;
  }

  /** Remove a pending entry (send failed / aborted). No-op if unknown nonce. */
  fail(nonce: string): void {
    const idx = this.pendingList.findIndex(p => p.nonce === nonce);
    if (idx === -1) return;
    this.pendingList = this.pendingList.filter((_, i) => i !== idx);
    this.clearTimer(nonce);
  }

  /** Drop every pending entry and cancel timers. */
  clear(): void {
    if (this.pendingList.length === 0 && this.timers.size === 0) return;
    this.pendingList = [];
    for (const h of this.timers.values()) clearTimeout(h);
    this.timers.clear();
  }

  /**
   * Project pending sends into renderable `ChatTurnData[]`. Reuses the
   * ChatTurnStateMachine so pending turns share the exact shape of real turns
   * (including `wip: true`, `userMessageType: 'input'`, agent/plan/review model
   * fields) — UI components need no special-case rendering.
   */
  asTurns(): ChatTurnData[] {
    return this.pendingList.map(p => {
      const id = `pending:${p.nonce}`;
      const base = this.machine.getInitialState(id);
      return this.machine.reduce(base, {
        type: 'user-message',
        message: p.message,
        msgId: id,
        userMessageTimestamp: p.timestamp,
      });
    });
  }

  /** Cancel all pending TTL timers. Safe to call multiple times. */
  dispose(): void {
    for (const h of this.timers.values()) clearTimeout(h);
    this.timers.clear();
  }

  private clearTimer(nonce: string): void {
    const h = this.timers.get(nonce);
    if (h !== undefined) {
      clearTimeout(h);
      this.timers.delete(nonce);
    }
  }
}

/** Prefix used for optimistic pending-turn userMessageIds. */
export const PENDING_TURN_ID_PREFIX = 'pending:';

/** Returns true when the given turn id is a local optimistic placeholder. */
export function isPendingTurnId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith(PENDING_TURN_ID_PREFIX);
}
