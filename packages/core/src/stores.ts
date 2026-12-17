import type {
  ApprovalRequest,
  ApprovalResolution,
  Run,
  RunStatusChanged,
  SessionId,
  WorkspaceEvent,
} from '@praxis/protocol';

export class RunStore {
  readonly runs = new Map<string, Run>();

  private readonly active = new Map<SessionId, Run>();

  activeForSession(sessionId: SessionId): Run | undefined {
    return this.active.get(sessionId);
  }

  private record(run: Run): void {
    this.runs.set(run.runId, run);
    if (run.status === 'queued' || run.status === 'running' || run.status === 'awaiting_input') {
      this.active.set(run.sessionId, run);
    } else if (this.active.get(run.sessionId)?.runId === run.runId) {
      this.active.delete(run.sessionId);
    }
  }

  applyCreated(run: Run): void {
    this.record(run);
  }

  applyStatus(change: RunStatusChanged): void {
    const current = this.runs.get(change.runId);
    if (!current) return;
    this.record({
      ...current,
      status: change.current,
      error: change.error,
    });
  }
}

export class SessionStore {
  readonly events = new Map<SessionId, WorkspaceEvent[]>();

  append(event: WorkspaceEvent): void {
    if (!event.sessionId) return;
    const events = this.events.get(event.sessionId) ?? [];
    events.push(event);
    this.events.set(event.sessionId, events);
  }
}

export class ApprovalStore {
  readonly pending = new Map<string, ApprovalRequest>();
  readonly resolved = new Map<string, ApprovalResolution>();

  request(approval: ApprovalRequest): void {
    this.pending.set(approval.approvalId, approval);
  }

  resolve(resolution: ApprovalResolution): void {
    this.pending.delete(resolution.approvalId);
    this.resolved.set(resolution.approvalId, resolution);
  }
}
