import type { Run, WorkspaceEvent, WorkspaceId } from '@praxis/protocol';
import type { NotificationPort, RuntimeTransport, Unsubscribe } from './types.js';
import { RelayAuthorizationError } from './relay.js';
import { ApprovalStore, RunStore, SessionStore } from './stores.js';

export class WorkspaceEventController {
  readonly runs = new RunStore();
  readonly sessions = new SessionStore();
  readonly approvals = new ApprovalStore();

  // The cursor has the same lifetime as the in-memory history, including partial replay.
  private lastSequence = 0;
  private catchUpRequest: Promise<void> | undefined;
  private unsubscribe: Unsubscribe | null = null;
  private processing: Promise<void> = Promise.resolve();
  private stopped = true;
  private reconnecting = false;
  private readonly listeners = new Set<(event: WorkspaceEvent) => void>();

  constructor(
    private readonly workspaceId: WorkspaceId,
    private readonly transport: RuntimeTransport,
    private readonly notifications: NotificationPort,
  ) {}

  private prefixEnd = 0;
  private prefixRead: Promise<void> | undefined;
  // Session reads fetch contiguous workspace pages. Keep a bounded window of
  // verified events for overlapping conversations without projecting them early.
  private readonly recentHistory = new Map<number, WorkspaceEvent>();
  private readonly sessionPrefixes = new Map<string, { after: number; ready: Promise<void> }>();

  async connect(afterSequence = 0, expectHistory = false): Promise<void> {
    if (!this.lastSequence && afterSequence > 0) {
      this.lastSequence = this.prefixEnd = afterSequence;
    }
    this.stopped = false;
    await this.catchUp();
    // An indexed first run must exist. Discard a stale cursor beyond the server tail
    // before starting the live subscription, or it would skip future messages.
    if (expectHistory && !this.stopped && this.prefixEnd > 0 && this.lastSequence === this.prefixEnd) {
      this.lastSequence = this.prefixEnd = 0;
      await this.catchUp();
    }
    if (!this.stopped) this.subscribe();
  }

