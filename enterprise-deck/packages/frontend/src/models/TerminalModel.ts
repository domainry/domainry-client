import type {
  TerminalDataMessage,
  TerminalExitMessage,
  TerminalSnapshotMessage,
  TerminalType,
  UpstreamTerminalMessage,
} from '@verdent/main/types';
import debug from 'debug';
import { EventEmitter } from 'eventemitter3';

import { nanoid } from 'nanoid';
import { ipcEvent, ipcService } from '../services/IPCService';

import type { TerminalGroupModel } from './TerminalGroupModel';

const logger = debug('terminal-model');

const QUEUE_HIGH_BYTES = 512 * 1024;
const te = new TextEncoder();

export interface TerminalEvent {
  exit: (code?: number) => void;
  connected: () => void;
}

export type SinkMethod = (
  data: Uint8Array | string,
  options?: { cols?: number; rows?: number },
) => void;

export interface TerminalModelOptions {
  terminalGroup: TerminalGroupModel;
  type: TerminalType;
  terminalSessionId?: string;
}

/**
 * Terminal Model representing a single terminal instance
 */
export class TerminalModel {
  id: string;
  private created = false;
  private port: MessagePort | null = null;

  private _connected = false;
  private attachId: string | null = null;
  private createPromise: Promise<void> | null = null;
  private attachPromise: Promise<void> | null = null;
  private readonly boundHandleMessage = (event: MessageEvent) => this.handleMessage(event);
  private readonly boundHandleError = (event: MessageEvent) => this.handleError(event);
  private readonly boundHandleAck = (event: MessageEvent) => this.handleAck(event);
  events = new EventEmitter<TerminalEvent>();

  /**
   * True when the terminal has been registered on the backend
   * (either restored from an existing session id, or already finished the
   * `ipcService.terminal.create` call locally). Used by TerminalGroupModel
   * to avoid pruning locally-created drafts during `initTerminals`.
   */
  get hasBackendRecord() {
    return this.created || this.createPromise !== null;
  }

  private sink: SinkMethod | null = null;
  private lastSeqApplied: number | undefined = undefined;
  private pending = new Map<number, Uint8Array>();
  private pendingBytes = 0;
  private terminalGroup: TerminalGroupModel;
  private lastResizeRequest: { cols: number; rows: number } | null = null;

  private sinkBuffer: Uint8Array[] = [];
  private sinkFlushScheduled = false;

  constructor(private options: TerminalModelOptions) {
    this.created = !!options.terminalSessionId;
    this.id = options.terminalSessionId || nanoid();
    this.terminalGroup = options.terminalGroup;
  }

  get connected() {
    return this._connected;
  }

  get type() {
    return this.options.type;
  }

  attachSink(sink: SinkMethod) {
    this.sink = sink;
  }

  detachSink() {
    this.sink = null;
    this.sinkBuffer = [];
    this.sinkFlushScheduled = false;
  }
  async init(rows: number, cols: number) {
    if (!this.created && !this.createPromise) {
      this.createPromise = this.create(rows, cols);
    }
    await this.createPromise;
    if (!this.attachPromise) {
      this.attachPromise = this.attach();
    }
  }

  async create(rows: number, cols: number) {
    await ipcService.terminal.create({
      rows,
      cols,
      terminalSessionId: this.id,
      terminalGroupId: this.terminalGroup.groupId,
      cwd: this.terminalGroup.getCwd(),
      projectId: this.terminalGroup.projectId,
    });
    logger('Terminal created with ID: %s', this.id);
  }

  async attach(): Promise<void> {
    if (this._connected) {
      logger('Skipping attach - ID: %s, connected: %s', this.id, this._connected);
      return;
    }
    this.attachId = nanoid();
    logger('Attaching to terminal %s with attachId %s', this.id, this.attachId);

    const { port1, port2 } = new MessageChannel();
    this.port = port2;
    ipcEvent.postMessage(
      'verdent:terminal:attach',
      {
        id: this.id,
        attachId: this.attachId,
      },
      [port1],
    );
    logger('MessageChannel created and port started for terminal %s', this.id);

    this.port.addEventListener('message', this.boundHandleMessage);
    this.port.addEventListener('messageerror', this.boundHandleError);
    this.port.addEventListener('message', this.boundHandleAck);
    this.port.start();
  }

  private handleAck(event: MessageEvent) {
    const message = event.data as UpstreamTerminalMessage;
    if (message?.type !== 'ACK') return;
    if (message.id !== this.id) return;
    if (message.attachId !== this.attachId) return; // 检查 attachId 匹配
    if (!message.success) {
      logger('Received ACK for terminal %s with attachId %s but failed', this.id, this.attachId);
      this.disconnect();
      this.events.emit('exit');
      return;
    }
    logger('Received ACK for terminal %s with attachId %s', this.id, this.attachId);
    this.port?.removeEventListener('message', this.boundHandleAck);
    this._connected = true;
    this.events.emit('connected');
  }

  private handleMessage(event: MessageEvent) {
    const message = event.data as UpstreamTerminalMessage;

    if (message?.type === 'EXIT') {
      this.handleExit(message);
      return;
    }
    if (message?.type === 'DATA') {
      this.onIncomingData(message);
      return;
    }
    if (message?.type === 'SNAPSHOT') {
      this.onSnapshot(message);
      return;
    }
    if (message?.type === 'ERROR') {
      logger('Terminal %s received error: %s', this.id, message.error);
      console.error('Terminal error:', message.error);
      this.disconnect();
      this.events.emit('exit');
    }
  }

  private handleError(event: MessageEvent) {
    logger('Terminal %s message error: %o', this.id, event);
    console.error('Terminal message error:', event);
    this.disconnect();
  }

