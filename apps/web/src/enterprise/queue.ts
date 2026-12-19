import type { QueuedMessage } from '../../../../enterprise-deck/packages/shared/src/types/messageQueue.js';

// Only explicit rejections before dispatch qualify for Deck's queue fallback.
export class DeliveryRejected extends Error {
  constructor(readonly code: 'agentBusy' | 'runningSteerTargetInactive') {
    super(code);
  }
}

export function checkDelivery(status: string, options?: { expectedTurnId?: number | string | null }) {
  // Never let a late or unsupported steer
  // silently start a new turn after its intended target has finished.
  if (options?.expectedTurnId != null) throw new DeliveryRejected('runningSteerTargetInactive');
  if (status === 'running' || status === 'submitting') throw new DeliveryRejected('agentBusy');
}

// One queue per open session instance. Never deliver work to a reused session ID.
export class DeckQueue {
  private rows: QueuedMessage[] = [];
  private paused = false;
  constructor(
    private readonly id: string,
    private readonly current: () => boolean,
    private readonly idle: () => boolean,
    private readonly emit: (event: string, ...args: unknown[]) => void,
    private readonly send: (row: QueuedMessage) => Promise<unknown>,
  ) {}

  private snapshot() {
    return this.rows.map(row => ({ ...row, pausedReason: this.paused ? 'interrupted' as const : undefined }));
  }

  private changed() {
    this.emit('messageQueue:updated', this.id, this.snapshot());
    queueMicrotask(() => void this.drain());
  }

  finish(success: boolean) {
    if (!this.rows.length) return;
    if (!success) this.paused = true;
    this.changed();
  }

  private async drain() {
    const row = this.rows[0];
    if (!this.current() || !this.idle() || this.paused || row?.status !== 'pending') return;
    row.status = 'sending';
    this.emit('messageQueue:sending', this.id, row.id);
    let success = false;
    try {
      await this.send(row);
      success = true;
    } catch {
      // Never automatically resubmit a prompt after an ambiguous failure.
      row.status = 'failed';
      this.paused = true;
    }
    if (!this.current()) return;
    this.emit('messageQueue:sent', this.id, row.id, success);
    if (success) this.rows.shift();
    if (!this.rows.length) this.paused = false;
    this.changed();
  }

  invoke(action: string, args: any[]) {
    if (action === 'get') return this.snapshot();
    if (action === 'add') {
      const [message, images, metadata] = args;
      const row: QueuedMessage = {
        id: crypto.randomUUID(), message, images, metadata,
        status: 'pending', createdAt: Date.now(),
      };
      this.rows.push(row);
      this.changed();
      return { ...row };
    }
    if (action === 'resume') {
      this.paused = false;
      for (const row of this.rows) if (row.status === 'failed') row.status = 'pending';
    } else if (action === 'clear') {
      this.rows = this.rows.filter(r => r.status === 'sending');
    } else {
      const [id, body, images, metadata] = args;
      const index = this.rows.findIndex(r => r.id === id);
      const row = this.rows[index];
      if (!row || row.status === 'sending') throw Error('消息已发送或正在发送');
      switch (action) {
        case 'remove': this.rows.splice(index, 1); break;
        case 'update':
          Object.assign(row, { message: body, images, metadata: metadata ?? row.metadata, status: 'pending' });
          break;
        case 'setEditing': row.status = 'editing'; break;
        case 'clearEditing':
          if (row.status === 'editing') row.status = 'pending';
          break;
        case 'reorder':
          if (!Number.isInteger(body) || body < 0 || body >= this.rows.length ||
              this.rows[body]?.status === 'sending') throw Error('无效的队列位置');
          this.rows.splice(index, 1);
          this.rows.splice(body, 0, row);
          break;
        default: throw Error('未知的队列操作');
      }
    }
    if (!this.rows.length) this.paused = false;
    this.changed();
  }
}