  disconnect(): void {
    this.stopped = true;
    this.recentHistory.clear();
    this.sessionPrefixes.clear();
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  onEvent(listener: (event: WorkspaceEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  catchUp(): Promise<void> {
    this.catchUpRequest ??= this.replay().finally(() => {
      this.catchUpRequest = undefined;
    });
    return this.catchUpRequest;
  }

  private pageSize = 500;
  private fullPages = 0;

  private async readPage(after = this.lastSequence, remaining = Infinity) {
    for (let attempt = 0; ; attempt++) {
      const limit = Math.min(remaining, this.pageSize);
      try {
        const page = await this.transport.listEvents(this.workspaceId, after, limit);
        // A transient disconnect should not pin all future history reads to tiny pages.
        if (limit === this.pageSize && limit < 500 && page.events.length === limit && ++this.fullPages >= 4) {
          this.pageSize = Math.min(500, limit * 2);
          this.fullPages = 0;
        }
        return page;
      } catch (error) {
        if (this.stopped || attempt >= 2) throw error;
        if (error instanceof RelayAuthorizationError) {
          if (attempt > 0) throw error;
          await wait(500);
        } else if (error instanceof Error && /closed before the end frame|响应流中断/.test(error.message)) {
          // Large pages can exhaust the Relay's bounded frame queue. Keep the accepted prefix.
          this.fullPages = 0;
          this.pageSize = Math.max(20, Math.min(this.pageSize, Math.floor(limit / 5)));
          if (attempt > 0) await wait(200);
        } else {
          throw error;
        }
        if (this.stopped) throw error;
      }
    }
  }

  // A new task can subscribe from a server revision obtained before its creation.
  // Older sessions need the skipped prefix, without re-emitting any live notifications.
  get historyAfter(): number {
    return this.prefixEnd;
  }

  async restoreHistory(afterSequence = 0, connected?: Promise<void>): Promise<void> {
    while (!this.stopped && afterSequence < this.prefixEnd) {
      this.prefixRead ??= this.readPrefix(afterSequence, this.prefixEnd, undefined, connected).finally(() => { this.prefixRead = undefined; });
      await this.prefixRead;
    }
  }

  private async readRange(after: number, end: number): Promise<WorkspaceEvent[]> {
    const events: WorkspaceEvent[] = [];
    const suffix: WorkspaceEvent[] = [];
    while (after < end) {
      const event = this.recentHistory.get(end);
      if (!event) break;
      suffix.push(event);
      end--;
    }
    while (after < end) {
      const batch = await this.readPage(after, end - after);
      if (this.stopped) throw new Error('工作区连接已关闭');
      if (!batch.events.length) throw new Error('工作区历史不完整');
      for (const event of batch.events) {
        if (event.sequence !== after + 1) throw new Error('工作区历史序号不连续');
        events.push(event);
        after = event.sequence;
        if (after === end) break;
      }
    }
    return suffix.length ? events.concat(suffix.reverse()) : events;
  }

  async restoreSessionHistory(sessionId: string, after: number, revision: number | (() => Promise<number>), connected?: Promise<void>): Promise<void> {
    if (this.stopped || after >= this.prefixEnd) return;
    const cached = this.sessionPrefixes.get(sessionId);
    if (cached && cached.after <= after) return cached.ready;
    // Avoid an extra revision RPC for one page, but honor an already verified bound.
    if (typeof revision !== 'number' && this.prefixEnd - after <= 500) return this.restoreHistory(after);

    // A session-only read leaves the global cursor unchanged. Share its immutable
    // prefix with concurrent readers and later reloads on this connection.
    const ready = this.readSessionPrefix(sessionId, after, revision, connected);
    this.sessionPrefixes.set(sessionId, { after, ready });
    try {
      await ready;
    } catch (error) {
      if (this.sessionPrefixes.get(sessionId)?.ready === ready) this.sessionPrefixes.delete(sessionId);
      throw error;
    }
  }

  private async readSessionPrefix(sessionId: string, after: number, revision: number | (() => Promise<number>), connected?: Promise<void>) {
    // A session revision is its last event, not the tail of the workspace.
    const last = typeof revision === 'number' ? revision : await revision();
    if (this.stopped) return;
    if (last > after && last < this.prefixEnd) {
      await this.readPrefix(after, last, sessionId, connected);
      return;
    }
    await this.restoreHistory(after);
  }

  private async readPrefix(afterSequence: number, until = this.prefixEnd, onlySession?: string, connected?: Promise<void>): Promise<void> {
    const prefix = new SessionStore();
    let after = afterSequence;
    // A slow range must not block later pages. Reserve slots in sequence order
    // and publish only when every reader has verified its contiguous range.
    const pages: WorkspaceEvent[][] = [];
    let failed = false;
    const reader = async (lane: number) => {
      while (!failed && !this.stopped && after < until && lane < (this.pageSize === 500 ? 4 : 2)) {
        const cached: WorkspaceEvent[] = [];
        while (after < until) {
          const event = this.recentHistory.get(after + 1);
          if (!event) break;
          cached.push(event);
          after++;
        }
        if (cached.length) pages.push(cached);
        if (after === until) break;
        const start = after;
        after = Math.min(start + this.pageSize, until);
        const slot = pages.length;
        pages.push([]);
        try {
          pages[slot] = await this.readRange(start, after);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    };
    // Reserve one transport slot for live catch-up during a cold open.
    const lanes = [reader(0), reader(1), reader(2)];
    lanes.push(connected ? connected.then(() => reader(3)) : reader(3));
    const results = await Promise.allSettled(lanes);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    if (this.stopped) return;
    for (const page of pages) {
      for (const event of page) {
        if (!onlySession || event.sessionId === onlySession) prefix.append(event);
      }
    }
    // A stale live cursor may force a replay from zero. Never publish speculative
    // history before the live connection confirms its cursor.
    if (connected) {
      await connected;
      if (this.prefixEnd <= afterSequence) return;
    }
    const merge = this.processing.then(() => {
      if (this.stopped) return;
      for (const [id, earlier] of prefix.events) {
        // A full replay can overlap an earlier session-only read or a live update.
        const existing = this.sessions.events.get(id) ?? [];
        const combined = existing.filter(e => e.sequence <= afterSequence)
          .concat(earlier, existing.filter(e => e.sequence > until));
        this.sessions.events.set(id, combined);
        for (const { data } of combined) {
          switch (data.event) {
            case 'run_created': this.runs.applyCreated(data.payload); break;
            case 'run_status_changed': this.runs.applyStatus(data.payload); break;
            case 'approval_requested': this.approvals.request(data.payload); break;
            case 'approval_resolved': this.approvals.resolve(data.payload); break;
          }
        }
      }
      if (onlySession) {
        for (const page of pages) {
          for (const event of page) {
            if (event.sequence > this.prefixEnd) continue;
            this.recentHistory.set(event.sequence, event);
            if (this.recentHistory.size > 1500) {
              this.recentHistory.delete(this.recentHistory.keys().next().value!);
            }
          }
        }
      } else {
        for (const sequence of this.recentHistory.keys()) {
          if (sequence > afterSequence) this.recentHistory.delete(sequence);
        }
        this.prefixEnd = afterSequence;
        if (!afterSequence) this.sessionPrefixes.clear();
      }
    });
    this.processing = merge.catch(() => {});
    await merge;
  }

  private async replay(): Promise<void> {
    while (!this.stopped) {
      // A slow Relay read must not hold up live deltas. Serialize only the projection updates.
      const batch = await this.readPage();
      const pending = this.processing.then(async () => {
        for (const event of batch.events) {
          if (this.stopped) return;
          await this.apply(event, false);
        }
      });
      this.processing = pending.catch(() => {});
      await pending;
      if (!batch.hasMore) return;
    }
  }

  private subscribe(): void {
    this.unsubscribe = this.transport.subscribeEvents(
      this.workspaceId,
      this.lastSequence,
      event => {
        this.processing = this.processing
          .then(() => this.applyOrRecover(event))
          .catch(() => this.scheduleReconnect());
      },
      () => this.scheduleReconnect(),
    );
  }

  private async applyOrRecover(event: WorkspaceEvent): Promise<void> {
    if (event.sequence <= this.lastSequence) return;
    if (event.sequence !== this.lastSequence + 1) {
      this.scheduleReconnect(0);
      return;
    }
    await this.apply(event, true);
  }

  private async apply(event: WorkspaceEvent, live: boolean): Promise<void> {
    if (event.sequence <= this.lastSequence) return;
    if (event.sequence !== this.lastSequence + 1) {
      throw new Error(`workspace event gap: expected ${this.lastSequence + 1}, got ${event.sequence}`);
    }
    this.sessions.append(event);
    switch (event.data.event) {
      case 'run_created':
        this.runs.applyCreated(event.data.payload);
        break;
      case 'run_status_changed': {
        this.runs.applyStatus(event.data.payload);
        const run = this.runs.runs.get(event.data.payload.runId);
        if (live && run && isTerminal(run)) await this.notifications.runFinished(run);
        break;
      }
      case 'approval_requested':
        this.approvals.request(event.data.payload);
        if (live) await this.notifications.approvalRequested(event.data.payload);
        break;
      case 'approval_resolved':
        this.approvals.resolve(event.data.payload);
        break;
    }
    this.lastSequence = event.sequence;
    for (const listener of this.listeners) listener(event);
  }

  private scheduleReconnect(delay = 500): void {
    if (this.stopped || this.reconnecting) return;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.reconnecting = true;
    void this.reconnectLoop(delay).finally(() => {
      this.reconnecting = false;
    });
  }

  private async reconnectLoop(delay: number): Promise<void> {
    while (!this.stopped) {
      if (delay) await wait(delay);
      if (this.stopped) return;
      try {
        await this.catchUp();
        if (this.stopped) return;
        this.subscribe();
        return;
      } catch {
        delay = Math.min(delay * 2 || 500, 30_000);
      }
    }
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function isTerminal(run: Run): boolean {
  return run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled';
}