  private onSnapshot(message: TerminalSnapshotMessage) {
    logger(
      'Received SNAPSHOT for terminal %s with seq %d, size %dx%d',
      this.id,
      message.snapshotSeq,
      message.cols,
      message.rows,
    );
    if (!this.sink || !message.snapshot) return;

    this.sink(message.snapshot, { cols: message.cols, rows: message.rows });
    this.lastSeqApplied = message.snapshotSeq;
    this.flushPendingInOrder();
  }

  private async handleExit(message: TerminalExitMessage) {
    logger('Terminal %s exited with code: %s', this.id, message.exit);
    this.events.emit('exit', message.exit);
    await this.disconnect();
    this.port = null;
    this.events.removeAllListeners();
  }

  private onIncomingData(msg: TerminalDataMessage) {
    const bytes = typeof msg.data === 'string' ? te.encode(msg.data) : msg.data;
    if (!this.sink) return;

    if (this.canApplyNext(msg.seq)) {
      this.applyToSink(bytes, msg.seq);
      this.flushPendingInOrder();
    } else if (this.isFuture(msg.seq)) {
      this.enqueuePending({ seq: msg.seq, data: bytes });
    }
  }

  private enqueuePending(c: { seq: number; data: Uint8Array }) {
    if (this.pending.has(c.seq)) return;
    this.pending.set(c.seq, c.data);
    this.pendingBytes += c.data.byteLength;

    while (this.pendingBytes > QUEUE_HIGH_BYTES && this.pending.size) {
      const minSeq = Math.min(...this.pending.keys());
      const old = this.pending.get(minSeq)!;
      this.pending.delete(minSeq);
      this.pendingBytes -= old.byteLength;
    }
  }

  private flushPendingInOrder() {
    if (!this.sink) return;
    let nextSeq = this.nextExpectedSeq();
    while (this.pending.has(nextSeq)) {
      const data = this.pending.get(nextSeq)!;
      this.pending.delete(nextSeq);
      this.pendingBytes -= data.byteLength;
      this.applyToSink(data, nextSeq);
      nextSeq = this.nextExpectedSeq();
    }
  }

  private applyToSink(bytes: Uint8Array, seq: number) {
    this.sinkBuffer.push(bytes);
    this.lastSeqApplied = seq;
    this.scheduleFlush();
  }

  private flushSinkBuffer() {
    this.sinkFlushScheduled = false;
    if (!this.sink || this.sinkBuffer.length === 0) return;
    const totalLength = this.sinkBuffer.reduce((acc, buf) => acc + buf.byteLength, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const buf of this.sinkBuffer) {
      merged.set(buf, offset);
      offset += buf.byteLength;
    }
    this.sinkBuffer = [];
    try {
      this.sink(merged);
    } catch {
      // Ignore sink write errors
    }
  }

  private scheduleFlush() {
    if (this.sinkFlushScheduled || !this.sink) return;
    this.sinkFlushScheduled = true;
    if (typeof requestAnimationFrame !== 'undefined' && document.visibilityState === 'visible') {
      requestAnimationFrame(() => this.flushSinkBuffer());
    } else {
      setTimeout(() => this.flushSinkBuffer(), 500);
    }
  }

  private nextExpectedSeq(): number {
    return (this.lastSeqApplied ?? -1) + 1;
  }

  private canApplyNext(seq: number): boolean {
    return seq === this.nextExpectedSeq();
  }

  private isFuture(seq: number): boolean {
    return seq > this.nextExpectedSeq();
  }

  syncGroupBinding = async () => {
    await ipcService.terminal.updateGroup({
      terminalSessionId: this.id,
      terminalGroupId: this.terminalGroup.groupId,
    });
  };

  write(data: string): void {
    if (!this._connected) {
      logger(
        'Cannot write to terminal %s - port: %s, connected: %s',
        this.id,
        !!this.port,
        this._connected,
      );
      console.warn('Cannot write to disconnected terminal');
      return;
    }

    this.port?.postMessage({ type: 'INPUT', data });
  }

  resize(cols: number, rows: number): void {
    if (!this._connected) {
      logger(
        'Cannot resize terminal %s - port: %s, connected: %s',
        this.id,
        !!this.port,
        this._connected,
      );
      console.warn('Cannot resize disconnected terminal');
      return;
    }

    if (this.lastResizeRequest?.cols === cols && this.lastResizeRequest.rows === rows) {
      return;
    }

    this.lastResizeRequest = { cols, rows };

    logger('Resizing terminal %s to %dx%d', this.id, cols, rows);

    this.port?.postMessage({ type: 'RESIZE', resize: { cols, rows } });
  }

  async disconnect() {
    logger(
      'Disconnecting terminal %s - port: %s, connected: %s, attachId: %s',
      this.id,
      !!this.port,
      this._connected,
      this.attachId,
    );

    if (this.attachPromise) {
      await this.attachPromise;
      this.attachPromise = null;
    }

    if (this.port) {
      this.port.removeEventListener('message', this.boundHandleMessage);
      this.port.removeEventListener('messageerror', this.boundHandleError);
      this.port.removeEventListener('message', this.boundHandleAck);
      this.port.close();
      this.port = null;
    }

    this.attachId = null;
    this._connected = false;
    this.lastResizeRequest = null;
    this.pending.clear();
    this.pendingBytes = 0;
    this.lastSeqApplied = undefined;
    this.sinkBuffer = [];
    this.sinkFlushScheduled = false;
  }

  async destroy(): Promise<void> {
    logger('Destroying terminal %s', this.id);
    if (!this.id) {
      logger('No terminal ID to destroy');
      return;
    }
    await this.disconnect();
    await ipcService.terminal.destroy(this.id);
    logger('Terminal %s destroyed via IPC', this.id);
  }
}
