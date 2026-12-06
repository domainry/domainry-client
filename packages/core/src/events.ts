import type { Run, WorkspaceEvent, WorkspaceId } from '@domainry/code-protocol';
import type { ClientStateStorage, NotificationPort, RuntimeTransport, Unsubscribe } from './types.js';
import { ApprovalStore, RunStore, SessionStore } from './stores.js';

export class WorkspaceEventController {
  readonly runs = new RunStore();
  readonly sessions = new SessionStore();
  readonly approvals = new ApprovalStore();

  private lastSequence = 0;
  private unsubscribe: Unsubscribe | null = null;
  private processing: Promise<void> = Promise.resolve();
  private stopped = true;
  private reconnecting = false;
  private readonly listeners = new Set<(event: WorkspaceEvent) => void>();

  constructor(
    private readonly workspaceId: WorkspaceId,
    private readonly transport: RuntimeTransport,
    private readonly storage: ClientStateStorage,
    private readonly notifications: NotificationPort,
  ) {}

  async connect(): Promise<void> {
    this.stopped = false;
    this.lastSequence = 0;
    await this.replay();
    this.subscribe();
  }

  disconnect(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  onEvent(listener: (event: WorkspaceEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async replay(): Promise<void> {
    for (;;) {
      const batch = await this.transport.listEvents(this.workspaceId, this.lastSequence, 500);
      for (const event of batch.events) await this.apply(event);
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
    if (event.sequence !== this.lastSequence + 1) {
      this.unsubscribe?.();
      this.unsubscribe = null;
      await this.replay();
      if (!this.stopped) this.subscribe();
      return;
    }
    await this.apply(event);
  }

  private async apply(event: WorkspaceEvent): Promise<void> {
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
        if (run && isTerminal(run)) await this.notifications.runFinished(run);
        break;
      }
      case 'approval_requested':
        this.approvals.request(event.data.payload);
        await this.notifications.approvalRequested(event.data.payload);
        break;
      case 'approval_resolved':
        this.approvals.resolve(event.data.payload);
        break;
    }
    this.lastSequence = event.sequence;
    await this.storage.writeNumber(this.cursorKey(), this.lastSequence);
    for (const listener of this.listeners) listener(event);
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnecting) return;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.reconnecting = true;
    void this.reconnectLoop().finally(() => {
      this.reconnecting = false;
    });
  }

  private async reconnectLoop(): Promise<void> {
    let delay = 500;
    while (!this.stopped) {
      await wait(delay);
      if (this.stopped) return;
      try {
        await this.replay();
        if (this.stopped) return;
        this.subscribe();
        return;
      } catch {
        delay = Math.min(delay * 2, 30_000);
      }
    }
  }

  private cursorKey(): string {
    return `workspace:${this.workspaceId}:event-sequence`;
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function isTerminal(run: Run): boolean {
  return run.status === 'completed' || run.status === 'failed' || run.status === 'cancelled';
}
